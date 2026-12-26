package com.anhhuybed.modules.fulfillment.infrastructure;

import com.anhhuybed.modules.fulfillment.domain.WebhookInboxEvent;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WebhookInboxEventRepository extends JpaRepository<WebhookInboxEvent, Long> {
    boolean existsByProviderAndEventId(String provider, String eventId);
    Optional<WebhookInboxEvent> findByProviderAndEventId(String provider, String eventId);
}
