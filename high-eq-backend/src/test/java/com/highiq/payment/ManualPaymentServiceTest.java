package com.highiq.payment;

import com.highiq.dto.payment.CreatePaymentOrderRequest;
import com.highiq.dto.payment.PaymentOrderDTO;
import com.highiq.entity.ManualPaymentOrder;
import com.highiq.entity.User;
import com.highiq.mapper.ManualPaymentOrderMapper;
import com.highiq.mapper.UserMapper;
import com.highiq.service.ManualPaymentService;
import org.springframework.context.ApplicationEventPublisher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.util.List;

class ManualPaymentServiceTest {
    private ManualPaymentOrderMapper orderMapper;
    private UserMapper userMapper;
    private ApplicationEventPublisher eventPublisher;
    private ManualPaymentService service;

    @BeforeEach
    void setUp() {
        orderMapper = mock(ManualPaymentOrderMapper.class);
        userMapper = mock(UserMapper.class);
        eventPublisher = mock(ApplicationEventPublisher.class);
        service = new ManualPaymentService(orderMapper, userMapper, eventPublisher, "https://lite.example", "https://pro.example",
                "/images/lite.jpg", "/images/pro.jpg");
    }

    @Test
    void createsLiteOrderWithServerOwnedPriceAndPaymentDetails() {
        when(orderMapper.selectOpenOrder("user-1", "lite")).thenReturn(null);
        CreatePaymentOrderRequest request = new CreatePaymentOrderRequest();
        request.setTier("lite");
        request.setEmail("buyer@example.com");
        when(userMapper.selectById("user-1")).thenReturn(User.builder().id("user-1").username("alice").build());

        LocalDateTime beforeCreate = LocalDateTime.now();
        PaymentOrderDTO order = service.createOrder("user-1", request);

        assertThat(order.getTier()).isEqualTo("lite");
        assertThat(order.getAmountCents()).isEqualTo(499);
        assertThat(order.getExpiresTime()).isAfter(beforeCreate.plusHours(23).plusMinutes(59));
        assertThat(order.getExpiresTime()).isBefore(beforeCreate.plusHours(24).plusMinutes(1));
        assertThat(order.getPaymentUrl()).startsWith("alipays://platformapi/startapp?saId=10000007&qrcode=");
        assertThat(order.getPaymentUrl()).contains("https%3A%2F%2Flite.example");
        verify(orderMapper).insert(any(ManualPaymentOrder.class));
    }

    @Test
    void createsOrderWithoutEmailForFrictionlessDirectActivation() {
        when(orderMapper.selectOpenOrder("user-1", "pro")).thenReturn(null);
        CreatePaymentOrderRequest request = new CreatePaymentOrderRequest();
        request.setTier("pro");
        when(userMapper.selectById("user-1")).thenReturn(User.builder().id("user-1").username("bob").build());

        PaymentOrderDTO order = service.createOrder("user-1", request);

        assertThat(order.getTier()).isEqualTo("pro");
        assertThat(order.getAmountCents()).isEqualTo(999);
        assertThat(order.getEmail()).isEmpty();
        verify(orderMapper).insert(any(ManualPaymentOrder.class));
    }

    @Test
    void rejectsCreatingLiteOrderForActiveProUser() {
        CreatePaymentOrderRequest request = new CreatePaymentOrderRequest();
        request.setTier("lite");
        when(userMapper.selectById("user-1")).thenReturn(User.builder()
                .id("user-1").username("prouser").subscriptionTier("pro")
                .subscriptionEndTime(LocalDateTime.now().plusDays(15)).build());

        assertThatThrownBy(() -> service.createOrder("user-1", request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("当前已是有效期内的 PRO 会员，无需购买 Lite");
    }

    @Test
    void preventsAnotherUserFromSubmittingAnOrder() {
        when(orderMapper.selectById("order-1")).thenReturn(ManualPaymentOrder.builder()
                .id("order-1").userId("user-1").status("PENDING").build());

        assertThatThrownBy(() -> service.submitOrder("user-2", "order-1"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("订单不存在或不可提交");
    }

    @Test
    void rejectsSubmittingAnExpiredPendingOrder() {
        ManualPaymentOrder order = ManualPaymentOrder.builder()
                .id("order-1").userId("user-1").status("PENDING")
                .expiresTime(LocalDateTime.now().minusMinutes(1)).build();
        when(orderMapper.selectById("order-1")).thenReturn(order);

        assertThatThrownBy(() -> service.submitOrder("user-1", "order-1"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("支付订单已失效，请重新发起支付");

        assertThat(order.getStatus()).isEqualTo("EXPIRED");
        verify(orderMapper).updateById(order);
    }

    @Test
    void cancelsAnUnpaidPendingOrder() {
        ManualPaymentOrder order = ManualPaymentOrder.builder()
                .id("order-1").userId("user-1").status("PENDING")
                .expiresTime(LocalDateTime.now().plusMinutes(10)).build();
        when(orderMapper.selectById("order-1")).thenReturn(order);

        PaymentOrderDTO cancelled = service.cancelOrder("user-1", "order-1");

        assertThat(cancelled.getStatus()).isEqualTo("CANCELLED");
        assertThat(order.getStatus()).isEqualTo("CANCELLED");
        verify(orderMapper).updateById(order);
    }

    @Test
    void listsOrdersWithPaymentDetailsForRecoveringPendingPayments() {
        when(orderMapper.selectList(any())).thenReturn(List.of(ManualPaymentOrder.builder()
                .id("order-1").orderNo("PM123").userId("user-1").email("buyer@example.com")
                .tier("pro").amountCents(999).status("PENDING").build()));

        List<PaymentOrderDTO> orders = service.listOrders("user-1");

        assertThat(orders).hasSize(1);
        assertThat(orders.get(0).getPaymentUrl()).startsWith("alipays://platformapi/startapp?saId=10000007&qrcode=");
        assertThat(orders.get(0).getPaymentUrl()).contains("https%3A%2F%2Fpro.example");
        assertThat(orders.get(0).getQrImageUrl()).isEqualTo("/images/pro.jpg");
        verify(orderMapper).selectList(any());
    }
}
