package com.anhhuybed.modules.notification.application;

import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

/** Sends HTML mail through SMTP (Gmail app password). Without SMTP credentials it only logs, so local runs never fail. */
@Component
public class EmailSender {

    private static final Logger log = LoggerFactory.getLogger(EmailSender.class);

    private final JavaMailSender mailSender;
    private final String username;

    public EmailSender(JavaMailSender mailSender, @Value("${spring.mail.username:}") String username) {
        this.mailSender = mailSender;
        this.username = username;
    }

    public boolean isConfigured() {
        return username != null && !username.isBlank();
    }

    @Async
    public void send(String to, String subject, String html) {
        if (to == null || to.isBlank()) return;
        if (!isConfigured()) {
            log.info("Email (SMTP chưa cấu hình, chỉ ghi log) subject='{}'", subject);
            return;
        }
        try {
            MimeMessage msg = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(msg, "UTF-8");
            helper.setFrom(username, "Ánh Huy Bed");
            helper.setTo(to.trim());
            helper.setSubject(subject);
            helper.setText(html, true);
            mailSender.send(msg);
        } catch (Exception e) {
            // shortcut: no retry queue yet, add an outbox table if lost mails become a problem
            log.warn("Gửi email thất bại subject='{}': {}", subject, e.getMessage());
        }
    }

    public static String escape(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }
}
