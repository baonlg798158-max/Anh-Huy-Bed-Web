package com.anhhuybed.modules.chat;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.chat.ChatService.PublicConversation;
import com.anhhuybed.modules.chat.ChatService.SendRequest;
import com.anhhuybed.modules.chat.ChatService.StartRequest;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Chat cho khách trên web bán hàng. Khách vãng lai dùng mã bí mật (token) lưu trong trình duyệt. */
@RestController
public class ChatController {

    private final ChatService chat;

    public ChatController(ChatService chat) {
        this.chat = chat;
    }

    @PostMapping("/api/v1/chat/conversations")
    public ApiResponse<PublicConversation> start(@AuthenticationPrincipal AuthPrincipal principal, @RequestBody StartRequest body) {
        return ApiResponse.ok(chat.start(principal, body));
    }

    @GetMapping("/api/v1/chat/conversations/{token}")
    public ApiResponse<PublicConversation> view(@PathVariable String token, @RequestParam(required = false) Long after) {
        return ApiResponse.ok(chat.view(token, after));
    }

    @GetMapping("/api/v1/chat/conversations/{token}/unread")
    public ApiResponse<Map<String, Integer>> unread(@PathVariable String token) {
        return ApiResponse.ok(Map.of("unread", chat.unreadForCustomer(token)));
    }

    @PostMapping("/api/v1/chat/conversations/{token}/messages")
    public ApiResponse<PublicConversation> send(@PathVariable String token, @RequestBody SendRequest body) {
        return ApiResponse.ok(chat.customerSend(token, body));
    }

    /** Khách đã đăng nhập: lấy cuộc trò chuyện gần nhất (null nếu chưa có). */
    @GetMapping("/api/v1/me/chat")
    public ApiResponse<PublicConversation> mine(@AuthenticationPrincipal AuthPrincipal principal) {
        return ApiResponse.ok(chat.latestForCustomer(principal).orElse(null));
    }
}
