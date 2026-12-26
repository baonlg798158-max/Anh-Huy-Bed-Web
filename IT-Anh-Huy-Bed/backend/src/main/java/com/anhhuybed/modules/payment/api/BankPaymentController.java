package com.anhhuybed.modules.payment.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.payment.application.BankPaymentService;
import com.anhhuybed.modules.payment.application.BankPaymentService.Config;
import com.anhhuybed.modules.payment.application.BankPaymentService.ConfigRequest;
import com.anhhuybed.modules.payment.application.BankPaymentService.PaymentInfo;
import com.anhhuybed.modules.payment.application.BankPaymentService.ProcessResult;
import com.anhhuybed.modules.payment.application.BankPaymentService.PublicOptions;
import com.anhhuybed.modules.payment.application.BankPaymentService.SimulateRequest;
import com.anhhuybed.modules.payment.application.BankPaymentService.Summary;
import com.anhhuybed.modules.payment.application.BankPaymentService.Txn;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class BankPaymentController {

    private static final Logger log = LoggerFactory.getLogger(BankPaymentController.class);
    private final BankPaymentService service;

    public BankPaymentController(BankPaymentService service) {
        this.service = service;
    }

    public record MatchRequest(String orderCode) {}
    public record IgnoreRequest(String note) {}

    // ---- SePay webhook: phải trả đúng {"success": true} với HTTP 200 ----
    @PostMapping("/api/v1/webhooks/sepay")
    public ResponseEntity<Map<String, Object>> sepay(@RequestBody String raw,
        @RequestHeader(value = "Authorization", required = false) String authorization,
        @RequestHeader(value = "X-SePay-Signature", required = false) String signature,
        @RequestHeader(value = "X-SePay-Timestamp", required = false) String timestamp) {
        if (!service.verifySepay(authorization, signature, timestamp, raw)) {
            log.warn("SePay webhook rejected: bad or missing credentials");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("success", false));
        }
        ProcessResult r = service.process(service.parseSepay(raw));
        log.info("SePay txn {} -> {} {}", r.transactionId(), r.status(), r.orderCode());
        return ResponseEntity.ok(Map.of("success", true));
    }

    // ---- storefront ----
    @GetMapping("/api/v1/payment/options")
    public ApiResponse<PublicOptions> options() {
        return ApiResponse.ok(service.publicOptions());
    }

    @GetMapping("/api/v1/orders/payment")
    public ApiResponse<PaymentInfo> paymentInfo(@RequestParam String orderCode, @RequestParam String phone) {
        return ApiResponse.ok(service.paymentInfo(orderCode, phone));
    }

    // ---- admin ----
    @GetMapping("/api/v1/admin/bank-transactions")
    @PreAuthorize("hasAuthority('FINANCE_READ')")
    public ApiResponse<PageResponse<Txn>> list(@RequestParam(required = false) String status, @RequestParam(required = false) String q,
        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "30") int size) {
        return ApiResponse.ok(service.list(status, q, page, size));
    }

    @GetMapping("/api/v1/admin/bank-transactions/summary")
    @PreAuthorize("hasAuthority('FINANCE_READ')")
    public ApiResponse<Summary> summary() {
        return ApiResponse.ok(service.summary());
    }

    @PostMapping("/api/v1/admin/bank-transactions/{id}/match")
    @PreAuthorize("hasAuthority('FINANCE_WRITE')")
    public ApiResponse<ProcessResult> match(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody MatchRequest r,
        HttpServletRequest http) {
        return ApiResponse.ok(service.match(p, id, r.orderCode(), http.getRemoteAddr()));
    }

    @PostMapping("/api/v1/admin/bank-transactions/{id}/ignore")
    @PreAuthorize("hasAuthority('FINANCE_WRITE')")
    public ApiResponse<Void> ignore(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody(required = false) IgnoreRequest r,
        HttpServletRequest http) {
        service.ignore(p, id, r == null ? null : r.note(), http.getRemoteAddr());
        return ApiResponse.ok(null);
    }

    @PostMapping("/api/v1/admin/bank-transactions/simulate")
    @PreAuthorize("hasAuthority('FINANCE_WRITE')")
    public ApiResponse<ProcessResult> simulate(@AuthenticationPrincipal AuthPrincipal p, @RequestBody SimulateRequest r, HttpServletRequest http) {
        return ApiResponse.ok(service.simulate(p, r, http.getRemoteAddr()));
    }

    public record MomoConfirmRequest(Long amountVnd, String reference) {}

    @GetMapping("/api/v1/admin/momo-pending")
    @PreAuthorize("hasAuthority('FINANCE_READ')")
    public ApiResponse<java.util.List<BankPaymentService.MomoPending>> momoPending() {
        return ApiResponse.ok(service.momoPending());
    }

    @PostMapping("/api/v1/admin/orders/{id}/momo-received")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<com.anhhuybed.modules.order.application.OrderOpsService.Extras> momoReceived(@AuthenticationPrincipal AuthPrincipal p,
        @PathVariable Long id, @RequestBody(required = false) MomoConfirmRequest r, HttpServletRequest http) {
        return ApiResponse.ok(service.confirmMomo(p, id, r == null ? null : r.amountVnd(), r == null ? null : r.reference(), http.getRemoteAddr()));
    }

    @GetMapping("/api/v1/admin/payment-config")
    @PreAuthorize("hasAuthority('FINANCE_READ')")
    public ApiResponse<Config> config() {
        return ApiResponse.ok(service.config());
    }

    @PutMapping("/api/v1/admin/payment-config")
    @PreAuthorize("hasAuthority('FINANCE_WRITE')")
    public ApiResponse<Config> saveConfig(@AuthenticationPrincipal AuthPrincipal p, @RequestBody ConfigRequest r, HttpServletRequest http) {
        return ApiResponse.ok(service.saveConfig(p, r, http.getRemoteAddr()));
    }
}
