package com.anhhuybed.modules.finance.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.finance.application.CashbookService;
import com.anhhuybed.modules.finance.application.CashbookService.Entry;
import com.anhhuybed.modules.finance.application.CashbookService.EntryRequest;
import com.anhhuybed.modules.finance.application.CashbookService.Ledger;
import com.anhhuybed.modules.finance.application.DashboardService;
import com.anhhuybed.modules.finance.application.DashboardService.Dashboard;
import com.anhhuybed.modules.finance.application.ReportService;
import com.anhhuybed.modules.finance.application.ReportService.Report;
import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminFinanceController {

    private final CashbookService cashbook;
    private final ReportService reports;
    private final DashboardService dashboard;

    public AdminFinanceController(CashbookService cashbook, ReportService reports, DashboardService dashboard) {
        this.cashbook = cashbook;
        this.reports = reports;
        this.dashboard = dashboard;
    }

    @GetMapping("/dashboard")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<Dashboard> dashboard(@AuthenticationPrincipal AuthPrincipal p,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.ok(dashboard.dashboard(p, from, to));
    }

    @GetMapping("/cashbook")
    @PreAuthorize("hasAuthority('FINANCE_READ')")
    public ApiResponse<Ledger> ledger(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(required = false) String fund) {
        return ApiResponse.ok(cashbook.ledger(from, to, fund));
    }

    @GetMapping("/cashbook/categories")
    @PreAuthorize("hasAuthority('FINANCE_READ')")
    public ApiResponse<Map<String, List<String>>> categories() {
        return ApiResponse.ok(Map.of("IN", CashbookService.IN_CATEGORIES, "OUT", CashbookService.OUT_CATEGORIES));
    }

    @PostMapping("/cashbook")
    @PreAuthorize("hasAuthority('FINANCE_WRITE')")
    public ApiResponse<Entry> create(@AuthenticationPrincipal AuthPrincipal p, @RequestBody EntryRequest b, HttpServletRequest req) {
        return ApiResponse.ok(cashbook.create(p, b, req.getRemoteAddr()));
    }

    @PostMapping("/cashbook/{id}/cancel")
    @PreAuthorize("hasAuthority('FINANCE_WRITE')")
    public ApiResponse<String> cancel(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        cashbook.cancel(p, id, req.getRemoteAddr());
        return ApiResponse.ok("Đã hủy phiếu");
    }

    @GetMapping("/reports/summary")
    @PreAuthorize("hasAuthority('FINANCE_READ')")
    public ApiResponse<Report> report(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.ok(reports.report(from, to));
    }
}
