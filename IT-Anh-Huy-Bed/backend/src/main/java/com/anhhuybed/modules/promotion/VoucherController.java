package com.anhhuybed.modules.promotion;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.promotion.VoucherService.Voucher;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Voucher cho cửa hàng online: GET /vouchers công khai; /me/vouchers cho khách đã đăng nhập (lưu theo tài khoản). */
@RestController
@RequestMapping("/api/v1")
public class VoucherController {

    private final VoucherService vouchers;

    public VoucherController(VoucherService vouchers) {
        this.vouchers = vouchers;
    }

    @GetMapping("/vouchers")
    public ApiResponse<List<Voucher>> publicList() {
        return ApiResponse.ok(vouchers.publicVouchers());
    }

    @GetMapping("/me/vouchers")
    public ApiResponse<List<Voucher>> mine(@AuthenticationPrincipal AuthPrincipal p) {
        return ApiResponse.ok(vouchers.forCustomer(customerId(p)));
    }

    public record SaveRequest(Long promotionId) {}

    @PostMapping("/me/vouchers")
    public ApiResponse<List<Voucher>> save(@AuthenticationPrincipal AuthPrincipal p, @RequestBody SaveRequest body) {
        return ApiResponse.ok(vouchers.save(customerId(p), body == null ? null : body.promotionId()));
    }

    @DeleteMapping("/me/vouchers/{promotionId}")
    public ApiResponse<List<Voucher>> remove(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long promotionId) {
        return ApiResponse.ok(vouchers.remove(customerId(p), promotionId));
    }

    private static Long customerId(AuthPrincipal p) {
        if (p == null || p.actorType() != ActorType.CUSTOMER || p.id() == null) {
            throw new BusinessRuleException("Cần đăng nhập tài khoản khách hàng");
        }
        return p.id();
    }
}
