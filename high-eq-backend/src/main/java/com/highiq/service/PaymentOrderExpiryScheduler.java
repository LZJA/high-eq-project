package com.highiq.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 回收用户未完成付款的订单意向，避免 PENDING 订单永久占位。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentOrderExpiryScheduler {

    private final ManualPaymentService paymentService;

    @Scheduled(cron = "0 */5 * * * ?")
    public void expirePendingPaymentOrders() {
        int affected = paymentService.expirePendingOrders();
        if (affected > 0) {
            log.info("Expired {} pending payment orders", affected);
        }
    }
}
