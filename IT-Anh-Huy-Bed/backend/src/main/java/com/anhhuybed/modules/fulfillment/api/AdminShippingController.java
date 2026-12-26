package com.anhhuybed.modules.fulfillment.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.fulfillment.application.ShippingService;
import com.anhhuybed.modules.fulfillment.application.ShippingService.*;
import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Packing queue, handover to carriers, shipment tracking and COD reconciliation. */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminShippingController {

    private static final String READ = "hasAnyAuthority('FULFILLMENT_WRITE', 'ORDER_READ')";
    private static final String WRITE = "hasAnyAuthority('FULFILLMENT_WRITE', 'ORDER_WRITE')";

    private final ShippingService shipping;

    public AdminShippingController(ShippingService shipping) {
        this.shipping = shipping;
    }

    public record IdsRequest(List<Long> ids) {}
    public record NoteRequest(String note) {}

    @GetMapping("/packing/queue")
    @PreAuthorize(READ)
    public ApiResponse<List<QueueRow>> queue(@AuthenticationPrincipal AuthPrincipal p, @RequestParam(defaultValue = "TO_PICK") String step,
        @RequestParam(required = false) String q, @RequestParam(required = false) String carrier) {
        return ApiResponse.ok(shipping.queue(p, step, q, carrier));
    }

    @GetMapping("/packing/counts")
    @PreAuthorize(READ)
    public ApiResponse<Counts> counts(@AuthenticationPrincipal AuthPrincipal p) {
        return ApiResponse.ok(shipping.counts(p));
    }

    @PostMapping("/packing/start")
    @PreAuthorize(WRITE)
    public ApiResponse<StartResult> start(@AuthenticationPrincipal AuthPrincipal p, @RequestBody IdsRequest b, HttpServletRequest req) {
        return ApiResponse.ok(shipping.start(p, b.ids(), req.getRemoteAddr()));
    }

    @GetMapping("/packing/{id}")
    @PreAuthorize(READ)
    public ApiResponse<PackView> packView(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(shipping.packView(p, id));
    }

    @PostMapping("/packing/{id}/pack")
    @PreAuthorize(WRITE)
    public ApiResponse<PackView> pack(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody PackRequest b, HttpServletRequest req) {
        return ApiResponse.ok(shipping.pack(p, id, b, req.getRemoteAddr()));
    }

    @PostMapping("/packing/{id}/cancel")
    @PreAuthorize(WRITE)
    public ApiResponse<String> cancel(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody(required = false) NoteRequest b, HttpServletRequest req) {
        shipping.cancelPacking(p, id, b == null ? null : b.note(), req.getRemoteAddr());
        return ApiResponse.ok("Đã hủy phiếu đóng gói");
    }

    @PostMapping("/packing/printed")
    @PreAuthorize(READ)
    public ApiResponse<Map<String, Integer>> printed(@AuthenticationPrincipal AuthPrincipal p, @RequestBody IdsRequest b) {
        return ApiResponse.ok(Map.of("updated", shipping.markPrinted(p, b.ids())));
    }

    @GetMapping("/handovers")
    @PreAuthorize(READ)
    public ApiResponse<List<Handover>> handovers() {
        return ApiResponse.ok(shipping.handovers());
    }

    @PostMapping("/handovers")
    @PreAuthorize(WRITE)
    public ApiResponse<HandoverView> handover(@AuthenticationPrincipal AuthPrincipal p, @RequestBody HandoverRequest b, HttpServletRequest req) {
        return ApiResponse.ok(shipping.handover(p, b, req.getRemoteAddr()));
    }

    @GetMapping("/handovers/{id}")
    @PreAuthorize(READ)
    public ApiResponse<HandoverView> handoverView(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(shipping.handoverView(p, id));
    }

    @GetMapping("/shipping/shipments")
    @PreAuthorize(READ)
    public ApiResponse<PageResponse<ShipmentRow>> shipments(@AuthenticationPrincipal AuthPrincipal p,
        @RequestParam(required = false) String status, @RequestParam(required = false) String carrier,
        @RequestParam(required = false) String q, @RequestParam(required = false) String cod,
        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(shipping.shipments(p, status, carrier, q, cod, page, size));
    }

    @GetMapping("/shipping/shipments/{id}")
    @PreAuthorize(READ)
    public ApiResponse<ShipmentView> shipment(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(shipping.shipment(p, id));
    }

    @PostMapping("/shipping/shipments/{id}/status")
    @PreAuthorize(WRITE)
    public ApiResponse<ShipmentView> updateShipment(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody StatusRequest b, HttpServletRequest req) {
        return ApiResponse.ok(shipping.updateShipment(p, id, b, req.getRemoteAddr()));
    }

    @PostMapping("/shipping/cod/settle")
    @PreAuthorize("hasAnyAuthority('FINANCE_WRITE', 'ORDER_WRITE')")
    public ApiResponse<SettleResult> settle(@AuthenticationPrincipal AuthPrincipal p, @RequestBody SettleRequest b, HttpServletRequest req) {
        return ApiResponse.ok(shipping.settleCod(p, b, req.getRemoteAddr()));
    }

    @GetMapping("/shipping/overview")
    @PreAuthorize(READ)
    public ApiResponse<Overview> overview(@AuthenticationPrincipal AuthPrincipal p,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.ok(shipping.overview(p, from, to));
    }

    @GetMapping("/orders/{id}/shipping")
    @PreAuthorize(READ)
    public ApiResponse<OrderShipping> orderShipping(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(shipping.orderShipping(p, id));
    }

    @GetMapping("/parcels")
    @PreAuthorize(READ)
    public ApiResponse<ParcelPage> parcels(@AuthenticationPrincipal AuthPrincipal p, @RequestParam(required = false) String q,
        @RequestParam(required = false) String pack, @RequestParam(required = false) String ship, @RequestParam(required = false) String printed,
        @RequestParam(required = false) String handover, @RequestParam(required = false) String cancelled,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(shipping.parcels(p, q, pack, ship, printed, handover, cancelled, from, to, page, size));
    }

    @GetMapping("/parcels/lookup")
    @PreAuthorize(READ)
    public ApiResponse<ScanResult> lookup(@AuthenticationPrincipal AuthPrincipal p, @RequestParam String code) {
        return ApiResponse.ok(shipping.lookup(p, code));
    }

    @PostMapping("/parcels/receive-return")
    @PreAuthorize(WRITE)
    public ApiResponse<ReturnScanResult> receiveReturn(@AuthenticationPrincipal AuthPrincipal p, @RequestBody ReturnScanRequest body, HttpServletRequest req) {
        return ApiResponse.ok(shipping.receiveReturn(p, body, req.getRemoteAddr()));
    }

    @GetMapping("/parcels/returns-overview")
    @PreAuthorize(READ)
    public ApiResponse<ReturnOverview> returnOverview(@AuthenticationPrincipal AuthPrincipal p,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(required = false) String carrier) {
        return ApiResponse.ok(shipping.returnOverview(p, from, to, carrier));
    }
}
