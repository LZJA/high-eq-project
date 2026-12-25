package com.highiq.payment;

import com.highiq.entity.ManualPaymentOrder;
import com.highiq.mapper.ManualPaymentOrderMapper;
import com.highiq.service.ManualPaymentFulfillmentService;
import com.highiq.service.QuotaService;
import com.highiq.service.RedemptionMailService;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class ManualPaymentFulfillmentServiceTest {

    @Test
    void activatesSubscriptionDirectlyEvenWithoutEmail() {
        ManualPaymentOrderMapper orderMapper = mock(ManualPaymentOrderMapper.class);
        QuotaService quotaService = mock(QuotaService.class);
        RedemptionMailService mailService = mock(RedemptionMailService.class);

        ManualPaymentOrder order = ManualPaymentOrder.builder()
                .id("ord-1")
                .orderNo("PM0001")
                .userId("user-1")
                .tier("lite")
                .email("")
                .status("SUBMITTED")
                .build();
        when(orderMapper.selectById("ord-1")).thenReturn(order);

        ManualPaymentFulfillmentService service = new ManualPaymentFulfillmentService(orderMapper, quotaService, mailService);
        service.issue("ord-1", "admin-1");

        verify(quotaService).upgradeSubscription("user-1", "lite", 1);
        verifyNoInteractions(mailService);
        assertThat(order.getStatus()).isEqualTo("ACTIVATED");
        assertThat(order.getReviewerId()).isEqualTo("admin-1");
        assertThat(order.getIssuedTime()).isNotNull();
        verify(orderMapper).updateById(order);
    }

    @Test
    void stillActivatesMembershipWhenOptionalMailNotificationFails() {
        ManualPaymentOrderMapper orderMapper = mock(ManualPaymentOrderMapper.class);
        QuotaService quotaService = mock(QuotaService.class);
        RedemptionMailService mailService = mock(RedemptionMailService.class);

        ManualPaymentOrder order = ManualPaymentOrder.builder()
                .id("ord-2")
                .orderNo("PM0002")
                .userId("user-2")
                .tier("pro")
                .email("buyer@example.com")
                .status("SUBMITTED")
                .build();
        when(orderMapper.selectById("ord-2")).thenReturn(order);
        when(mailService.sendActivatedNotification("buyer@example.com", "pro"))
                .thenThrow(new RuntimeException("SMTP unavailable"));

        ManualPaymentFulfillmentService service = new ManualPaymentFulfillmentService(orderMapper, quotaService, mailService);
        service.issue("ord-2", "admin-1");

        verify(quotaService).upgradeSubscription("user-2", "pro", 1);
        assertThat(order.getStatus()).isEqualTo("ACTIVATED");
        assertThat(order.getMailedTime()).isNull();
        verify(orderMapper).updateById(order);
    }
}
