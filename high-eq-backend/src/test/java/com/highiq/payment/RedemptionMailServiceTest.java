package com.highiq.payment;

import com.highiq.service.RedemptionMailService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RedemptionMailServiceTest {

    @SuppressWarnings("unchecked")
    private static ObjectProvider<JavaMailSender> providerOf(JavaMailSender sender) {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        return provider;
    }

    @Test
    void translatesUnknownRecipientRejection() {
        JavaMailSender sender = mock(JavaMailSender.class);
        doThrow(new MailSendException("550 The recipient may contain a non-existent account"))
                .when(sender).send(any(SimpleMailMessage.class));
        RedemptionMailService service = new RedemptionMailService(providerOf(sender), "564844769@qq.com");

        assertThatThrownBy(() -> service.sendCode("missing@example.com", "lite", "HEQ-LITE-AAAA-BBBB-CCCC"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("收件邮箱不存在或未开通")
                .hasMessageContaining("missing@example.com");
    }

    @Test
    void rejectsMalformedRecipientBeforeSending() {
        JavaMailSender sender = mock(JavaMailSender.class);
        RedemptionMailService service = new RedemptionMailService(providerOf(sender), "564844769@qq.com");

        assertThatThrownBy(() -> service.sendCode("not-an-email", "pro", "HEQ-PRO-AAAA-BBBB-CCCC"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("邮箱格式不正确");
    }

    @Test
    void sendsTrimmedAddress() {
        JavaMailSender sender = mock(JavaMailSender.class);
        RedemptionMailService service = new RedemptionMailService(providerOf(sender), "564844769@qq.com");

        service.sendCode("  buyer@example.com  ", "lite", "HEQ-LITE-AAAA-BBBB-CCCC");

        verify(sender).send(org.mockito.ArgumentMatchers.<SimpleMailMessage>argThat(message -> {
            assertThat(message.getTo()).containsExactly("buyer@example.com");
            return true;
        }));
    }
}
