package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.highiq.dto.payment.CreatePaymentOrderRequest;
import com.highiq.dto.payment.PaymentOrderDTO;
import com.highiq.entity.ManualPaymentOrder;
import com.highiq.entity.User;
import com.highiq.enums.PaymentPlan;
import com.highiq.mapper.ManualPaymentOrderMapper;
import com.highiq.mapper.UserMapper;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Service
public class ManualPaymentService {
    private static final char[] ORDER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
    private final ManualPaymentOrderMapper orderMapper;
    private final UserMapper userMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final String liteUrl;
    private final String proUrl;
    private final String liteQrUrl;
    private final String proQrUrl;
    @org.springframework.beans.factory.annotation.Value("${payment.pending-expire-minutes:1440}")
    private int pendingExpireMinutes = 1440;
    private final SecureRandom random = new SecureRandom();

    public ManualPaymentService(ManualPaymentOrderMapper orderMapper,
                                UserMapper userMapper,
                                ApplicationEventPublisher eventPublisher,
                                @org.springframework.beans.factory.annotation.Value("${payment.alipay.lite-url:}") String liteUrl,
                                @org.springframework.beans.factory.annotation.Value("${payment.alipay.pro-url:}") String proUrl,
                                @org.springframework.beans.factory.annotation.Value("${payment.alipay.lite-qr-url:}") String liteQrUrl,
                                @org.springframework.beans.factory.annotation.Value("${payment.alipay.pro-qr-url:}") String proQrUrl) {
        this.orderMapper = orderMapper;
        this.userMapper = userMapper;
        this.eventPublisher = eventPublisher;
        this.liteUrl = liteUrl;
        this.proUrl = proUrl;
        this.liteQrUrl = liteQrUrl;
        this.proQrUrl = proQrUrl;
    }

    @Transactional
    public PaymentOrderDTO createOrder(String userId, CreatePaymentOrderRequest request) {
        expirePendingOrders(LocalDateTime.now());
        PaymentPlan plan = PaymentPlan.fromTier(request.getTier());
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new IllegalArgumentException("用户不存在");
        }
        if (plan == PaymentPlan.LITE
                && "pro".equalsIgnoreCase(user.getSubscriptionTier())
                && user.getSubscriptionEndTime() != null
                && user.getSubscriptionEndTime().isAfter(LocalDateTime.now())) {
            throw new IllegalArgumentException("当前已是有效期内的 PRO 会员，无需购买 Lite");
        }
        ManualPaymentOrder existing = orderMapper.selectOpenOrder(userId, plan.getTier());
        if (existing != null) {
            return toDto(existing);
        }
        String normalizedEmail = request.getEmail() == null ? "" : request.getEmail().trim();
        if (!normalizedEmail.isEmpty() && !normalizedEmail.matches("^\\S+@\\S+\\.\\S+$")) {
            throw new IllegalArgumentException("邮箱格式不正确");
        }
        if (normalizedEmail.isEmpty() && user.getEmail() != null && !user.getEmail().isBlank()) {
            normalizedEmail = user.getEmail().trim();
        }
        ManualPaymentOrder order = ManualPaymentOrder.builder()
                .orderNo(nextOrderNo()).userId(userId).username(user.getUsername()).email(normalizedEmail)
                .tier(plan.getTier()).amountCents(plan.getAmountCents()).status("PENDING")
                .expiresTime(LocalDateTime.now().plusMinutes(pendingExpireMinutes)).build();
        orderMapper.insert(order);
        return toDto(order);
    }

    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public PaymentOrderDTO submitOrder(String userId, String orderId) {
        ManualPaymentOrder order = orderMapper.selectById(orderId);
        if (order == null || !userId.equals(order.getUserId()) || !"PENDING".equals(order.getStatus())) {
            throw new IllegalArgumentException("订单不存在或不可提交");
        }
        if (isExpired(order)) {
            order.setStatus("EXPIRED");
            orderMapper.updateById(order);
            throw new IllegalArgumentException("支付订单已失效，请重新发起支付");
        }
        order.setStatus("SUBMITTED");
        order.setSubmittedTime(LocalDateTime.now());
        orderMapper.updateById(order);
        eventPublisher.publishEvent(new PaymentOrderSubmittedEvent(order));
        return toDto(order);
    }

    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public PaymentOrderDTO cancelOrder(String userId, String orderId) {
        ManualPaymentOrder order = orderMapper.selectById(orderId);
        if (order == null || !userId.equals(order.getUserId()) || !"PENDING".equals(order.getStatus())) {
            throw new IllegalArgumentException("订单不存在或不可取消");
        }
        if (isExpired(order)) {
            order.setStatus("EXPIRED");
            orderMapper.updateById(order);
            throw new IllegalArgumentException("支付订单已失效，请重新发起支付");
        }
        order.setStatus("CANCELLED");
        orderMapper.updateById(order);
        return toDto(order);
    }

    @Transactional
    public List<PaymentOrderDTO> listOrders(String userId) {
        expirePendingOrders(LocalDateTime.now());
        return orderMapper.selectList(new QueryWrapper<ManualPaymentOrder>()
                        .eq("user_id", userId).orderByDesc("create_time"))
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public int expirePendingOrders() {
        return expirePendingOrders(LocalDateTime.now());
    }

    private int expirePendingOrders(LocalDateTime now) {
        return orderMapper.expirePendingOrders(now);
    }

    private boolean isExpired(ManualPaymentOrder order) {
        return order.getExpiresTime() != null && !order.getExpiresTime().isAfter(LocalDateTime.now());
    }

    private PaymentOrderDTO toDto(ManualPaymentOrder order) {
        boolean isLite = "lite".equals(order.getTier());
        return PaymentOrderDTO.builder().id(order.getId()).orderNo(order.getOrderNo()).email(order.getEmail())
                .tier(order.getTier()).amountCents(order.getAmountCents()).status(order.getStatus())
                .paymentUrl(toAlipayDeepLink(isLite ? liteUrl : proUrl)).qrImageUrl(isLite ? liteQrUrl : proQrUrl)
                .expiresTime(order.getExpiresTime()).createTime(order.getCreateTime())
                .submittedTime(order.getSubmittedTime()).issuedTime(order.getIssuedTime()).mailedTime(order.getMailedTime()).build();
    }

    private String nextOrderNo() {
        StringBuilder value = new StringBuilder("PM");
        for (int index = 0; index < 16; index++) value.append(ORDER_ALPHABET[random.nextInt(ORDER_ALPHABET.length)]);
        return value.toString();
    }

    private String toAlipayDeepLink(String qrUrl) {
        if (qrUrl == null || qrUrl.isBlank()) {
            throw new IllegalStateException("支付宝付款链接尚未配置");
        }
        if (qrUrl.startsWith("alipays://")) {
            return qrUrl;
        }
        return "alipays://platformapi/startapp?saId=10000007&qrcode="
                + URLEncoder.encode(qrUrl, StandardCharsets.UTF_8);
    }

}
