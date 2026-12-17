package com.highiq.payment;

import com.highiq.entity.ManualPaymentOrder;
import com.highiq.service.PaymentAdminNotificationService;
import com.highiq.service.PaymentOrderSubmittedEvent;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PaymentAdminNotificationServiceTest {

    @SuppressWarnings("unchecked")
    private static ObjectProvider<JavaMailSender> providerOf(JavaMailSender sender) {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        return provider;
    }

    @Test
    void sendsSubmittedOrderDetailsToConfiguredAdmin() {
        JavaMailSender sender = mock(JavaMailSender.class);
        PaymentAdminNotificationService service = new PaymentAdminNotificationService(
                providerOf(sender), "sender@example.com", "admin@example.com");

        service.handleSubmittedOrder(new PaymentOrderSubmittedEvent(ManualPaymentOrder.builder()
                .orderNo("PM123").username("alice").tier("pro").amountCents(999)
                .email("buyer@example.com")
                .submittedTime(LocalDateTime.of(2026, 12, 17, 20, 14, 50, 970549327))
                .build()));

        var captor = org.mockito.ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(captor.capture());
        SimpleMailMessage message = captor.getValue();
        assertThat(message.getTo()).containsExactly("admin@example.com");
        assertThat(message.getSubject()).contains("PM123");
        assertThat(message.getText())
                .contains("用户名：alice", "订单号：PM123", "¥9.99", "提交时间：2026-12-17 20:14:50")
                .doesNotContain("2026-12-17T");
    }

    @Test
    void skipsNotificationWhenAdminEmailIsNotConfigured() {
        JavaMailSender sender = mock(JavaMailSender.class);
        PaymentAdminNotificationService service = new PaymentAdminNotificationService(
                providerOf(sender), "sender@example.com", "");

        service.handleSubmittedOrder(new PaymentOrderSubmittedEvent(ManualPaymentOrder.builder()
                .orderNo("PM123").build()));

        org.mockito.Mockito.verify(sender, org.mockito.Mockito.never()).send(any(SimpleMailMessage.class));
    }
}
