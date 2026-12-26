package com.anhhuybed.common.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

/** Quyền của người đang gọi API, dùng để che dữ liệu nhạy cảm (giá vốn) với nhân viên bán hàng. */
public final class CurrentStaff {

    private CurrentStaff() {}

    public static boolean has(String authority) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return false;
        for (GrantedAuthority a : auth.getAuthorities()) {
            if (authority.equals(a.getAuthority())) return true;
        }
        return false;
    }

    /** Giá vốn chỉ dành cho người xem tài chính, sửa sản phẩm hoặc nhập kho. */
    public static boolean canSeeCost() {
        return has("FINANCE_READ") || has("CATALOG_WRITE") || has("INVENTORY_WRITE");
    }
}
