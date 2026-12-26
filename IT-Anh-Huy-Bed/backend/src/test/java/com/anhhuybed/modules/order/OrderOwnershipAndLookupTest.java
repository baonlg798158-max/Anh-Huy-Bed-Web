package com.anhhuybed.modules.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import com.anhhuybed.modules.order.application.OrderDtos.PublicOrderLookupDto;
import com.anhhuybed.modules.order.application.OrderQueryService;
import com.anhhuybed.modules.order.domain.Order;
import com.anhhuybed.modules.order.infrastructure.OrderLineRepository;
import com.anhhuybed.modules.order.infrastructure.OrderRepository;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class OrderOwnershipAndLookupTest {

    @Mock private OrderRepository orderRepository;
    @Mock private OrderLineRepository orderLineRepository;

    private OrderQueryService orderQueryService;
    private Order sampleOrder;

    @BeforeEach
    void setUp() {
        orderQueryService = new OrderQueryService(orderRepository, orderLineRepository);

        sampleOrder = new Order();
        ReflectionTestUtils.setField(sampleOrder, "id", 50L);
        sampleOrder.setOrderCode("AHB-2026-0001");
        sampleOrder.setBranchId(1L);
        sampleOrder.setCustomerId(100L);
        sampleOrder.setCustomerName("Nguyễn Văn A");
        sampleOrder.setCustomerPhone("0901234567");
        sampleOrder.setCustomerEmail("nguyenvana@example.com");
        sampleOrder.setShippingAddress("123 Nguyễn Trãi, Quận 5, TP.HCM");
        sampleOrder.setSubtotalVnd(10_000_000L);
        sampleOrder.setTotalVnd(10_000_000L);
    }

    @Test
    void customerCanReadOwnOrderDetail() {
        AuthPrincipal owner = new AuthPrincipal(100L, ActorType.CUSTOMER, "nguyenvana@example.com", "Nguyễn Văn A", Set.of("CUSTOMER"), Set.of(), Set.of());
        when(orderRepository.findByOrderCodeAndCustomerId("AHB-2026-0001", 100L)).thenReturn(Optional.of(sampleOrder));
        when(orderLineRepository.findByOrderIdOrderByIdAsc(50L)).thenReturn(List.of());

        OrderDetailDto dto = orderQueryService.getCustomerOrderDetail(owner, "AHB-2026-0001");

        assertThat(dto.orderCode()).isEqualTo("AHB-2026-0001");
        assertThat(dto.customerId()).isEqualTo(100L);
    }

    @Test
    void customerCannotReadAnotherCustomersOrderReturns404() {
        AuthPrincipal otherCustomer = new AuthPrincipal(999L, ActorType.CUSTOMER, "other@example.com", "Other", Set.of("CUSTOMER"), Set.of(), Set.of());
        when(orderRepository.findByOrderCodeAndCustomerId("AHB-2026-0001", 999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> orderQueryService.getCustomerOrderDetail(otherCustomer, "AHB-2026-0001"))
            .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void staffActorCannotCallCustomerOrderEndpoint() {
        AuthPrincipal staff = new AuthPrincipal(1L, ActorType.STAFF, "staff@anhhuy.vn", "Staff", Set.of("SALES"), Set.of("ORDER_READ"), Set.of(1L));

        assertThatThrownBy(() -> orderQueryService.getCustomerOrderDetail(staff, "AHB-2026-0001"))
            .isInstanceOf(ForbiddenException.class);
    }

    @Test
    void publicLookupMasksPiiFields() {
        when(orderRepository.findByOrderCodeAndCustomerPhone("AHB-2026-0001", "0901234567"))
            .thenReturn(Optional.of(sampleOrder));
        when(orderLineRepository.findByOrderIdOrderByIdAsc(50L)).thenReturn(List.of());

        PublicOrderLookupDto lookup = orderQueryService.lookupOrder("AHB-2026-0001", "0901234567");

        assertThat(lookup.maskedPhone()).isEqualTo("090****567");
        assertThat(lookup.maskedPhone()).doesNotContain("1234");
        assertThat(lookup.maskedEmail()).startsWith("ng***@");
        assertThat(lookup.maskedAddress()).startsWith("***");
    }

    @Test
    void adminOrderDetailEnforcesBranchAccess() {
        AuthPrincipal branch2Staff = new AuthPrincipal(3L, ActorType.STAFF, "b2@anhhuy.vn", "Branch 2", Set.of("SALES"), Set.of("ORDER_READ"), Set.of(2L));
        when(orderRepository.findById(50L)).thenReturn(Optional.of(sampleOrder));

        assertThatThrownBy(() -> orderQueryService.getAdminOrderDetail(branch2Staff, 50L))
            .isInstanceOf(ForbiddenException.class);
    }
}
