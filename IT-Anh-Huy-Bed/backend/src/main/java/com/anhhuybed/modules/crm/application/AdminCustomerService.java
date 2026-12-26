package com.anhhuybed.modules.crm.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.crm.application.CustomerDtos.AdminCustomerDetailDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.AdminUpdateCustomerRequest;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerAddressDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerGroupDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerGroupUpsertRequest;
import com.anhhuybed.modules.crm.domain.Customer;
import com.anhhuybed.modules.crm.domain.CustomerGroup;
import com.anhhuybed.modules.crm.infrastructure.CustomerAddressRepository;
import com.anhhuybed.modules.crm.infrastructure.CustomerGroupRepository;
import com.anhhuybed.modules.crm.infrastructure.CustomerRepository;
import jakarta.persistence.criteria.Join;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminCustomerService {

    private static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "LOCKED", "DISABLED");
    private static final Set<String> VALID_GROUP_TYPES = Set.of("MANUAL", "AUTO");

    private final CustomerRepository customerRepository;
    private final CustomerGroupRepository groupRepository;
    private final CustomerAddressRepository addressRepository;
    private final AuditLogService auditLogService;
    private final org.springframework.jdbc.core.simple.JdbcClient jdbc;

    /** Order stats shown in the customer list (Sapo: số đơn, tổng chi tiêu, đơn gần nhất). */
    record Stats(long orderCount, long totalSpentVnd, Instant lastOrderAt, String lastAddress, long debtVnd, String tags) {
        static final Stats EMPTY = new Stats(0, 0, null, null, 0, null);
    }

    public AdminCustomerService(
        CustomerRepository customerRepository,
        CustomerGroupRepository groupRepository,
        CustomerAddressRepository addressRepository,
        AuditLogService auditLogService,
        org.springframework.jdbc.core.simple.JdbcClient jdbc
    ) {
        this.jdbc = jdbc;
        this.customerRepository = customerRepository;
        this.groupRepository = groupRepository;
        this.addressRepository = addressRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminCustomerDetailDto> listCustomers(String q, Long groupId, Pageable pageable) {
        Specification<Customer> spec = Specification.where(null);
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("fullName")), like),
                cb.like(cb.lower(root.get("phone")), like),
                cb.like(cb.lower(cb.coalesce(root.get("email"), "")), like)
            ));
        }
        if (groupId != null) {
            spec = spec.and((root, query, cb) -> {
                query.distinct(true);
                Join<Customer, CustomerGroup> join = root.join("groups");
                return cb.equal(join.get("id"), groupId);
            });
        }
        Page<Customer> page = customerRepository.findAll(spec, pageable);
        Map<Long, Stats> stats = stats(page.getContent().stream().map(Customer::getId).toList());
        return PageResponse.from(page.map(c -> toAdminDetail(c, List.of(), stats.getOrDefault(c.getId(), Stats.EMPTY))));
    }

    @Transactional(readOnly = true)
    public AdminCustomerDetailDto getCustomerDetail(Long customerId) {
        Customer customer = customerRepository.findById(customerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng id=" + customerId));
        List<CustomerAddressDto> addresses = addressRepository
            .findByCustomerIdOrderByDefaultAddressDescIdDesc(customerId).stream()
            .map(CustomerSelfService::toAddressDto)
            .toList();
        return toAdminDetail(customer, addresses, stats(List.of(customerId)).getOrDefault(customerId, Stats.EMPTY));
    }

    @Transactional
    public AdminCustomerDetailDto updateCustomer(
        AuthPrincipal principal,
        Long customerId,
        AdminUpdateCustomerRequest req,
        String ipAddress
    ) {
        Customer customer = customerRepository.findById(customerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng id=" + customerId));

        Map<String, Object> before = Map.of(
            "status", customer.getStatus(),
            "note", customer.getNote() != null ? customer.getNote() : "",
            "groupIds", customer.getGroups().stream().map(CustomerGroup::getId).toList()
        );

        if (req.note() != null) {
            customer.setNote(req.note().isBlank() ? null : req.note().trim());
        }
        if (req.status() != null && !req.status().isBlank()) {
            String status = req.status().trim().toUpperCase(Locale.ROOT);
            if (!VALID_STATUSES.contains(status)) {
                throw new BusinessRuleException("Trạng thái khách hàng không hợp lệ: " + status);
            }
            customer.setStatus(status);
            if ("ACTIVE".equals(status)) {
                customer.setFailedLoginCount(0);
                customer.setLockedUntil(null);
            }
        }
        if (req.groupIds() != null) {
            List<CustomerGroup> found = groupRepository.findAllById(req.groupIds());
            if (found.size() != req.groupIds().size()) {
                throw new ResourceNotFoundException("Một hoặc nhiều nhóm khách hàng không tồn tại");
            }
            customer.setGroups(new HashSet<>(found));
        }

        customer.setUpdatedAt(Instant.now());
        Customer saved = customerRepository.save(customer);

        Map<String, Object> after = Map.of(
            "status", saved.getStatus(),
            "note", saved.getNote() != null ? saved.getNote() : "",
            "groupIds", saved.getGroups().stream().map(CustomerGroup::getId).toList()
        );
        auditLogService.record(
            "STAFF", principal.id(), null, "CUSTOMER_UPDATE", "CUSTOMER",
            String.valueOf(customerId), before, after, ipAddress
        );

        List<CustomerAddressDto> addresses = addressRepository
            .findByCustomerIdOrderByDefaultAddressDescIdDesc(customerId).stream()
            .map(CustomerSelfService::toAddressDto)
            .toList();
        return toAdminDetail(saved, addresses, stats(List.of(saved.getId())).getOrDefault(saved.getId(), Stats.EMPTY));
    }

    @Transactional(readOnly = true)
    public List<CustomerGroupDto> listGroups() {
        return groupRepository.findAllByOrderByIdAsc().stream()
            .map(AdminCustomerService::toGroupDto)
            .toList();
    }

    @Transactional
    public CustomerGroupDto createGroup(AuthPrincipal principal, CustomerGroupUpsertRequest req, String ipAddress) {
        String code = req.code().trim().toUpperCase(Locale.ROOT);
        if (groupRepository.existsByCode(code)) {
            throw new ConflictException("Mã nhóm khách hàng đã tồn tại: " + code);
        }
        String groupType = (req.groupType() == null || req.groupType().isBlank())
            ? "MANUAL"
            : req.groupType().trim().toUpperCase(Locale.ROOT);
        if (!VALID_GROUP_TYPES.contains(groupType)) {
            throw new BusinessRuleException("Loại nhóm phải là MANUAL hoặc AUTO");
        }

        CustomerGroup group = new CustomerGroup();
        group.setCode(code);
        group.setName(req.name().trim());
        group.setDescription(req.description() != null && !req.description().isBlank() ? req.description().trim() : null);
        group.setGroupType(groupType);
        CustomerGroup saved = groupRepository.save(group);

        auditLogService.record(
            "STAFF", principal.id(), null, "CUSTOMER_GROUP_CREATE", "CUSTOMER_GROUP",
            String.valueOf(saved.getId()), null, Map.of("code", saved.getCode(), "name", saved.getName()), ipAddress
        );
        return toGroupDto(saved);
    }

    @Transactional
    public void deleteGroup(AuthPrincipal principal, Long groupId, String ipAddress) {
        CustomerGroup group = groupRepository.findById(groupId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhóm khách hàng id=" + groupId));
        groupRepository.delete(group);
        auditLogService.record(
            "STAFF", principal.id(), null, "CUSTOMER_GROUP_DELETE", "CUSTOMER_GROUP",
            String.valueOf(groupId), Map.of("code", group.getCode()), null, ipAddress
        );
    }

    private Map<Long, Stats> stats(List<Long> ids) {
        if (ids.isEmpty()) return Map.of();
        Map<Long, Stats> out = new java.util.HashMap<>();
        jdbc.sql("""
            SELECT o.customer_id, COUNT(*) FILTER (WHERE o.order_status NOT IN ('CANCELLED','DRAFT')),
                   COALESCE(SUM(o.total_vnd) FILTER (WHERE o.order_status = 'COMPLETED'), 0), MAX(o.created_at),
                   (SELECT o2.shipping_address FROM orders o2 WHERE o2.customer_id = o.customer_id ORDER BY o2.created_at DESC LIMIT 1),
                   COALESCE(SUM(o.total_vnd - COALESCE((SELECT SUM(p.amount_vnd) FROM order_payments p WHERE p.order_id = o.id), 0))
                     FILTER (WHERE o.order_status = 'COMPLETED' AND o.payment_status NOT IN ('PAID','REFUNDED','PARTIALLY_REFUNDED') AND NOT EXISTS (SELECT 1 FROM shipments cs WHERE cs.order_id = o.id AND cs.status = 'DELIVERED' AND cs.cod_amount_vnd > 0 AND cs.cod_settled_at IS NULL)), 0)
            FROM orders o WHERE o.customer_id IN (:ids) GROUP BY o.customer_id""")
            .param("ids", ids)
            .query((rs, i) -> out.put(rs.getLong(1), new Stats(rs.getLong(2), rs.getLong(3),
                rs.getTimestamp(4) == null ? null : rs.getTimestamp(4).toInstant(), rs.getString(5), Math.max(0, rs.getLong(6)), null)))
            .list();
        jdbc.sql("SELECT id, tags FROM customers WHERE id IN (:ids) AND tags IS NOT NULL").param("ids", ids)
            .query((rs, i) -> {
                String tags = rs.getString(2);
                return out.compute(rs.getLong(1), (k, v) -> {
                    Stats b = v == null ? Stats.EMPTY : v;
                    return new Stats(b.orderCount(), b.totalSpentVnd(), b.lastOrderAt(), b.lastAddress(), b.debtVnd(), tags);
                });
            }).list();
        return out;
    }

    private static AdminCustomerDetailDto toAdminDetail(Customer c, List<CustomerAddressDto> addresses, Stats st) {
        List<CustomerGroupDto> groups = c.getGroups().stream()
            .map(AdminCustomerService::toGroupDto)
            .toList();
        return new AdminCustomerDetailDto(
            c.getId(), c.getEmail(), c.getPhone(), c.getFullName(), c.getStatus(),
            c.isMarketingConsent(), c.getNote(), c.getLastLoginAt(), c.getCreatedAt(), c.getUpdatedAt(),
            groups, addresses, c.getPasswordHash() != null, st.orderCount(), st.totalSpentVnd(), st.lastOrderAt(), st.lastAddress(),
            st.debtVnd(), st.tags()
        );
    }

    private static CustomerGroupDto toGroupDto(CustomerGroup g) {
        return new CustomerGroupDto(g.getId(), g.getCode(), g.getName(), g.getDescription(), g.getGroupType(), g.getCreatedAt());
    }
}
