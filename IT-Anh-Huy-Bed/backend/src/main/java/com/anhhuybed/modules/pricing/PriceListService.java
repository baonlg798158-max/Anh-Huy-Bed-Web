package com.anhhuybed.modules.pricing;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.xlsx.SimpleXlsx;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.catalog.application.ProductFileService.FileDto;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Bảng giá kiểu Sapo. Một bảng giá áp dụng cho tất cả / chi nhánh / nhóm khách / kênh bán; giá của một phiên bản trong bảng là
 * giá riêng nếu đã nhập, nếu không thì giá bán lẻ được điều chỉnh (giảm / tăng theo % hoặc số tiền, làm tròn).
 * Khi nhiều bảng giá cùng khớp một đơn, khách được giá thấp nhất. Không bảng nào khớp thì dùng giá bán lẻ (đã gồm VAT).
 */
@Service
public class PriceListService {

    static final Set<String> SCOPES = Set.of("ALL", "BRANCH", "GROUP", "CHANNEL");
    static final Set<String> ADJUSTS = Set.of("NONE", "DECREASE_PERCENT", "INCREASE_PERCENT", "DECREASE_AMOUNT", "INCREASE_AMOUNT");
    static final Set<String> CHANNELS = Set.of("WEB", "SHOWROOM", "FACEBOOK", "ZALO", "SHOPEE", "PHONE", "POS");

    private final JdbcClient jdbc;
    private final AuditLogService audit;

    public PriceListService(JdbcClient jdbc, AuditLogService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    // ---------------- records ----------------

    public record GroupPrice(Long customerGroupId, Long variantId, long priceVnd) {}
    public record GroupPriceRequest(Long customerGroupId, Long variantId, Long priceVnd) {}

    public record PriceList(Long id, String code, String name, String scopeType, List<String> targets, List<String> targetLabels,
        String adjustType, long adjustValue, int rounding, boolean active, Long groupId, int priceCount, String note, Instant updatedAt) {}

    public record PriceListRequest(String code, String name, String scopeType, List<String> targets, String adjustType,
        Long adjustValue, Integer rounding, Boolean active, String note) {}

    public record PriceRow(Long variantId, Long productId, String sku, String productName, String sizeLabel, String colorLabel,
        long basePriceVnd, Long priceVnd, long effectivePriceVnd) {}

    public record PriceListDetail(PriceList list, List<PriceRow> prices) {}

    public record PriceInput(Long variantId, Long priceVnd) {}

    public record ImportRow(int row, String listCode, String sku, Long priceVnd, String action, String message) {}

    public record ImportResult(boolean applied, int total, int updates, int removals, int errors, List<ImportRow> rows) {}

    record Rule(Long id, String adjustType, long adjustValue, int rounding) {}

    // ---------------- price resolution ----------------

    static long adjusted(long base, String type, long value, int rounding) {
        long p = switch (type) {
            case "DECREASE_PERCENT" -> base * (100 - value) / 100;
            case "INCREASE_PERCENT" -> base * (100 + value) / 100;
            case "DECREASE_AMOUNT" -> Math.max(0, base - value);
            case "INCREASE_AMOUNT" -> base + value;
            default -> base;
        };
        if (rounding > 0) p = Math.round((double) p / rounding) * rounding;
        return Math.max(0, p);
    }

    /** variantId → giá theo bảng giá cho ngữ cảnh đơn hàng (chỉ những phiên bản có bảng giá khớp). */
    public Map<Long, Long> priceMap(Long groupId, Long branchId, String channel, Collection<Long> variantIds) {
        Map<Long, Long> out = new HashMap<>();
        if (variantIds.isEmpty()) return out;
        List<Rule> rules = jdbc.sql("""
            SELECT pl.id, pl.adjust_type, pl.adjust_value, pl.rounding FROM price_lists pl
            WHERE pl.is_active AND (pl.scope_type = 'ALL'
              OR (pl.scope_type = 'BRANCH' AND EXISTS (SELECT 1 FROM price_list_targets t WHERE t.price_list_id = pl.id AND t.target = :branch))
              OR (pl.scope_type = 'GROUP' AND EXISTS (SELECT 1 FROM price_list_targets t WHERE t.price_list_id = pl.id AND t.target = :grp))
              OR (pl.scope_type = 'CHANNEL' AND EXISTS (SELECT 1 FROM price_list_targets t WHERE t.price_list_id = pl.id AND t.target = :channel)))""")
            .param("branch", branchId == null ? "-" : branchId.toString())
            .param("grp", groupId == null ? "-" : groupId.toString())
            .param("channel", channel == null ? "-" : channel.toUpperCase(Locale.ROOT))
            .query((rs, i) -> new Rule(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getInt(4))).list();
        if (rules.isEmpty()) return out;
        List<Long> ruleIds = rules.stream().map(Rule::id).toList();
        Map<Long, Long> base = new HashMap<>();
        jdbc.sql("SELECT id, price_vnd FROM product_variants WHERE id IN (:ids)").param("ids", variantIds)
            .query((rs, i) -> base.put(rs.getLong(1), rs.getLong(2))).list();
        Map<String, Long> explicit = new HashMap<>();
        jdbc.sql("SELECT price_list_id, variant_id, price_vnd FROM price_list_prices WHERE price_list_id IN (:l) AND variant_id IN (:v)")
            .param("l", ruleIds).param("v", variantIds)
            .query((rs, i) -> explicit.put(rs.getLong(1) + ":" + rs.getLong(2), rs.getLong(3))).list();
        for (Long v : variantIds) {
            Long b = base.get(v);
            if (b == null) continue;
            Long best = null;
            for (Rule r : rules) {
                Long ex = explicit.get(r.id() + ":" + v);
                Long cand = ex != null ? ex : "NONE".equals(r.adjustType()) ? null : adjusted(b, r.adjustType(), r.adjustValue(), r.rounding());
                if (cand != null && (best == null || cand < best)) best = cand;
            }
            if (best != null) out.put(v, best);
        }
        return out;
    }

    // ---------------- giá theo nhóm khách (màn sản phẩm) ----------------

    public List<GroupPrice> forVariants(Collection<Long> variantIds) {
        if (variantIds.isEmpty()) return List.of();
        return jdbc.sql("""
            SELECT pl.group_id, p.variant_id, p.price_vnd FROM price_list_prices p JOIN price_lists pl ON pl.id = p.price_list_id
            WHERE pl.group_id IS NOT NULL AND p.variant_id IN (:ids)""")
            .param("ids", variantIds).query((rs, i) -> new GroupPrice(rs.getLong(1), rs.getLong(2), rs.getLong(3))).list();
    }

    public List<GroupPrice> forGroup(Long groupId) {
        return jdbc.sql("""
            SELECT pl.group_id, p.variant_id, p.price_vnd FROM price_list_prices p JOIN price_lists pl ON pl.id = p.price_list_id
            WHERE pl.group_id = ?""")
            .param(groupId).query((rs, i) -> new GroupPrice(rs.getLong(1), rs.getLong(2), rs.getLong(3))).list();
    }

    /** Upsert giá nhóm; giá null = bỏ giá riêng. Bảng giá của nhóm được tạo tự động khi cần. */
    @Transactional
    public void save(AuthPrincipal p, List<GroupPriceRequest> items, String ip) {
        for (GroupPriceRequest it : items) {
            if (it.customerGroupId() == null || it.variantId() == null) throw new BusinessRuleException("Thiếu nhóm khách hoặc biến thể");
            Long listId = groupList(it.customerGroupId());
            upsertPrice(listId, it.variantId(), it.priceVnd());
        }
        audit.record("STAFF", p.id(), null, "PRICE_LIST_UPDATE", "PRICE_LIST", null, null, Map.of("items", items.size()), ip);
    }

    private Long groupList(Long groupId) {
        return jdbc.sql("SELECT id FROM price_lists WHERE group_id = ?").param(groupId).query(Long.class).optional().orElseGet(() -> {
            String name = jdbc.sql("SELECT name FROM customer_groups WHERE id = ?").param(groupId).query(String.class).optional()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhóm khách id=" + groupId));
            Long id = jdbc.sql("""
                INSERT INTO price_lists (code, name, scope_type, group_id) VALUES (?, ?, 'GROUP', ?) RETURNING id""")
                .params("BGN" + String.format("%04d", groupId), truncate("Giá " + name, 150), groupId).query(Long.class).single();
            jdbc.sql("INSERT INTO price_list_targets (price_list_id, target) VALUES (?, ?)").params(id, groupId.toString()).update();
            return id;
        });
    }

    private void upsertPrice(Long listId, Long variantId, Long price) {
        if (price == null) {
            jdbc.sql("DELETE FROM price_list_prices WHERE price_list_id = ? AND variant_id = ?").params(listId, variantId).update();
            return;
        }
        if (price < 0 || price > 10_000_000_000L) throw new BusinessRuleException("Giá không hợp lệ");
        jdbc.sql("""
            INSERT INTO price_list_prices (price_list_id, variant_id, price_vnd) VALUES (?,?,?)
            ON CONFLICT (price_list_id, variant_id) DO UPDATE SET price_vnd = EXCLUDED.price_vnd, updated_at = now()""")
            .params(listId, variantId, price).update();
    }

    // ---------------- bảng giá: danh sách / chi tiết / lưu ----------------

    public List<PriceList> lists() {
        return queryLists("ORDER BY pl.id DESC");
    }

    private List<PriceList> queryLists(String tail, Object... params) {
        List<PriceList> raw = jdbc.sql("""
            SELECT pl.id, pl.code, pl.name, pl.scope_type, pl.adjust_type, pl.adjust_value, pl.rounding, pl.is_active, pl.group_id,
                   (SELECT count(*) FROM price_list_prices p WHERE p.price_list_id = pl.id), pl.note, pl.updated_at
            FROM price_lists pl """ + " " + tail).params(params)
            .query((rs, i) -> new PriceList(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), List.of(), List.of(),
                rs.getString(5), rs.getLong(6), rs.getInt(7), rs.getBoolean(8), (Long) rs.getObject(9), rs.getInt(10), rs.getString(11),
                rs.getTimestamp(12).toInstant())).list();
        if (raw.isEmpty()) return raw;
        Map<Long, List<String>> targets = new HashMap<>();
        jdbc.sql("SELECT price_list_id, target FROM price_list_targets WHERE price_list_id IN (:ids) ORDER BY target")
            .param("ids", raw.stream().map(PriceList::id).toList())
            .query((rs, i) -> targets.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(rs.getString(2))).list();
        Map<String, String> branchNames = names("SELECT id::text, name FROM branches");
        Map<String, String> groupNames = names("SELECT id::text, name FROM customer_groups");
        List<PriceList> out = new ArrayList<>();
        for (PriceList pl : raw) {
            List<String> t = targets.getOrDefault(pl.id(), List.of());
            List<String> labels = t.stream().map(x -> switch (pl.scopeType()) {
                case "BRANCH" -> branchNames.getOrDefault(x, "Chi nhánh #" + x);
                case "GROUP" -> groupNames.getOrDefault(x, "Nhóm #" + x);
                default -> channelLabel(x);
            }).toList();
            out.add(new PriceList(pl.id(), pl.code(), pl.name(), pl.scopeType(), t, labels, pl.adjustType(), pl.adjustValue(),
                pl.rounding(), pl.active(), pl.groupId(), pl.priceCount(), pl.note(), pl.updatedAt()));
        }
        return out;
    }

    private Map<String, String> names(String sql) {
        Map<String, String> m = new HashMap<>();
        jdbc.sql(sql).query((rs, i) -> m.put(rs.getString(1), rs.getString(2))).list();
        return m;
    }

    static String channelLabel(String c) {
        return switch (c) {
            case "WEB" -> "Website";
            case "SHOWROOM" -> "Showroom";
            case "FACEBOOK" -> "Facebook";
            case "ZALO" -> "Zalo";
            case "SHOPEE" -> "Shopee";
            case "PHONE" -> "Điện thoại";
            case "POS" -> "POS";
            default -> c;
        };
    }

    public PriceList getList(Long id) {
        return queryLists("WHERE pl.id = ?", id).stream().findFirst()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bảng giá id=" + id));
    }

    public PriceListDetail detail(Long id) {
        PriceList pl = getList(id);
        List<PriceRow> rows = jdbc.sql("""
            SELECT v.id, p.id, v.sku, p.name, v.size_label, v.color_label, v.price_vnd, lp.price_vnd
            FROM price_list_prices lp JOIN product_variants v ON v.id = lp.variant_id JOIN products p ON p.id = v.product_id
            WHERE lp.price_list_id = ? ORDER BY p.name, v.sku""").param(id)
            .query((rs, i) -> new PriceRow(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getString(6), rs.getLong(7), rs.getLong(8), rs.getLong(8))).list();
        return new PriceListDetail(pl, rows);
    }

    @Transactional
    public PriceList saveList(AuthPrincipal p, Long id, PriceListRequest r, String ip) {
        String name = r.name() == null ? "" : r.name().trim();
        if (name.isEmpty() || name.length() > 150) throw new BusinessRuleException("Cần tên bảng giá (tối đa 150 ký tự)");
        String scope = upper(r.scopeType(), "ALL");
        if (!SCOPES.contains(scope)) throw new BusinessRuleException("Phạm vi áp dụng không hợp lệ");
        String adjust = upper(r.adjustType(), "NONE");
        if (!ADJUSTS.contains(adjust)) throw new BusinessRuleException("Kiểu điều chỉnh giá không hợp lệ");
        long value = "NONE".equals(adjust) ? 0 : r.adjustValue() == null ? 0 : r.adjustValue();
        if (value < 0 || (adjust.endsWith("_PERCENT") && value > 100)) throw new BusinessRuleException("Mức điều chỉnh không hợp lệ");
        if (!"NONE".equals(adjust) && value == 0) throw new BusinessRuleException("Cần nhập mức điều chỉnh giá");
        int rounding = r.rounding() == null ? 0 : r.rounding();
        if (!Set.of(0, 100, 1000, 10000).contains(rounding)) throw new BusinessRuleException("Kiểu làm tròn không hợp lệ");
        String note = r.note() == null || r.note().isBlank() ? null : truncate(r.note().trim(), 500);

        List<String> targets = new ArrayList<>(new LinkedHashSet<>(r.targets() == null ? List.of()
            : r.targets().stream().filter(x -> x != null && !x.isBlank()).map(x -> x.trim().toUpperCase(Locale.ROOT)).toList()));
        if ("ALL".equals(scope)) targets.clear();
        else if (targets.isEmpty()) throw new BusinessRuleException("Chọn ít nhất 1 đối tượng áp dụng");
        for (String t : targets) {
            boolean ok = switch (scope) {
                case "BRANCH" -> t.matches("\\d{1,18}") && jdbc.sql("SELECT count(*) FROM branches WHERE id = ?").param(Long.valueOf(t)).query(Integer.class).single() > 0;
                case "GROUP" -> t.matches("\\d{1,18}") && jdbc.sql("SELECT count(*) FROM customer_groups WHERE id = ?").param(Long.valueOf(t)).query(Integer.class).single() > 0;
                default -> CHANNELS.contains(t);
            };
            if (!ok) throw new BusinessRuleException("Đối tượng áp dụng không tồn tại: " + t);
        }

        String code = r.code() == null || r.code().isBlank() ? null : r.code().trim().toUpperCase(Locale.ROOT);
        if (code != null && !code.matches("[A-Z0-9_-]{1,40}")) throw new BusinessRuleException("Mã bảng giá chỉ gồm chữ, số, - hoặc _ (tối đa 40 ký tự)");
        try {
            Long savedId;
            if (id == null) {
                if (code == null) {
                    do {
                        code = "BG" + String.format("%04d", jdbc.sql("SELECT nextval('price_list_code_seq')").query(Long.class).single());
                    } while (jdbc.sql("SELECT count(*) FROM price_lists WHERE code = ?").param(code).query(Integer.class).single() > 0);
                }
                savedId = jdbc.sql("""
                    INSERT INTO price_lists (code, name, scope_type, adjust_type, adjust_value, rounding, is_active, note)
                    VALUES (?,?,?,?,?,?,?,?) RETURNING id""")
                    .params(code, name, scope, adjust, value, rounding, r.active() == null || r.active(), note).query(Long.class).single();
            } else {
                PriceList old = getList(id);
                if (old.groupId() != null && (!"GROUP".equals(scope) || !targets.equals(List.of(old.groupId().toString())))) {
                    throw new BusinessRuleException("Bảng giá riêng của nhóm khách chỉ áp dụng cho nhóm đó");
                }
                if (code == null) code = old.code();
                jdbc.sql("""
                    UPDATE price_lists SET code=?, name=?, scope_type=?, adjust_type=?, adjust_value=?, rounding=?, is_active=?, note=?,
                      updated_at=now() WHERE id=?""")
                    .params(code, name, scope, adjust, value, rounding, r.active() == null || r.active(), note, id).update();
                jdbc.sql("DELETE FROM price_list_targets WHERE price_list_id = ?").param(id).update();
                savedId = id;
            }
            for (String t : targets) {
                jdbc.sql("INSERT INTO price_list_targets (price_list_id, target) VALUES (?, ?)").params(savedId, t).update();
            }
            audit.record("STAFF", p.id(), null, id == null ? "PRICE_LIST_CREATE" : "PRICE_LIST_UPDATE", "PRICE_LIST",
                String.valueOf(savedId), null, Map.of("code", code, "scope", scope, "adjust", adjust, "value", value), ip);
            return getList(savedId);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Mã bảng giá đã tồn tại: " + code);
        }
    }

    @Transactional
    public PriceListDetail setPrices(AuthPrincipal p, Long id, List<PriceInput> items, String ip) {
        getList(id);
        if (items == null || items.isEmpty()) throw new BusinessRuleException("Chưa có giá nào để lưu");
        if (items.size() > 5000) throw new BusinessRuleException("Tối đa 5.000 dòng mỗi lần");
        for (PriceInput it : items) {
            if (it.variantId() == null) throw new BusinessRuleException("Thiếu phiên bản sản phẩm");
            upsertPrice(id, it.variantId(), it.priceVnd());
        }
        jdbc.sql("UPDATE price_lists SET updated_at = now() WHERE id = ?").param(id).update();
        audit.record("STAFF", p.id(), null, "PRICE_LIST_PRICES", "PRICE_LIST", String.valueOf(id), null, Map.of("items", items.size()), ip);
        return detail(id);
    }

    @Transactional
    public void deleteList(AuthPrincipal p, Long id, String ip) {
        if (jdbc.sql("DELETE FROM price_lists WHERE id = ?").param(id).update() == 0) {
            throw new ResourceNotFoundException("Không tìm thấy bảng giá id=" + id);
        }
        audit.record("STAFF", p.id(), null, "PRICE_LIST_DELETE", "PRICE_LIST", String.valueOf(id), null, null, ip);
    }

    // ---------------- xuất / nhập file ----------------

    private static final List<Object> HEADER = List.of("Mã bảng giá", "Tên bảng giá", "SKU", "Tên sản phẩm", "Phiên bản", "Giá bán lẻ", "Giá bảng giá");

    /** listId null = mọi bảng giá (chỉ các giá riêng); có listId = mọi phiên bản đang bán, cột giá để trống nếu chưa có giá riêng. */
    public FileDto export(Long listId) {
        List<List<Object>> rows = new ArrayList<>();
        rows.add(HEADER);
        if (listId == null) {
            jdbc.sql("""
                SELECT pl.code, pl.name, v.sku, p.name, concat_ws(' · ', v.size_label, v.color_label), v.price_vnd, lp.price_vnd
                FROM price_list_prices lp JOIN price_lists pl ON pl.id = lp.price_list_id
                JOIN product_variants v ON v.id = lp.variant_id JOIN products p ON p.id = v.product_id
                ORDER BY pl.code, p.name, v.sku""")
                .query((rs, i) -> rows.add(List.of(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                    rs.getString(5), rs.getLong(6), rs.getLong(7)))).list();
        } else {
            PriceList pl = getList(listId);
            jdbc.sql("""
                SELECT v.sku, p.name, concat_ws(' · ', v.size_label, v.color_label), v.price_vnd, lp.price_vnd
                FROM product_variants v JOIN products p ON p.id = v.product_id
                LEFT JOIN price_list_prices lp ON lp.variant_id = v.id AND lp.price_list_id = ?
                WHERE v.is_active AND p.status <> 'ARCHIVED' ORDER BY p.name, v.sku""").param(listId)
                .query((rs, i) -> {
                    List<Object> row = new ArrayList<>(List.of(pl.code(), pl.name(), rs.getString(1), rs.getString(2), rs.getString(3), rs.getLong(4)));
                    Object price = rs.getObject(5);
                    row.add(price == null ? "" : ((Number) price).longValue());
                    return rows.add(row);
                }).list();
        }
        byte[] bytes = SimpleXlsx.write("Bang gia", rows, new int[] { 14, 28, 22, 36, 22, 14, 14 });
        String name = "bang-gia-" + (listId == null ? "tat-ca" : getList(listId).code().toLowerCase(Locale.ROOT)) + "-" + LocalDate.now() + ".xlsx";
        return new FileDto(name, Base64.getEncoder().encodeToString(bytes));
    }

    /** Cột cần có: Mã bảng giá (hoặc chọn bảng giá trên màn hình), SKU, Giá bảng giá. Ô giá để trống = bỏ giá riêng. */
    @Transactional
    public ImportResult importFile(AuthPrincipal p, byte[] data, String fileName, Long forListId, boolean apply, String ip) {
        List<List<String>> sheet = SimpleXlsx.read(data, fileName);
        if (sheet.isEmpty()) throw new BusinessRuleException("File trống");
        List<String> head = sheet.get(0).stream().map(s -> s == null ? "" : s.trim().toLowerCase(Locale.ROOT)).toList();
        int cCode = head.indexOf("mã bảng giá");
        int cSku = head.indexOf("sku");
        int cPrice = head.indexOf("giá bảng giá");
        if (cSku < 0 || cPrice < 0) throw new BusinessRuleException("File cần có cột SKU và Giá bảng giá (dùng file xuất ra làm mẫu)");
        if (cCode < 0 && forListId == null) throw new BusinessRuleException("File cần có cột Mã bảng giá");
        if (sheet.size() > 20_001) throw new BusinessRuleException("Tối đa 20.000 dòng mỗi file");
        Map<String, Long> listIds = new HashMap<>();
        jdbc.sql("SELECT code, id FROM price_lists").query((rs, i) -> listIds.put(rs.getString(1), rs.getLong(2))).list();
        String forCode = forListId == null ? null : getList(forListId).code();

        List<ImportRow> rows = new ArrayList<>();
        Map<String, Long> skuIds = new HashMap<>();
        int updates = 0, removals = 0, errors = 0;
        Map<Long, Map<Long, Long>> todo = new LinkedHashMap<>();
        for (int r = 1; r < sheet.size(); r++) {
            List<String> row = sheet.get(r);
            String sku = cell(row, cSku);
            String code = forCode != null ? forCode : cell(row, cCode).toUpperCase(Locale.ROOT);
            String rawPrice = cell(row, cPrice).replaceAll("[\\s.,đ]", "");
            if (sku.isEmpty() && rawPrice.isEmpty()) continue;
            Long lid = listIds.get(code);
            if (lid == null) {
                rows.add(new ImportRow(r + 1, code, sku, null, "ERROR", "Không có bảng giá mã " + code));
                errors++;
                continue;
            }
            Long vid = skuIds.computeIfAbsent(sku, s -> jdbc.sql("SELECT id FROM product_variants WHERE sku = ?").param(s)
                .query(Long.class).optional().orElse(-1L));
            if (vid < 0) {
                rows.add(new ImportRow(r + 1, code, sku, null, "ERROR", "Không tìm thấy SKU"));
                errors++;
                continue;
            }
            Long price = null;
            if (!rawPrice.isEmpty()) {
                if (!rawPrice.matches("\\d{1,11}")) {
                    rows.add(new ImportRow(r + 1, code, sku, null, "ERROR", "Giá không hợp lệ: " + cell(row, cPrice)));
                    errors++;
                    continue;
                }
                price = Long.parseLong(rawPrice);
            }
            if (price == null && jdbc.sql("SELECT count(*) FROM price_list_prices WHERE price_list_id = ? AND variant_id = ?")
                .params(lid, vid).query(Integer.class).single() == 0) {
                continue; // ô trống và chưa có giá riêng: không đổi gì
            }
            todo.computeIfAbsent(lid, k -> new LinkedHashMap<>()).put(vid, price);
            if (price == null) removals++;
            else updates++;
            rows.add(new ImportRow(r + 1, code, sku, price, price == null ? "REMOVE" : "SET", price == null ? "Bỏ giá riêng" : "Đặt giá"));
        }
        boolean doApply = apply && errors == 0;
        if (doApply) {
            for (var e : todo.entrySet()) {
                for (var v : e.getValue().entrySet()) upsertPrice(e.getKey(), v.getKey(), v.getValue());
                jdbc.sql("UPDATE price_lists SET updated_at = now() WHERE id = ?").param(e.getKey()).update();
            }
            audit.record("STAFF", p.id(), null, "PRICE_LIST_IMPORT", "PRICE_LIST", forListId == null ? null : forListId.toString(), null,
                Map.of("updates", updates, "removals", removals), ip);
        }
        List<ImportRow> shown = rows.size() > 500 ? rows.subList(0, 500) : rows;
        return new ImportResult(doApply, updates + removals + errors, updates, removals, errors, shown);
    }

    private static String cell(List<String> row, int i) {
        return i < 0 || i >= row.size() || row.get(i) == null ? "" : row.get(i).trim();
    }

    private static String upper(String s, String dflt) {
        return s == null || s.isBlank() ? dflt : s.trim().toUpperCase(Locale.ROOT);
    }

    private static String truncate(String s, int n) {
        return s.length() <= n ? s : s.substring(0, n);
    }
}
