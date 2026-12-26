package com.anhhuybed.modules.auth.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "audit_logs")
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "actor_type", nullable = false, columnDefinition = "text")
    private String actorType;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "branch_id")
    private Long branchId;

    @Column(nullable = false, columnDefinition = "text")
    private String action;

    @Column(name = "entity_type", nullable = false, columnDefinition = "text")
    private String entityType;

    @Column(name = "entity_id", columnDefinition = "text")
    private String entityId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "before_json", columnDefinition = "jsonb")
    private java.util.Map<String, Object> beforeJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "after_json", columnDefinition = "jsonb")
    private java.util.Map<String, Object> afterJson;

    @Column(name = "ip_address", columnDefinition = "text")
    private String ipAddress;

    @Column(name = "request_id", columnDefinition = "text")
    private String requestId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getActorType() { return actorType; }
    public void setActorType(String actorType) { this.actorType = actorType; }
    public Long getActorId() { return actorId; }
    public void setActorId(Long actorId) { this.actorId = actorId; }
    public Long getBranchId() { return branchId; }
    public void setBranchId(Long branchId) { this.branchId = branchId; }
    public String getAction() { return action; }
    public void setAction(String action) { this.action = action; }
    public String getEntityType() { return entityType; }
    public void setEntityType(String entityType) { this.entityType = entityType; }
    public String getEntityId() { return entityId; }
    public void setEntityId(String entityId) { this.entityId = entityId; }
    public java.util.Map<String, Object> getBeforeJson() { return beforeJson; }
    public void setBeforeJson(Object beforeJson) { this.beforeJson = asMap(beforeJson); }
    public java.util.Map<String, Object> getAfterJson() { return afterJson; }
    public void setAfterJson(Object afterJson) { this.afterJson = asMap(afterJson); }

    /** Hibernate's JSON mapping needs a concrete Map type; anything else is wrapped. */
    @SuppressWarnings("unchecked")
    private static java.util.Map<String, Object> asMap(Object o) {
        if (o == null) return null;
        if (o instanceof java.util.Map<?, ?> m) return new java.util.LinkedHashMap<>((java.util.Map<String, Object>) m);
        return java.util.Map.of("value", o);
    }
    public String getIpAddress() { return ipAddress; }
    public void setIpAddress(String ipAddress) { this.ipAddress = ipAddress; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public Instant getCreatedAt() { return createdAt; }
}
