package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.highiq.entity.EmailVerificationCode;
import com.highiq.entity.TrialFunnelEvent;
import com.highiq.entity.User;
import com.highiq.mapper.EmailVerificationCodeMapper;
import com.highiq.mapper.TrialFunnelEventMapper;
import com.highiq.mapper.UserMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailTrialVerificationServiceTest {

    @Mock
    private UserMapper userMapper;
    @Mock
    private EmailVerificationCodeMapper codeMapper;
    @Mock
    private TrialFunnelEventMapper funnelEventMapper;
    @Mock
    private RedemptionMailService mailService;

    private EmailTrialVerificationService service;

    @BeforeEach
    void setUp() {
        service = new EmailTrialVerificationService(userMapper, codeMapper, funnelEventMapper, mailService);
    }

    @Test
    void normalizesAliasesAndGmailDots() {
        assertThat(EmailTrialVerificationService.normalizeEmail("Foo.Bar+promo@GMAIL.com"))
                .isEqualTo("foobar@gmail.com");
        assertThat(EmailTrialVerificationService.normalizeEmail("User+test1@qq.com"))
                .isEqualTo("user@qq.com");
    }

    @Test
    void blocksDisposableEmailDomains() {
        assertThat(EmailTrialVerificationService.isDisposableEmail("abc@10minutemail.com")).isTrue();
        assertThat(EmailTrialVerificationService.isDisposableEmail("xyz@sub.yopmail.com")).isTrue();
        assertThat(EmailTrialVerificationService.isDisposableEmail("real@qq.com")).isFalse();
        assertThat(EmailTrialVerificationService.isDisposableEmail("real@163.com")).isFalse();
    }

    @Test
    void rejectsDisposableEmailBeforeSendingMailAndLogsBlockedEvent() {
        User user = User.builder().id("u-1").username("alice").emailVerified(false).build();
        when(userMapper.selectById("u-1")).thenReturn(user);

        assertThatThrownBy(() -> service.sendVerificationCode("u-1", "test@yopmail.com", "pro_compare", "dev-1", "1.2.3.4"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("临时/一次性邮箱");

        verify(mailService, never()).sendEmailVerificationCode(any(), any());
        ArgumentCaptor<TrialFunnelEvent> captor = ArgumentCaptor.forClass(TrialFunnelEvent.class);
        verify(funnelEventMapper).insert(captor.capture());
        assertThat(captor.getValue().getEventType()).isEqualTo("email_claim_blocked");
        assertThat(captor.getValue().getDetail()).isEqualTo("disposable_email");
    }

    @Test
    void sendsAndVerifiesCodeAndUnlocksTrials() {
        User user = User.builder().id("u-1").username("alice").emailVerified(false).build();
        when(userMapper.selectById("u-1")).thenReturn(user);
        when(userMapper.selectOne(any(QueryWrapper.class))).thenReturn(user);
        when(userMapper.selectCount(any(QueryWrapper.class))).thenReturn(0L);
        when(codeMapper.selectOne(any(QueryWrapper.class))).thenReturn(null);
        when(codeMapper.selectCount(any(QueryWrapper.class))).thenReturn(0L);

        service.sendVerificationCode("u-1", "Alice+1@qq.com", "pro_compare", "dev-1", "8.8.8.8");

        ArgumentCaptor<EmailVerificationCode> codeCaptor = ArgumentCaptor.forClass(EmailVerificationCode.class);
        verify(codeMapper).insert(codeCaptor.capture());
        EmailVerificationCode inserted = codeCaptor.getValue();
        assertThat(inserted.getCode()).matches("\\d{6}");
        assertThat(inserted.getEmailNormalized()).isEqualTo("alice@qq.com");
        verify(mailService).sendEmailVerificationCode(eq("Alice+1@qq.com"), eq(inserted.getCode()));

        inserted.setExpiresAt(LocalDateTime.now().plusMinutes(5));
        when(codeMapper.selectOne(any(QueryWrapper.class))).thenReturn(inserted);

        service.verifyCodeAndUnlockTrials("u-1", "Alice+1@qq.com", inserted.getCode(), "pro_compare", "dev-1", "8.8.8.8");

        assertThat(user.getEmailVerified()).isTrue();
        assertThat(user.getEmailNormalized()).isEqualTo("alice@qq.com");
        assertThat(user.getTrialClaimedDeviceId()).isEqualTo("dev-1");
        assertThat(user.getTrialClaimedIp()).isEqualTo("8.8.8.8");
        verify(userMapper).updateById(user);
    }

    @Test
    void blocksDuplicateDeviceClaim() {
        User user = User.builder().id("u-2").username("bob").emailVerified(false).build();
        when(userMapper.selectById("u-2")).thenReturn(user);
        // 1st count = email_normalized (0), 2nd count = device (1)
        when(userMapper.selectCount(any(QueryWrapper.class))).thenReturn(0L, 1L);

        assertThatThrownBy(() -> service.sendVerificationCode("u-2", "bob@qq.com", "screenshot", "dev-same", "8.8.4.4"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("当前设备已领取过");

        verify(mailService, never()).sendEmailVerificationCode(any(), any());
    }
}
