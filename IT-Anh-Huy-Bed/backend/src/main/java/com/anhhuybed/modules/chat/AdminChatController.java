package com.anhhuybed.modules.chat;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.chat.ChatService.AdminConversation;
import com.anhhuybed.modules.chat.ChatService.AdminThread;
import com.anhhuybed.modules.chat.ChatService.SendRequest;
import com.anhhuybed.modules.chat.ChatService.UnreadSummary;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Hộp "Tin nhắn" trong Admin: xem quyền CUSTOMER_READ, trả lời / đóng quyền CUSTOMER_WRITE. */
@RestController
@RequestMapping("/api/v1/admin/chat")
public class AdminChatController {

    private final ChatService chat;

    public AdminChatController(ChatService chat) {
        this.chat = chat;
    }

    public record StatusRequest(String status) {}

    @GetMapping("/conversations")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<List<AdminConversation>> list(@RequestParam(required = false) String status,
        @RequestParam(required = false) String q) {
        return ApiResponse.ok(chat.list(status, q));
    }

    @GetMapping("/unread")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<UnreadSummary> unread() {
        return ApiResponse.ok(chat.unreadForStaff());
    }

    @GetMapping("/conversations/{id}")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<AdminThread> thread(@PathVariable Long id) {
        return ApiResponse.ok(chat.thread(id));
    }

    @PostMapping("/conversations/{id}/messages")
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<AdminThread> reply(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody SendRequest body) {
        return ApiResponse.ok(chat.reply(p, id, body));
    }

    @PostMapping("/conversations/{id}/status")
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<AdminConversation> status(@PathVariable Long id, @RequestBody StatusRequest body) {
        return ApiResponse.ok(chat.setStatus(id, body == null ? null : body.status()));
    }
}
