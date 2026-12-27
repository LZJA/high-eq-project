package com.highiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.entity.User;
import com.highiq.mapper.PersonProfileMapper;
import com.highiq.mapper.UserMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RoleplayServiceTest {

    @Mock
    private JdbcTemplate jdbc;
    @Mock
    private UserMapper userMapper;
    @Mock
    private PersonProfileMapper profileMapper;
    @Mock
    private QuotaService quotaService;
    @Mock
    private CopilotTools copilotTools;
    @Mock
    private AiService aiService;

    private RoleplayService service;

    @BeforeEach
    void setUp() {
        service = new RoleplayService(
                jdbc, userMapper, profileMapper, quotaService, copilotTools, aiService, new ObjectMapper()
        );
    }

    @Test
    void returnsCuratedPresetsAndSampleReview() {
        assertThat(service.getPresets()).hasSizeGreaterThanOrEqualTo(6);
        RoleplayService.RoleplayReview sample = service.getSampleReview();
        assertThat(sample.score()).isBetween(60, 99);
        assertThat(sample.keyTakeaways()).isNotEmpty();
    }

    @Test
    void blocksNonProUsersFromStartingRoleplay() {
        User liteUser = User.builder().id("u-1").subscriptionTier("lite").build();
        when(userMapper.selectById("u-1")).thenReturn(liteUser);
        when(quotaService.ensureSubscriptionValid(liteUser)).thenReturn(liteUser);

        RoleplayService.StartRequest req = new RoleplayService.StartRequest(
                "找领导谈涨薪", "直属领导", "精明谨慎", "争取调薪窗口", "hard", null, 5
        );

        assertThatThrownBy(() -> service.startSession("u-1", req))
                .isInstanceOf(SecurityException.class)
                .hasMessageContaining("PRO 专业会员专属");
    }
}
