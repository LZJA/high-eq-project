package com.highiq.service;

import com.highiq.entity.ManualPaymentOrder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

@Slf4j
@Service
public class PaymentAdminNotificationService {
    private static final DateTimeFormatter SUBMITTED_TIME_FORMATTER =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private final ObjectProvider<JavaMailSender> mailSender;
    private final String from;
    private final String adminEmail;

    public PaymentAdminNotificationService(ObjectProvider<JavaMailSender> mailSender,
                                            @Value("${payment.mail-from:}") String from,
                                            @Value("${payment.admin-notify-email:}") String adminEmail) {
        this.mailSender = mailSender;
        this.from = from;
        this.adminEmail = adminEmail;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleSubmittedOrder(PaymentOrderSubmittedEvent event) {
        ManualPaymentOrder order = event.order();
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || from.isBlank() || adminEmail.isBlank()) {
            log.warn("Payment admin notification skipped: mail service or PAYMENT_ADMIN_NOTIFY_EMAIL is not configured");
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(adminEmail.trim());
        message.setSubject("[HighEQ] 新的待核账订单 " + order.getOrderNo());
        message.setText("有一笔订单已提交付款通知，请登录后台核对支付宝到账后一键开通会员。\n\n"
                + "订单号：" + order.getOrderNo() + "\n"
                + "用户名：" + valueOrDash(order.getUsername()) + "\n"
                + "套餐：" + valueOrDash(order.getTier()).toUpperCase(Locale.ROOT) + "\n"
                + "金额：¥" + formatAmount(order.getAmountCents()) + "\n"
                + "通知邮箱：" + valueOrDash(order.getEmail()) + "\n"
                + "提交时间：" + formatTime(order.getSubmittedTime()) + "\n"
                + "\n请勿仅凭此邮件开通，必须先核对支付宝账单。\n");

        try {
            sender.send(message);
        } catch (RuntimeException exception) {
            log.error("Failed to send payment admin notification for order {}", order.getOrderNo(), exception);
        }
    }

    private static String valueOrDash(String value) {
        return value == null || value.isBlank() ? "-" : value;
    }

    private static String formatAmount(Integer amountCents) {
        return amountCents == null ? "-" : String.format(Locale.ROOT, "%.2f", amountCents / 100.0);
    }

    private static String formatTime(LocalDateTime time) {
        return time == null ? "-" : SUBMITTED_TIME_FORMATTER.format(time);
    }
}
