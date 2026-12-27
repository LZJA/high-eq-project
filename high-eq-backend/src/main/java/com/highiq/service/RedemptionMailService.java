package com.highiq.service;

import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class RedemptionMailService {
    private final ObjectProvider<JavaMailSender> mailSender;
    private final String from;

    public RedemptionMailService(ObjectProvider<JavaMailSender> mailSender,
                                 @Value("${payment.mail-from:}") String from) {
        this.mailSender = mailSender;
        this.from = from;
    }

    public void sendCode(String email, String tier, String code) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || from.isBlank()) throw new IllegalStateException("邮件服务尚未配置");
        String recipient = normalizeRecipient(email);
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("HighEQ " + tier.toUpperCase() + " 会员兑换码");
        message.setText("感谢购买 HighEQ " + tier.toUpperCase() + " 月度会员。\n\n兑换码：" + code
                + "\n\n登录后在兑换入口使用。兑换码仅限当前购买账号使用，有效期 30 天。");
        try {
            sender.send(message);
        } catch (MailSendException exception) {
            if (isUnknownRecipient(exception)) {
                throw new IllegalArgumentException("收件邮箱不存在或未开通，请核对后重试：" + recipient, exception);
            }
            throw exception;
        }
    }

    public boolean sendActivatedNotification(String email, String tier) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || from.isBlank() || email == null || email.isBlank()) {
            return false;
        }
        String recipient = normalizeRecipient(email);
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("HighEQ " + tier.toUpperCase() + " 会员已开通生效");
        message.setText("感谢购买 HighEQ " + tier.toUpperCase() + " 月度会员！\n\n"
                + "您的付款已核实，会员权益已直接自动开通到您的账号，无需手动输入兑换码。\n"
                + "刷新页面或重新打开工作台即可立即使用全部会员权益。");
        sender.send(message);
        return true;
    }

    public void sendEmailVerificationCode(String email, String code) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || from.isBlank()) {
            throw new IllegalStateException("邮件服务尚未配置，请稍后再试");
        }
        String recipient = normalizeRecipient(email);
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("HighEQ 邮箱验证码：" + code);
        message.setText("您好！\n\n"
                + "您正在 HighEQ 验证邮箱以免费领取「2 次 PRO 专家军师 + 2 次聊天截图识别」体验礼包。\n\n"
                + "您的 6 位验证码为：" + code + "（5 分钟内有效，请勿泄露给他人）。\n\n"
                + "如非本人操作，请忽略此邮件。");
        try {
            sender.send(message);
        } catch (MailSendException exception) {
            if (isUnknownRecipient(exception)) {
                throw new IllegalArgumentException("收件邮箱不存在或未开通，请核对后重试：" + recipient, exception);
            }
            throw exception;
        }
    }

    public void sendAuthVerificationCode(String email, String code, String purpose) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || from.isBlank()) {
            throw new IllegalStateException("邮件服务尚未配置，请稍后再试");
        }
        String recipient = normalizeRecipient(email);
        boolean isReset = "password_reset".equalsIgnoreCase(purpose);
        String actionLabel = isReset ? "重置账号密码" : "使用邮箱快捷登录";
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject(isReset ? ("HighEQ 重置密码验证码：" + code) : ("HighEQ 登录验证码：" + code));
        message.setText("您好！\n\n"
                + "您正在 HighEQ " + actionLabel + "。\n\n"
                + "您的 6 位验证码为：" + code + "（5 分钟内有效，请勿泄露给他人）。\n\n"
                + "如非本人操作，请忽略此邮件并建议尽快修改密码。");
        try {
            sender.send(message);
        } catch (MailSendException exception) {
            if (isUnknownRecipient(exception)) {
                throw new IllegalArgumentException("收件邮箱不存在或未开通，请核对后重试：" + recipient, exception);
            }
            throw exception;
        }
    }

    static String normalizeRecipient(String email) {
        if (email == null || email.isBlank()) throw new IllegalArgumentException("订单缺少接收兑换码的邮箱");
        String recipient = email.trim();
        try {
            InternetAddress address = new InternetAddress(recipient, true);
            address.validate();
            if (!recipient.equals(address.getAddress()) || !address.getAddress().contains(".")) {
                throw new AddressException("缺少域名");
            }
        } catch (AddressException exception) {
            throw new IllegalArgumentException("接收兑换码的邮箱格式不正确：" + recipient, exception);
        }
        return recipient;
    }

    private static boolean isUnknownRecipient(Throwable error) {
        Throwable current = error;
        while (current != null) {
            String message = current.getMessage();
            if (message != null && message.contains("550")
                    && (message.contains("non-existent account") || message.contains("Mailbox not found")
                    || message.contains("User not found") || message.contains("recipient address rejected"))) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }
}
