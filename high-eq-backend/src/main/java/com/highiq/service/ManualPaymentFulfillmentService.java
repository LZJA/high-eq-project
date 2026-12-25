package com.highiq.service;

import com.highiq.entity.ManualPaymentOrder;
import com.highiq.enums.PaymentPlan;
import com.highiq.mapper.ManualPaymentOrderMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Slf4j
@Service
public class ManualPaymentFulfillmentService {
    private final ManualPaymentOrderMapper orderMapper;
    private final QuotaService quotaService;
    private final RedemptionMailService redemptionMailService;

    public ManualPaymentFulfillmentService(ManualPaymentOrderMapper orderMapper,
                                           QuotaService quotaService,
                                           RedemptionMailService redemptionMailService) {
        this.orderMapper = orderMapper;
        this.quotaService = quotaService;
        this.redemptionMailService = redemptionMailService;
    }

    @Transactional
    public void issue(String orderId, String reviewerId) {
        ManualPaymentOrder order = orderMapper.selectById(orderId);
        if (order == null || !"SUBMITTED".equals(order.getStatus())) {
            throw new IllegalArgumentException("订单不可审核开通");
        }
        PaymentPlan plan = PaymentPlan.fromTier(order.getTier());
        quotaService.upgradeSubscription(order.getUserId(), plan.getTier(), plan.getDurationMonths());

        LocalDateTime now = LocalDateTime.now();
        order.setReviewerId(reviewerId);
        order.setIssuedTime(now);
        order.setStatus("ACTIVATED");

        if (order.getEmail() != null && !order.getEmail().isBlank()) {
            try {
                if (redemptionMailService.sendActivatedNotification(order.getEmail(), plan.getTier())) {
                    order.setMailedTime(now);
                }
            } catch (Exception ex) {
                log.warn("Membership activated for order {}, but email notification failed: {}", order.getOrderNo(), ex.getMessage());
            }
        }
        orderMapper.updateById(order);
    }

    @Transactional
    public void reject(String orderId, String reviewerId, String note) {
        ManualPaymentOrder order = orderMapper.selectById(orderId);
        if (order == null || !"SUBMITTED".equals(order.getStatus())) {
            throw new IllegalArgumentException("订单不可拒绝");
        }
        order.setStatus("REJECTED");
        order.setReviewerId(reviewerId);
        order.setInternalNote(note == null || note.isBlank() ? "未核实到账" : note.trim());
        orderMapper.updateById(order);
    }
}
