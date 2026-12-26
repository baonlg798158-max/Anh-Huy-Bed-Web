package com.anhhuybed.modules.inventory.application;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.modules.inventory.domain.MovementType;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Lot / expiry tracking alongside the balance ledger. Only movements that carry a lot code touch lots. */
@Service
public class InventoryLotService {

    private final JdbcClient jdbc;

    public InventoryLotService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record Lot(Long id, Long warehouseId, Long variantId, String sku, String productName, String lotCode,
        LocalDate manufacturedOn, LocalDate expiresOn, int quantity) {}

    void apply(Long warehouseId, Long variantId, MovementType type, int delta, String lotCode, LocalDate expiresOn) {
        if (lotCode == null || lotCode.isBlank() || type == MovementType.RESERVE || type == MovementType.RELEASE_RESERVE) return;
        String code = lotCode.trim();
        boolean inbound = switch (type) {
            case PURCHASE_IN, TRANSFER_IN, RETURN_RESTOCK -> true;
            case STOCKTAKE_ADJUST -> delta > 0;
            default -> false;
        };
        int qty = Math.abs(delta);
        if (inbound) {
            jdbc.sql("""
                INSERT INTO inventory_lots (warehouse_id, variant_id, lot_code, expires_on, quantity) VALUES (?,?,?,?,?)
                ON CONFLICT (warehouse_id, variant_id, lot_code) DO UPDATE
                  SET quantity = inventory_lots.quantity + EXCLUDED.quantity,
                      expires_on = COALESCE(EXCLUDED.expires_on, inventory_lots.expires_on), updated_at = now()
                """).params(warehouseId, variantId, code, expiresOn == null ? null : Date.valueOf(expiresOn), qty).update();
        } else {
            int n = jdbc.sql("UPDATE inventory_lots SET quantity = quantity - ?, updated_at = now() WHERE warehouse_id=? AND variant_id=? AND lot_code=? AND quantity >= ?")
                .params(qty, warehouseId, variantId, code, qty).update();
            if (n == 0) throw new BusinessRuleException("Lô " + code + " không đủ số lượng để xuất");
        }
    }

    public List<Lot> list(Long variantId, boolean expiringOnly) {
        return jdbc.sql("""
            SELECT l.id, l.warehouse_id, l.variant_id, v.sku, p.name, l.lot_code, l.manufactured_on, l.expires_on, l.quantity
            FROM inventory_lots l JOIN product_variants v ON v.id = l.variant_id JOIN products p ON p.id = v.product_id
            WHERE l.quantity > 0 AND (CAST(:v AS BIGINT) IS NULL OR l.variant_id = :v)
              AND (:exp = FALSE OR (l.expires_on IS NOT NULL AND l.expires_on <= CURRENT_DATE + 60))
            ORDER BY l.expires_on NULLS LAST, l.id LIMIT 500""")
            .param("v", variantId).param("exp", expiringOnly)
            .query((rs, i) -> new Lot(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getString(4), rs.getString(5), rs.getString(6),
                rs.getDate(7) == null ? null : rs.getDate(7).toLocalDate(), rs.getDate(8) == null ? null : rs.getDate(8).toLocalDate(), rs.getInt(9)))
            .list();
    }
}
