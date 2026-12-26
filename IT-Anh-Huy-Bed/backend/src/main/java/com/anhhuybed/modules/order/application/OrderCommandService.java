package com.anhhuybed.modules.order.application;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.catalog.domain.Product;
import com.anhhuybed.modules.catalog.domain.ProductVariant;
import com.anhhuybed.modules.catalog.infrastructure.ProductRepository;
import com.anhhuybed.modules.catalog.infrastructure.ProductVariantRepository;
import com.anhhuybed.modules.config.ConfigService;
import com.anhhuybed.modules.inventory.application.InventoryService;
import com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand;
import com.anhhuybed.modules.inventory.domain.Branch;
import com.anhhuybed.modules.inventory.domain.MovementType;
import com.anhhuybed.modules.inventory.domain.Warehouse;
import com.anhhuybed.modules.inventory.infrastructure.BranchRepository;
import com.anhhuybed.modules.inventory.infrastructure.WarehouseRepository;
import com.anhhuybed.modules.notification.application.EmailSender;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import com.anhhuybed.modules.order.domain.Order;
import com.anhhuybed.modules.order.domain.OrderLine;
import com.anhhuybed.modules.order.domain.OrderStatus;
import com.anhhuybed.modules.order.infrastructure.OrderLineRepository;
import com.anhhuybed.modules.order.infrastructure.OrderRepository;
import com.anhhuybed.modules.payment.domain.PaymentStatus;
import com.anhhuybed.modules.pricing.PriceListService;
import com.anhhuybed.modules.promotion.PromotionService;
import com.anhhuybed.modules.warranty.WarrantyService;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Creates orders (admin manual orders per channel and storefront orders) and moves them through their lifecycle.
 * Prices, discounts, VAT and stock are always recomputed here, never trusted from the client.
 */
@Service
public class OrderCommandService {

    public static final Set<String> CHANNELS = Set.of("WEB", "FACEBOOK", "SHOWROOM", "ZALO", "SHOPEE", "PHONE", "POS");
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Map<OrderStatus, Set<OrderStatus>> TRANSITIONS = Map.of(
        OrderStatus.DRAFT, EnumSet.of(OrderStatus.PENDING_CONFIRMATION, OrderStatus.CANCELLED),
        OrderStatus.PENDING_CONFIRMATION, EnumSet.of(OrderStatus.CONFIRMED, OrderStatus.CANCELLED),
        OrderStatus.CONFIRMED, EnumSet.of(OrderStatus.PROCESSING, OrderStatus.COMPLETED, OrderStatus.CANCELLED),
        OrderStatus.PROCESSING, EnumSet.of(OrderStatus.COMPLETED, OrderStatus.CANCELLED),
        OrderStatus.COMPLETED, EnumSet.noneOf(OrderStatus.class),
        OrderStatus.CANCELLED, EnumSet.noneOf(OrderStatus.class));

    private final OrderRepository orderRepository;
    private final OrderLineRepository lineRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductRepository productRepository;
    private final BranchRepository branchRepository;
    private final WarehouseRepository warehouseRepository;
    private final InventoryService inventoryService;
    private final PriceListService priceListService;
    private final PromotionService promotionService;
    private final WarrantyService warrantyService;
    private final ConfigService configService;
    private final EmailSender emailSender;
    private final AuditLogService audit;
    private final JdbcClient jdbc;
    private final String adminUrl;

    public OrderCommandService(OrderRepository orderRepository, OrderLineRepository lineRepository,
        ProductVariantRepository variantRepository, ProductRepository productRepository, BranchRepository branchRepository,
        WarehouseRepository warehouseRepository, InventoryService inventoryService, PriceListService priceListService,
        PromotionService promotionService, WarrantyService warrantyService, ConfigService configService,
        EmailSender emailSender, AuditLogService audit, JdbcClient jdbc, @Value("${app.admin-url}") String adminUrl) {
        this.orderRepository = orderRepository;
        this.lineRepository = lineRepository;
        this.variantRepository = variantRepository;
        this.productRepository = productRepository;
        this.branchRepository = branchRepository;
        this.warehouseRepository = warehouseRepository;
        this.inventoryService = inventoryService;
        this.priceListService = priceListService;
        this.promotionService = promotionService;
        this.warrantyService = warrantyService;
        this.configService = configService;
        this.emailSender = emailSender;
        this.audit = audit;
        this.jdbc = jdbc;
        this.adminUrl = adminUrl.replaceAll("/+$", "");
    }

    // ---------------- requests / quote ----------------

    public record LineRequest(Long variantId, Integer quantity) {}

    public record CreateOrderRequest(
        String channel,
        Long customerId,
        Long customerGroupId,
        String customerName,
        String customerPhone,
        String customerEmail,
        String shippingAddress,
        String province,
        List<LineRequest> lines,
        String promotionCode,
        Long shippingFeeVnd,
        String carrierCode,
        String note,
        Boolean confirmNow,
        Boolean invoiceRequested,
        String invoiceCompany,
        String invoiceTaxCode,
        String invoiceAddress,
        String invoiceEmail,
        String orderCode,
        Boolean saveAsDraft,
        OrderExtras extras
    ) {
        public CreateOrderRequest(String channel, Long customerId, Long customerGroupId, String customerName, String customerPhone,
            String customerEmail, String shippingAddress, String province, List<LineRequest> lines, String promotionCode,
            Long shippingFeeVnd, String carrierCode, String note, Boolean confirmNow, Boolean invoiceRequested,
            String invoiceCompany, String invoiceTaxCode, String invoiceAddress, String invoiceEmail, String orderCode) {
            this(channel, customerId, customerGroupId, customerName, customerPhone, customerEmail, shippingAddress, province, lines,
                promotionCode, shippingFeeVnd, carrierCode, note, confirmNow, invoiceRequested, invoiceCompany, invoiceTaxCode,
                invoiceAddress, invoiceEmail, orderCode, null, null);
        }
        public CreateOrderRequest(String channel, Long customerId, Long customerGroupId, String customerName, String customerPhone,
            String customerEmail, String shippingAddress, String province, List<LineRequest> lines, String promotionCode,
            Long shippingFeeVnd, String carrierCode, String note, Boolean confirmNow, Boolean invoiceRequested,
            String invoiceCompany, String invoiceTaxCode, String invoiceAddress, String invoiceEmail, String orderCode, Boolean saveAsDraft) {
            this(channel, customerId, customerGroupId, customerName, customerPhone, customerEmail, shippingAddress, province, lines,
                promotionCode, shippingFeeVnd, carrierCode, note, confirmNow, invoiceRequested, invoiceCompany, invoiceTaxCode,
                invoiceAddress, invoiceEmail, orderCode, saveAsDraft, null);
        }
    }

    /**
     * Staff-only extras on the Sapo-style create screen. shippingMethod: CARRIER (hãng vận chuyển), SELF (tự giao),
     * DELIVERED (khách nhận hàng ngay: đơn hoàn tất khi tạo), LATER (giao hàng sau). paid=true records a full payment.
     */
    public record OrderExtras(Long branchId, Long assignedTo, java.time.LocalDate orderedOn, java.time.LocalDate deliveryDate,
        String tags, Long manualDiscountVnd, String shippingMethod, Long codVnd, Integer weightG, Integer lengthCm,
        Integer widthCm, Integer heightCm, String deliveryRequirement, String shippingNote, Boolean paid, String paymentMethod) {}

    public record QuoteLine(Long variantId, String sku, String name, String sizeLabel, String colorLabel, int quantity,
        long unitPriceVnd, long lineTotalVnd, int vatRate, long taxVnd, int available, long discountVnd) {}

    /** Một khuyến mại đã áp (mã hoặc chương trình tự động), để hiện trên màn tạo đơn / giỏ hàng. */
    public record QuotePromotion(Long promotionId, String code, String name, String promoType, long discountVnd, long shippingDiscountVnd) {}

    public record Quote(List<QuoteLine> lines, long subtotalVnd, long discountVnd, long shippingFeeVnd,
        long shippingDiscountVnd, long taxVnd, long totalVnd, String promotionCode, Long promotionId,
        List<QuotePromotion> promotions, @com.fasterxml.jackson.annotation.JsonIgnore PromotionService.Evaluation evaluation) {}

    /** Server-side pricing used by both the cart preview and order creation. */
    @Transactional(readOnly = true)
    public Quote quote(CreateOrderRequest req, boolean staffMayOverrideShipping) {
        if (req.lines() == null || req.lines().isEmpty()) throw new BusinessRuleException("Đơn hàng cần ít nhất 1 sản phẩm");
        // TreeMap sorts variantId ascending -> prevents PostgreSQL deadlock when locking inventory_balances concurrently
        Map<Long, Integer> qty = new java.util.TreeMap<>();
        for (LineRequest l : req.lines()) {
            if (l.variantId() == null || l.quantity() == null || l.quantity() <= 0 || l.quantity() > 999) {
                throw new BusinessRuleException("Số lượng sản phẩm không hợp lệ");
            }
            qty.merge(l.variantId(), l.quantity(), Integer::sum);
        }
        Map<Long, ProductVariant> variants = variantRepository.findAllById(qty.keySet()).stream()
            .collect(Collectors.toMap(ProductVariant::getId, Function.identity()));
        Map<Long, Product> products = productRepository.findAllById(
                variants.values().stream().map(ProductVariant::getProductId).collect(Collectors.toSet())).stream()
            .collect(Collectors.toMap(Product::getId, Function.identity()));
        Long groupId = resolveGroup(req);
        String channel = normalizeChannel(req.channel());
        Long branchId = staffMayOverrideShipping && req.extras() != null && req.extras().branchId() != null
            ? req.extras().branchId()
            : branchRepository.findByActiveTrueOrderByIdAsc().stream().filter(Branch::isDefaultBranch).map(Branch::getId).findFirst().orElse(null);
        Map<Long, Long> groupPrices = priceListService.priceMap(groupId, branchId, channel, qty.keySet());
        Map<Long, Integer> stock = inventoryService.getPublicAvailabilityMap(qty.keySet());

        record Priced(ProductVariant v, Product p, int qty, long unit) {}
        List<Priced> priced = new ArrayList<>();
        List<PromotionService.CartLine> cart = new ArrayList<>();
        long subtotal = 0;
        for (var e : qty.entrySet()) {
            ProductVariant v = variants.get(e.getKey());
            Product p = v == null ? null : products.get(v.getProductId());
            if (v == null || p == null || !v.isActive() || "ARCHIVED".equals(p.getStatus())
                || (!staffMayOverrideShipping && !"ACTIVE".equals(p.getStatus()))) {
                throw new BusinessRuleException("Sản phẩm không còn bán (biến thể id=" + e.getKey() + ")");
            }
            long unit = groupPrices.getOrDefault(v.getId(), v.getPriceVnd());
            priced.add(new Priced(v, p, e.getValue(), unit));
            cart.add(new PromotionService.CartLine(v.getId(), p.getId(), p.getCategoryId(), e.getValue(), unit));
            subtotal += unit * e.getValue();
        }

        long shipping = staffMayOverrideShipping && req.shippingFeeVnd() != null
            ? Math.max(0, req.shippingFeeVnd())
            : configService.suggestShippingFee(req.province(), subtotal);
        String phone = req.customerPhone() == null ? null : req.customerPhone().replaceAll("[\\s.-]", "");
        PromotionService.Evaluation ev = promotionService.evaluate(req.promotionCode(), new PromotionService.Context(cart, subtotal,
            shipping, channel, groupId, req.customerId(), phone, branchId, req.province(), java.time.Instant.now()));
        long discount = ev.productDiscountVnd() + ev.orderDiscountVnd();
        long shipDiscount = Math.min(shipping, ev.shippingDiscountVnd());
        if (staffMayOverrideShipping && req.extras() != null && req.extras().manualDiscountVnd() != null) {
            long manual = Math.max(0, req.extras().manualDiscountVnd());
            discount = discount + manual;
        }
        discount = Math.min(subtotal, discount);

        List<QuoteLine> lines = new ArrayList<>();
        for (Priced x : priced) {
            long lineTotal = x.unit() * x.qty();
            lines.add(new QuoteLine(x.v().getId(), x.v().getSku(), x.p().getName(), x.v().getSizeLabel(), x.v().getColorLabel(), x.qty(),
                x.unit(), lineTotal, x.p().getVatRate(), vatPortion(lineTotal, x.p().getVatRate()), stock.getOrDefault(x.v().getId(), 0),
                Math.min(lineTotal, ev.lineDiscounts().getOrDefault(x.v().getId(), 0L))));
        }
        // Prices include VAT; the order-level discount reduces the VAT base proportionally.
        long grossTax = lines.stream().mapToLong(QuoteLine::taxVnd).sum();
        long tax = subtotal == 0 ? 0 : Math.round((double) grossTax * (subtotal - discount) / subtotal);
        long total = subtotal - discount + shipping - shipDiscount;
        List<QuotePromotion> promos = ev.applied().stream().map(a -> new QuotePromotion(a.promotionId(), a.code(), a.name(),
            a.promoType(), a.discountVnd(), a.shippingDiscountVnd())).toList();
        return new Quote(lines, subtotal, discount, shipping, shipDiscount, tax, total, ev.code(), ev.codePromotionId(), promos, ev);
    }

    /** VAT already contained in a VAT-inclusive amount, e.g. 11,000,000 at 10% contains 1,000,000. */
    static long vatPortion(long grossVnd, int ratePercent) {
        if (ratePercent <= 0) return 0;
        return Math.round((double) grossVnd * ratePercent / (100 + ratePercent));
    }

    // ---------------- create ----------------

    @Transactional
    public OrderDetailDto create(AuthPrincipal actor, CreateOrderRequest req, String idempotencyKey, String ip) {
        boolean staff = actor != null && actor.actorType() == ActorType.STAFF;
        String channel = staff ? normalizeChannel(req.channel()) : "WEB";
        String name = required(req.customerName(), "Cần tên khách hàng", 150);
        String phone = required(req.customerPhone(), "Cần số điện thoại", 20).replaceAll("[\\s.-]", "");
        if (!phone.matches("^\\+?\\d{9,15}$")) throw new BusinessRuleException("Số điện thoại không hợp lệ");
        // Scope idempotencyKey to caller identity so another anonymous user can never read or mutate someone else's order PII.
        // Column constraint: CHECK (length(idempotency_key) <= 100) in V2 migration.
        String scopedKey = null;
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            String prefix = staff ? ("S:" + actor.id()) : (actor != null ? ("C:" + actor.id()) : ("G:" + phone));
            String rawScoped = prefix + ":" + idempotencyKey.trim();
            if (rawScoped.length() <= 100) {
                scopedKey = rawScoped;
            } else {
                try {
                    byte[] digest = java.security.MessageDigest.getInstance("SHA-256")
                        .digest(rawScoped.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    scopedKey = "H:" + java.util.HexFormat.of().formatHex(digest);
                } catch (java.security.NoSuchAlgorithmException ex) {
                    scopedKey = rawScoped.substring(0, 100);
                }
            }
            final String lookupKey = scopedKey;
            var existing = orderRepository.findAll((root, q, cb) -> cb.equal(root.get("idempotencyKey"), lookupKey));
            if (!existing.isEmpty()) return detail(existing.get(0));
        }
        boolean pickupNow = staff && req.extras() != null && "DELIVERED".equalsIgnoreCase(String.valueOf(req.extras().shippingMethod()));
        String address = staff && ("SHOWROOM".equals(channel) || pickupNow) && (req.shippingAddress() == null || req.shippingAddress().isBlank())
            ? "Nhận tại showroom" : required(req.shippingAddress(), "Cần địa chỉ giao hàng", 1000);

        Quote q = quote(req, staff);
        OrderExtras ex = staff ? req.extras() : null;
        Long wantedBranch = ex == null ? null : ex.branchId();
        Branch branch = branchRepository.findByActiveTrueOrderByIdAsc().stream()
            .filter(b -> wantedBranch != null ? b.getId().equals(wantedBranch) : b.isDefaultBranch()).findFirst()
            .or(() -> wantedBranch != null ? java.util.Optional.empty() : branchRepository.findByActiveTrueOrderByIdAsc().stream().findFirst())
            .orElseThrow(() -> new BusinessRuleException(wantedBranch != null ? "Chi nhánh không tồn tại" : "Chưa cấu hình chi nhánh"));
        if (staff && !actor.hasBranchAccess(branch.getId())) throw new ForbiddenException("Bạn không có quyền tạo đơn cho chi nhánh này");
        Warehouse wh = warehouseRepository.findByBranchIdAndActiveTrueOrderByIdAsc(branch.getId()).stream().findFirst()
            .orElseThrow(() -> new BusinessRuleException("Chi nhánh chưa có kho"));

        // Sapo "Lưu nháp": a staff draft holds no stock and sends no notification until it becomes a real order.
        boolean draft = staff && Boolean.TRUE.equals(req.saveAsDraft());
        for (QuoteLine l : q.lines()) {
            if (!draft && l.available() < l.quantity()) {
                throw new BusinessRuleException("Không đủ tồn: " + l.name() + " " + nz(l.sizeLabel()) + " còn " + l.available() + ", cần " + l.quantity());
            }
        }

        Order o = new Order();
        o.setOrderCode(staff ? resolveOrderCode(req.orderCode()) : nextOrderCode());
        o.setIdempotencyKey(scopedKey);
        o.setBranchId(branch.getId());
        o.setCustomerId(req.customerId() != null ? req.customerId() : linkCustomerByPhone(name, phone, blank(req.customerEmail())));
        o.setCustomerGroupId(resolveGroup(req));
        o.setCustomerName(name);
        o.setCustomerPhone(phone);
        o.setCustomerEmail(blank(req.customerEmail()));
        o.setShippingAddress(address);
        o.setChannel(channel);
        o.setOrderStatus(draft ? OrderStatus.DRAFT : OrderStatus.PENDING_CONFIRMATION);
        o.setSubtotalVnd(q.subtotalVnd());
        o.setDiscountVnd(q.discountVnd() + q.shippingDiscountVnd());
        o.setShippingFeeVnd(q.shippingFeeVnd());
        o.setTaxVnd(q.taxVnd());
        o.setTotalVnd(q.totalVnd());
        o.setPromotionCode(q.promotionCode());
        o.setCarrierCode(blank(req.carrierCode()));
        o.setNote(blank(req.note()));
        o.setInvoiceRequested(Boolean.TRUE.equals(req.invoiceRequested()));
        o.setInvoiceCompany(blank(req.invoiceCompany()));
        o.setInvoiceTaxCode(blank(req.invoiceTaxCode()));
        o.setInvoiceAddress(blank(req.invoiceAddress()));
        o.setInvoiceEmail(blank(req.invoiceEmail()));
        o.setCreatedBy(staff ? actor.id() : null);
        o.setStockState(draft ? "NONE" : "RESERVED");
        Order saved = orderRepository.save(o);
        if (ex != null) applyExtras(saved.getId(), ex, q, draft);
        rememberAddress(saved.getCustomerId(), name, phone, address, blank(req.province()));

        for (QuoteLine l : q.lines()) {
            OrderLine ol = new OrderLine();
            ol.setOrderId(saved.getId());
            ol.setVariantId(l.variantId());
            ol.setSkuSnapshot(l.sku());
            ol.setNameSnapshot(l.name());
            ol.setSizeSnapshot(l.sizeLabel());
            ol.setColorSnapshot(l.colorLabel());
            ol.setQuantity(l.quantity());
            ol.setUnitPriceVnd(l.unitPriceVnd());
            ol.setDiscountVnd(l.discountVnd());
            ol.setTaxVnd(l.taxVnd());
            ol.setLineTotalVnd(l.lineTotalVnd());
            lineRepository.save(ol);
            if (draft) continue;
            inventoryService.recordMovement(system(actor), new RecordMovementCommand(wh.getId(), l.variantId(), MovementType.RESERVE,
                l.quantity(), "ORDER", saved.getOrderCode(), "Giữ hàng cho đơn " + saved.getOrderCode(), null, null), ip);
        }
        if (!draft) {
            promotionService.record(saved.getId(), q.evaluation(), saved.getCustomerId(), phone);
        }
        snapshotLineCost(saved.getId());

        history(saved.getId(), "ORDER", null, saved.getOrderStatus().name(), (draft ? "Lưu nháp kênh " : "Tạo đơn kênh ") + channel, actor);
        audit.record(staff ? "STAFF" : "CUSTOMER", actor == null ? null : actor.id(), branch.getId(), "ORDER_CREATE", "ORDER",
            String.valueOf(saved.getId()), null, Map.of("orderCode", saved.getOrderCode(), "channel", channel, "totalVnd", saved.getTotalVnd()), ip);

        if (draft) return detail(orderRepository.findById(saved.getId()).orElseThrow());
        boolean handedOver = ex != null && "DELIVERED".equals(ex.shippingMethod());
        if (staff && (Boolean.TRUE.equals(req.confirmNow()) || handedOver)) {
            changeStatus(actor, saved.getId(), OrderStatus.CONFIRMED, "Xác nhận ngay khi tạo", ip);
        }
        if (ex != null && Boolean.TRUE.equals(ex.paid()) && orderOps != null && saved.getTotalVnd() > 0) {
            String method = ex.paymentMethod() == null || ex.paymentMethod().isBlank() ? "CASH" : ex.paymentMethod();
            orderRepository.flush(); // plain-SQL payment update below must not be overwritten by a later entity flush
            orderOps.receive(actor, saved.getId(), new OrderOpsService.ReceiveRequest(saved.getTotalVnd(), method, null, "Thanh toán khi tạo đơn"), ip);
            reload(saved.getId());
        }
        if (handedOver) {
            orderRepository.flush();
            jdbc.sql("UPDATE orders SET fulfillment_status = 'DELIVERED' WHERE id = ?").param(saved.getId()).update();
            reload(saved.getId());
            changeStatus(actor, saved.getId(), OrderStatus.COMPLETED, "Khách đã nhận hàng khi tạo đơn", ip);
        }
        notifyNewOrder(saved, q);
        return detail(orderRepository.findById(saved.getId()).orElseThrow());
    }

    private OrderOpsService orderOps;

    /** Lưu lựa chọn thanh toán của khách trên web (QR, MOMO hoặc COD) — chỉ ghi lần đầu, không ghi đè khi replay Idempotency-Key. */
    @Transactional
    public void setPreferredPayment(Long orderId, String method) {
        jdbc.sql("UPDATE orders SET preferred_payment = ? WHERE id = ? AND preferred_payment IS NULL").params(method, orderId).update();
    }

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager em;

    /** Re-read the managed order after plain-SQL updates so a later save does not write stale columns back. */
    private void reload(Long orderId) {
        Order managed = em.find(Order.class, orderId);
        if (managed != null) em.refresh(managed);
    }

    @org.springframework.beans.factory.annotation.Autowired
    void setOrderOps(@org.springframework.context.annotation.Lazy OrderOpsService orderOps) {
        this.orderOps = orderOps;
    }

    static final Set<String> SHIP_METHODS = Set.of("CARRIER", "SELF", "DELIVERED", "LATER");
    static final Set<String> DELIVERY_REQS = Set.of("VIEW_NO_TRY", "TRY_ALLOWED", "NO_VIEW");

    private void applyExtras(Long orderId, OrderExtras ex, Quote q, boolean draft) {
        String method = ex.shippingMethod() == null || ex.shippingMethod().isBlank() ? "CARRIER" : ex.shippingMethod().trim().toUpperCase(java.util.Locale.ROOT);
        if (!SHIP_METHODS.contains(method)) throw new BusinessRuleException("Hình thức giao hàng không hợp lệ");
        if ("DELIVERED".equals(method) && draft) throw new BusinessRuleException("Đơn nháp không thể chọn 'Đã giao hàng'");
        String req = ex.deliveryRequirement() == null || ex.deliveryRequirement().isBlank() ? null : ex.deliveryRequirement().trim().toUpperCase(java.util.Locale.ROOT);
        if (req != null && !DELIVERY_REQS.contains(req)) throw new BusinessRuleException("Yêu cầu giao hàng không hợp lệ");
        if (ex.codVnd() != null && (ex.codVnd() < 0 || ex.codVnd() > q.totalVnd())) throw new BusinessRuleException("Tiền thu hộ COD phải từ 0 đến tổng tiền đơn");
        checkRange(ex.weightG(), 1, 1_000_000, "Khối lượng");
        checkRange(ex.lengthCm(), 1, 1000, "Chiều dài");
        checkRange(ex.widthCm(), 1, 1000, "Chiều rộng");
        checkRange(ex.heightCm(), 1, 1000, "Chiều cao");
        String shipNote = blank(ex.shippingNote());
        if (shipNote != null && shipNote.length() > 255) throw new BusinessRuleException("Ghi chú giao hàng tối đa 255 ký tự");
        String tags = blank(ex.tags());
        if (tags != null && tags.length() > 300) throw new BusinessRuleException("Tag tối đa 300 ký tự");
        if (ex.assignedTo() != null && !jdbc.sql("SELECT EXISTS (SELECT 1 FROM staff_users WHERE id = ? AND status = 'ACTIVE')")
                .param(ex.assignedTo()).query(Boolean.class).single()) throw new BusinessRuleException("Nhân viên phụ trách không hợp lệ");
        if (ex.orderedOn() != null && ex.orderedOn().isAfter(java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")))) {
            throw new BusinessRuleException("Ngày đặt hàng không được ở tương lai");
        }
        long manual = ex.manualDiscountVnd() == null ? 0 : Math.max(0, ex.manualDiscountVnd());
        jdbc.sql("""
            UPDATE orders SET ordered_at = coalesce(?::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', created_at),
              shipping_method = ?, planned_cod_vnd = ?, package_weight_g = ?, package_length_cm = ?, package_width_cm = ?,
              package_height_cm = ?, delivery_requirement = ?, shipping_note = ?, manual_discount_vnd = ?,
              assigned_to = coalesce(?, assigned_to), delivery_date = coalesce(?, delivery_date), tags = coalesce(?, tags)
            WHERE id = ?""")
            .params(ex.orderedOn() == null ? null : java.sql.Date.valueOf(ex.orderedOn()), method, ex.codVnd(), ex.weightG(), ex.lengthCm(),
                ex.widthCm(), ex.heightCm(), req, shipNote, manual, ex.assignedTo(),
                ex.deliveryDate() == null ? null : java.sql.Date.valueOf(ex.deliveryDate()), tags, orderId)
            .update();
    }

    private static void checkRange(Integer v, int min, int max, String label) {
        if (v != null && (v < min || v > max)) throw new BusinessRuleException(label + " phải từ " + min + " đến " + max);
    }

    private com.anhhuybed.modules.crm.application.CustomerInsightsService customerInsights;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setCustomerInsights(com.anhhuybed.modules.crm.application.CustomerInsightsService customerInsights) {
        this.customerInsights = customerInsights;
    }

    /** Copy the variant's current average cost onto each line (profit reports use the cost at sale time). */
    private void snapshotLineCost(Long orderId) {
        jdbc.sql("UPDATE order_lines l SET cost_vnd = v.cost_vnd FROM product_variants v WHERE v.id = l.variant_id AND l.order_id = ?")
            .param(orderId).update();
    }

    /**
     * Guests order with just name + phone + address. Group them by phone into a customer record (no password) so
     * the admin sees every buyer and their history; registering later with the same phone claims the record.
     */
    private Long linkCustomerByPhone(String name, String phone, String email) {
        Long id = jdbc.sql("SELECT id FROM customers WHERE phone = ?").param(phone).query(Long.class).optional().orElse(null);
        if (id != null) return id;
        boolean emailFree = email != null
            && !jdbc.sql("SELECT EXISTS (SELECT 1 FROM customers WHERE lower(email) = lower(?))").param(email).query(Boolean.class).single();
        return jdbc.sql("""
            INSERT INTO customers (phone, full_name, email, status) VALUES (?, ?, ?, 'ACTIVE')
            ON CONFLICT (phone) DO UPDATE SET updated_at = now() RETURNING id""")
            .params(phone, name, emailFree ? email.toLowerCase(java.util.Locale.ROOT) : null)
            .query(Long.class).single();
    }

    private void rememberAddress(Long customerId, String name, String phone, String address, String province) {
        if (customerId == null || address == null || "Nhận tại showroom".equals(address)) return;
        boolean known = jdbc.sql("SELECT EXISTS (SELECT 1 FROM customer_addresses WHERE customer_id = ? AND lower(street_address) = lower(?))")
            .params(customerId, address).query(Boolean.class).single();
        if (known) return;
        boolean first = !jdbc.sql("SELECT EXISTS (SELECT 1 FROM customer_addresses WHERE customer_id = ?)").param(customerId).query(Boolean.class).single();
        jdbc.sql("INSERT INTO customer_addresses (customer_id, recipient_name, phone, province, street_address, is_default) VALUES (?,?,?,?,?,?)")
            .params(customerId, name, phone, province, address, first).update();
    }

    // ---------------- lifecycle ----------------

    @Transactional
    public OrderDetailDto changeStatus(AuthPrincipal actor, Long orderId, OrderStatus target, String note, String ip) {
        Order o = loadForStaff(actor, orderId);
        OrderStatus from = o.getOrderStatus();
        if (from == target) return detail(o);
        if (!TRANSITIONS.getOrDefault(from, Set.of()).contains(target)) {
            throw new BusinessRuleException("Không thể chuyển đơn từ " + from + " sang " + target);
        }
        if (target == OrderStatus.CANCELLED) {
            if (note == null || note.isBlank()) throw new BusinessRuleException("Cần ghi lý do hủy đơn");
            if ("RESERVED".equals(o.getStockState())) {
                moveStock(actor, o, MovementType.RELEASE_RESERVE, ip);
                o.setStockState("RELEASED");
            } else if ("DEDUCTED".equals(o.getStockState())) {
                throw new BusinessRuleException("Đơn đã xuất kho, hãy tạo phiếu hoàn hàng thay vì hủy");
            }
            promotionService.releaseOrder(o.getId(), o.getPromotionCode());
            o.setCancelReason(note.trim());
        }
        if (from == OrderStatus.DRAFT && target == OrderStatus.PENDING_CONFIRMATION && "NONE".equals(o.getStockState())) {
            moveStock(actor, o, MovementType.RESERVE, ip);
            o.setStockState("RESERVED");
        }
        if (target == OrderStatus.COMPLETED) {
            if ("RESERVED".equals(o.getStockState())) {
                moveStock(actor, o, MovementType.FULFILL_OUT, ip);
                o.setStockState("DEDUCTED");
            }
            warrantyService.issueForOrder(o.getId());
            snapshotLineCost(o.getId());
        }
        o.setOrderStatus(target);
        o.setUpdatedAt(Instant.now());
        orderRepository.save(o);
        history(o.getId(), "ORDER", from.name(), target.name(), note, actor);
        if (target == OrderStatus.COMPLETED && customerInsights != null && o.getCustomerId() != null) {
            orderRepository.flush(); // the group rule query reads the new status with plain SQL
            customerInsights.recompute(o.getCustomerId());
        }
        audit.record("STAFF", actor.id(), o.getBranchId(), "ORDER_STATUS_CHANGE", "ORDER", String.valueOf(o.getId()),
            Map.of("orderStatus", from.name()), Map.of("orderStatus", target.name()), ip);
        return detail(o);
    }

    @Transactional
    public OrderDetailDto changePaymentStatus(AuthPrincipal actor, Long orderId, PaymentStatus target, String note, String ip) {
        Order o = loadForStaff(actor, orderId);
        PaymentStatus from = o.getPaymentStatus();
        if (from == target) return detail(o);
        o.setPaymentStatus(target);
        o.setUpdatedAt(Instant.now());
        orderRepository.save(o);
        if (target == PaymentStatus.PAID) recordRemainingPayment(o, actor, note);
        history(o.getId(), "PAYMENT", from.name(), target.name(), note, actor);
        audit.record("STAFF", actor.id(), o.getBranchId(), "ORDER_PAYMENT_STATUS_CHANGE", "ORDER", String.valueOf(o.getId()),
            Map.of("paymentStatus", from.name()), Map.of("paymentStatus", target.name()), ip);
        return detail(o);
    }

    /**
     * Marking an order PAID by hand also books the unpaid remainder as a payment, so the cashbook (sổ quỹ)
     * shows the money. The fund follows the order's payment method: cash goes to the cash fund, the rest to bank.
     */
    private void recordRemainingPayment(Order o, AuthPrincipal actor, String note) {
        long paid = jdbc.sql("SELECT COALESCE(SUM(amount_vnd), 0) FROM order_payments WHERE order_id = ?").param(o.getId()).query(Long.class).single();
        long rest = o.getTotalVnd() - paid;
        if (rest <= 0) return;
        String pm = jdbc.sql("SELECT method FROM payment_attempts WHERE order_id = ? ORDER BY id DESC LIMIT 1")
            .param(o.getId()).query(String.class).optional().orElse("");
        String method = switch (pm) {
            case "CASH" -> "CASH";
            case "COD" -> "COD";
            case "MOMO" -> "EWALLET";
            case "VIETQR", "VNPAY" -> "BANK_TRANSFER";
            default -> "SHOWROOM".equals(o.getChannel()) ? "CASH" : "BANK_TRANSFER";
        };
        jdbc.sql("INSERT INTO order_payments (order_id, amount_vnd, method, note, created_by) VALUES (?,?,?,?,?)")
            .params(o.getId(), rest, method, note == null || note.isBlank() ? "Ghi nhận khi chuyển sang Đã thanh toán" : note.trim(),
                actor == null || actor.actorType() != ActorType.STAFF ? null : actor.id())
            .update();
    }

    public record HistoryEntry(Long id, String field, String fromStatus, String toStatus, String note, String actorType,
        Long actorId, String actorName, Instant createdAt) {}

    @Transactional(readOnly = true)
    public List<HistoryEntry> history(AuthPrincipal actor, Long orderId) {
        loadForStaff(actor, orderId);
        return jdbc.sql("""
            SELECT h.id, h.field, h.from_status, h.to_status, h.note, h.actor_type, h.actor_id, s.full_name, h.created_at
            FROM order_status_history h LEFT JOIN staff_users s ON h.actor_type = 'STAFF' AND s.id = h.actor_id
            WHERE h.order_id = ? ORDER BY h.id""").param(orderId)
            .query((rs, i) -> new HistoryEntry(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getString(6), (Long) rs.getObject(7), rs.getString(8), rs.getTimestamp(9).toInstant())).list();
    }

    // ---------------- helpers ----------------

    private Order loadForStaff(AuthPrincipal actor, Long orderId) {
        Order o = orderRepository.findById(orderId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng id=" + orderId));
        if (!actor.hasBranchAccess(o.getBranchId())) throw new ForbiddenException("Bạn không có quyền với đơn của chi nhánh này");
        return o;
    }

    private void moveStock(AuthPrincipal actor, Order o, MovementType type, String ip) {
        Warehouse wh = warehouseRepository.findByBranchIdAndActiveTrueOrderByIdAsc(o.getBranchId()).stream().findFirst()
            .orElseThrow(() -> new BusinessRuleException("Chi nhánh chưa có kho"));
        for (OrderLine l : lineRepository.findByOrderIdOrderByIdAsc(o.getId())) {
            if (l.getVariantId() == null) continue;
            int delta = type == MovementType.RESERVE ? l.getQuantity() : -l.getQuantity();
            inventoryService.recordMovement(system(actor), new RecordMovementCommand(wh.getId(), l.getVariantId(), type, delta,
                "ORDER", o.getOrderCode(), type.name() + " đơn " + o.getOrderCode(), null, null), ip);
        }
    }

    /** Storefront orders have no staff actor; stock moves then run as the system with full branch scope. */
    private static AuthPrincipal system(AuthPrincipal actor) {
        if (actor != null && actor.actorType() == ActorType.STAFF) return actor;
        return new AuthPrincipal(null, ActorType.STAFF, "system", "Hệ thống", Set.of("SUPER_ADMIN"), Set.of(), Set.of());
    }

    private void history(Long orderId, String field, String from, String to, String note, AuthPrincipal actor) {
        String type = actor == null ? "SYSTEM" : actor.actorType().name();
        jdbc.sql("INSERT INTO order_status_history (order_id, field, from_status, to_status, note, actor_type, actor_id) VALUES (?,?,?,?,?,?,?)")
            .params(orderId, field, from, to, blank(note), type, actor == null ? null : actor.id()).update();
    }

    private static final java.util.regex.Pattern CUSTOM_CODE = java.util.regex.Pattern.compile("[A-Z0-9][A-Z0-9_-]{2,31}");

    /** Staff may type their own code (e.g. the Shopee order number); blank means auto AHB-yyyyMMdd-NNNN. */
    private String resolveOrderCode(String requested) {
        if (requested == null || requested.isBlank()) return nextOrderCode();
        String code = requested.trim().toUpperCase(java.util.Locale.ROOT);
        if (!CUSTOM_CODE.matcher(code).matches()) {
            throw new BusinessRuleException("Mã đơn chỉ gồm chữ không dấu, số, - hoặc _, dài 3-32 ký tự");
        }
        boolean taken = jdbc.sql("SELECT EXISTS (SELECT 1 FROM orders WHERE order_code = ?)").param(code).query(Boolean.class).single();
        if (taken) throw new com.anhhuybed.common.web.ApiExceptions.ConflictException("Mã đơn " + code + " đã tồn tại");
        return code;
    }

    /** Preview of the next automatic code, without consuming the sequence (another order may take it first). */
    public String peekNextOrderCode() {
        long next = jdbc.sql("SELECT CASE WHEN is_called THEN last_value + 1 ELSE last_value END FROM order_code_seq")
            .query(Long.class).single();
        return "AHB-" + LocalDate.now(VN).format(DateTimeFormatter.BASIC_ISO_DATE) + "-" + String.format("%04d", next);
    }

    private String nextOrderCode() {
        long seq = jdbc.sql("SELECT nextval('order_code_seq')").query(Long.class).single();
        return "AHB-" + LocalDate.now(VN).format(DateTimeFormatter.BASIC_ISO_DATE) + "-" + String.format("%04d", seq);
    }

    private Long resolveGroup(CreateOrderRequest req) {
        if (req.customerGroupId() != null) return req.customerGroupId();
        if (req.customerId() == null) return null;
        return jdbc.sql("SELECT group_id FROM customer_group_members WHERE customer_id = ? ORDER BY group_id LIMIT 1")
            .param(req.customerId()).query(Long.class).optional().orElse(null);
    }

    private OrderDetailDto detail(Order o) {
        return OrderQueryService.toDetail(o, lineRepository.findByOrderIdOrderByIdAsc(o.getId()).stream()
            .map(OrderQueryService::toLineDto).toList());
    }

    private void notifyNewOrder(Order o, Quote q) {
        String to = configService.setting("notify.order_email", "");
        if (to.isBlank()) return;
        NumberFormat money = NumberFormat.getInstance(Locale.of("vi", "VN"));
        StringBuilder rows = new StringBuilder();
        for (QuoteLine l : q.lines()) {
            rows.append("<tr><td style='padding:6px;border-bottom:1px solid #eee'>").append(EmailSender.escape(l.name()))
                .append(" ").append(EmailSender.escape(nz(l.sizeLabel()))).append(" ").append(EmailSender.escape(nz(l.colorLabel())))
                .append("</td><td style='padding:6px;border-bottom:1px solid #eee;text-align:center'>").append(l.quantity())
                .append("</td><td style='padding:6px;border-bottom:1px solid #eee;text-align:right'>").append(money.format(l.lineTotalVnd())).append("đ</td></tr>");
        }
        String html = "<div style='font-family:Arial,sans-serif;max-width:560px'>"
            + "<h2 style='color:#1F3A4D'>Đơn hàng mới " + EmailSender.escape(o.getOrderCode()) + "</h2>"
            + "<p>Kênh: <b>" + EmailSender.escape(o.getChannel()) + "</b><br>Khách: <b>" + EmailSender.escape(o.getCustomerName())
            + "</b> – " + EmailSender.escape(o.getCustomerPhone()) + "<br>Địa chỉ: " + EmailSender.escape(o.getShippingAddress()) + "</p>"
            + "<table style='width:100%;border-collapse:collapse'>" + rows + "</table>"
            + "<p style='text-align:right'>Tổng thanh toán: <b>" + money.format(o.getTotalVnd()) + "đ</b></p>"
            + "<p><a href='" + adminUrl + "/orders/" + o.getId() + "' style='background:#C0703F;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none'>Mở đơn trong Admin</a></p></div>";
        String subject = "[Ánh Huy Bed] Đơn mới " + o.getOrderCode() + " – " + money.format(o.getTotalVnd()) + "đ";
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    emailSender.send(to, subject, html);
                }
            });
        } else {
            emailSender.send(to, subject, html);
        }
    }

    static String normalizeChannel(String raw) {
        String c = raw == null || raw.isBlank() ? "WEB" : raw.trim().toUpperCase(Locale.ROOT);
        if (!CHANNELS.contains(c)) throw new BusinessRuleException("Kênh bán không hợp lệ: " + raw);
        return c;
    }

    private static String required(String v, String msg, int max) {
        if (v == null || v.isBlank()) throw new BusinessRuleException(msg);
        String t = v.trim();
        if (t.length() > max) throw new BusinessRuleException(msg + " (tối đa " + max + " ký tự)");
        return t;
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
