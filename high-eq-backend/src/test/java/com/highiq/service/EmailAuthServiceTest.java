package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.highiq.dto.LoginResponse;
import com.highiq.entity.EmailVerificationCode;
import com.highiq.entity.User;
import com.highiq.mapper.EmailVerificationCodeMapper;
import com.highiq.mapper.UserMapper;
import com.highiq.util.PasswordUtil;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailAuthServiceTest {

    @Mock
    private UserMapper userMapper;
    @Mock
    private EmailVerificationCodeMapper codeMapper;
    @Mock
    private RedemptionMailService mailService;
    @Mock
    private UserService userService;

    private EmailAuthService service;

    @BeforeEach
    void setUp() {
        service = new EmailAuthService(userMapper, codeMapper, mailService, userService);
    }

    @Test
    void sendsAndLogsInWithEmailCode() {
        User user = User.builder()
                .id("u-1")
                .username("alice")
                .email("alice@qq.com")
                .emailNormalized("alice@qq.com")
                .emailVerified(true)
                .status(1)
                .build();
        when(userMapper.selectByEmailNormalized("alice@qq.com")).thenReturn(user);
        when(codeMapper.selectOne(any(QueryWrapper.class))).thenReturn(null);
        when(codeMapper.selectCount(any(QueryWrapper.class))).thenReturn(0L);

        service.sendAuthCode("Alice@qq.com", EmailAuthService.PURPOSE_EMAIL_LOGIN, "8.8.8.8");

        ArgumentCaptor<EmailVerificationCode> captor = ArgumentCaptor.forClass(EmailVerificationCode.class);
        verify(codeMapper).insert(captor.capture());
        EmailVerificationCode sent = captor.getValue();
        assertThat(sent.getCode()).matches("\\d{6}");
        verify(mailService).sendAuthVerificationCode(eq("Alice@qq.com"), eq(sent.getCode()), eq("email_login"));

        sent.setExpiresAt(LocalDateTime.now().plusMinutes(5));
        when(codeMapper.selectOne(any(QueryWrapper.class))).thenReturn(sent);
        LoginResponse expected = LoginResponse.builder().token("tok-123").build();
        when(userService.issueLoginResponse(user)).thenReturn(expected);

        LoginResponse actual = service.loginByEmailCode("Alice@qq.com", sent.getCode());
        assertThat(actual.getToken()).isEqualTo("tok-123");
        assertThat(sent.getUsedAt()).isNotNull();
    }

    @Test
    void resetsPasswordAndInvalidatesOldToken() {
        User user = User.builder()
                .id("u-2")
                .username("bob")
                .email("bob@163.com")
                .emailNormalized("bob@163.com")
                .emailVerified(true)
                .currentToken("old-token")
                .status(1)
                .build();
        EmailVerificationCode code = EmailVerificationCode.builder()
                .id("c-1")
                .userId("u-2")
                .emailNormalized("bob@163.com")
                .purpose(EmailAuthService.PURPOSE_PASSWORD_RESET)
                .code("654321")
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .attemptCount(0)
                .build();

        when(userMapper.selectByEmailNormalized("bob@163.com")).thenReturn(user);
        when(codeMapper.selectOne(any(QueryWrapper.class))).thenReturn(code);

        service.resetPasswordByEmailCode("bob@163.com", "654321", "NewPass123");

        assertThat(user.getCurrentToken()).isNull();
        assertThat(PasswordUtil.matchPassword("NewPass123", user.getPassword())).isTrue();
        verify(userMapper).updateById(user);
    }

    @Test
    void rejectsShortPasswordOnReset() {
        assertThatThrownBy(() -> service.resetPasswordByEmailCode("bob@163.com", "123456", "123"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("6 至 64 位");
    }
}
