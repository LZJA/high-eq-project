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

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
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
    void returnsExpandedCuratedPresetsAcrossSixCategoriesAndSampleReview() {
        assertThat(service.getCategories()).containsExactly(
                "职场沟通", "亲密情侣", "朋友社交", "客户商务", "家庭亲戚", "暧昧相亲"
        );
        assertThat(service.getPresets()).hasSize(36);
        for (String cat : service.getCategories()) {
            long count = service.getPresets().stream().filter(p -> cat.equals(p.badge())).count();
            assertThat(count).isEqualTo(6);
        }
        RoleplayService.RoleplayReview sample = service.getSampleReview();
        assertThat(sample.score()).isBetween(60, 99);
        assertThat(sample.keyTakeaways()).isNotEmpty();
    }

    @Test
    void requiresEmailVerificationForUnverifiedFreeUsers() {
        User freeUser = User.builder().id("u-free-0").subscriptionTier("free").emailVerified(false).build();
        when(userMapper.selectById("u-free-0")).thenReturn(freeUser);
        when(quotaService.ensureSubscriptionValid(freeUser)).thenReturn(freeUser);
        when(jdbc.queryForObject(contains("operation IN"), eq(Integer.class), any(), any(), any(), any()))
                .thenReturn(0);

        RoleplayService.RoleplayEntitlement ent = service.getEntitlement("u-free-0");
        assertThat(ent.tier()).isEqualTo("free");
        assertThat(ent.requiresEmailVerification()).isTrue();
        assertThat(ent.canStartSession()).isFalse();
        assertThat(ent.sessionLimit()).isEqualTo(RoleplayService.FREE_WEEKLY_SESSIONS);

        RoleplayService.StartRequest req = new RoleplayService.StartRequest(
                "婉拒朋友借钱", "老同学", "爱打感情牌", "礼貌拒绝借钱", "normal", null, 5
        );
        assertThatThrownBy(() -> service.startSession("u-free-0", req))
                .isInstanceOf(RoleplayService.RoleplayAccessException.class)
                .satisfies(ex -> {
                    RoleplayService.RoleplayAccessException rae = (RoleplayService.RoleplayAccessException) ex;
                    assertThat(rae.getReasonCode()).isEqualTo(RoleplayService.REASON_EMAIL_VERIFY_REQUIRED);
                });
    }

    @Test
    void enforcesFreeWeeklyQuotaAndFeatureGatesForVerifiedFreeUsers() {
        User freeUser = User.builder().id("u-free-1").subscriptionTier("free").emailVerified(true).build();
        when(userMapper.selectById("u-free-1")).thenReturn(freeUser);
        when(quotaService.ensureSubscriptionValid(freeUser)).thenReturn(freeUser);

        // Weekly quota exhausted (2/2)
        when(jdbc.queryForObject(contains("operation IN"), eq(Integer.class), any(), any(), any(), any()))
                .thenReturn(2);
        RoleplayService.StartRequest normalReq = new RoleplayService.StartRequest(
                "婉拒朋友借钱", "老同学", "爱打感情牌", "礼貌拒绝借钱", "normal", null, 5
        );
        assertThatThrownBy(() -> service.startSession("u-free-1", normalReq))
                .isInstanceOf(RoleplayService.RoleplayAccessException.class)
                .satisfies(ex -> {
                    RoleplayService.RoleplayAccessException rae = (RoleplayService.RoleplayAccessException) ex;
                    assertThat(rae.getReasonCode()).isEqualTo(RoleplayService.REASON_SESSION_QUOTA_EXCEEDED);
                    assertThat(rae.getRequiredTier()).isEqualTo("lite");
                });

        // Remaining quota exists, but hard difficulty and profile binding are PRO-only
        when(jdbc.queryForObject(contains("operation IN"), eq(Integer.class), any(), any(), any(), any()))
                .thenReturn(0);
        RoleplayService.StartRequest hardReq = new RoleplayService.StartRequest(
                "找领导谈涨薪", "直属领导", "精明谨慎", "争取调薪窗口", "hard", null, 5
        );
        assertThatThrownBy(() -> service.startSession("u-free-1", hardReq))
                .isInstanceOf(RoleplayService.RoleplayAccessException.class)
                .satisfies(ex -> {
                    RoleplayService.RoleplayAccessException rae = (RoleplayService.RoleplayAccessException) ex;
                    assertThat(rae.getReasonCode()).isEqualTo(RoleplayService.REASON_PRO_FEATURE_REQUIRED);
                });

        // AI scenario generation requires Lite or PRO
        assertThatThrownBy(() -> service.generateScenarios(
                "u-free-1",
                new RoleplayService.GenerateScenariosRequest("职场沟通", List.of(), null, null, 3)
        ))
                .isInstanceOf(RoleplayService.RoleplayAccessException.class)
                .satisfies(ex -> {
                    RoleplayService.RoleplayAccessException rae = (RoleplayService.RoleplayAccessException) ex;
                    assertThat(rae.getReasonCode()).isEqualTo(RoleplayService.REASON_AI_SCENARIO_UPGRADE_REQUIRED);
                    assertThat(rae.getRequiredTier()).isEqualTo("lite");
                });
    }

    @Test
    void liteUserGetsThreeDailySessionsAndAiScenariosClampedToNormal() {
        User liteUser = User.builder().id("u-lite").subscriptionTier("lite").emailVerified(false).build();
        when(userMapper.selectById("u-lite")).thenReturn(liteUser);
        when(quotaService.ensureSubscriptionValid(liteUser)).thenReturn(liteUser);
        when(jdbc.queryForObject(contains("operation IN"), eq(Integer.class), any(), any(), any(), any()))
                .thenReturn(1);
        when(jdbc.queryForObject(contains("operation = ?"), eq(Integer.class), any(), any(), any()))
                .thenReturn(2);

        RoleplayService.RoleplayEntitlement ent = service.getEntitlement("u-lite");
        assertThat(ent.tier()).isEqualTo("lite");
        assertThat(ent.periodType()).isEqualTo("day");
        assertThat(ent.sessionLimit()).isEqualTo(3);
        assertThat(ent.sessionsRemaining()).isEqualTo(2);
        assertThat(ent.canUseAiGenerate()).isTrue();
        assertThat(ent.aiGenerateLimit()).isEqualTo(10);
        assertThat(ent.aiGenerateRemaining()).isEqualTo(8);
        assertThat(ent.canUseHardDifficulty()).isFalse();
        assertThat(ent.canBindProfile()).isFalse();

        // Lite user cannot use hard mode or bind profile
        RoleplayService.StartRequest hardReq = new RoleplayService.StartRequest(
                "找领导谈涨薪", "直属领导", "精明谨慎", "争取调薪窗口", "hard", null, 5
        );
        assertThatThrownBy(() -> service.startSession("u-lite", hardReq))
                .isInstanceOf(RoleplayService.RoleplayAccessException.class)
                .satisfies(ex -> assertThat(((RoleplayService.RoleplayAccessException) ex).getReasonCode())
                        .isEqualTo(RoleplayService.REASON_PRO_FEATURE_REQUIRED));

        // AI scenario generator works for Lite and clamps difficulty to normal
        when(aiService.generateText(anyString(), anyString(), anyInt())).thenReturn("""
                {
                  "scenarios": [
                    {
                      "badge": "职场沟通",
                      "title": "同事总把琐事丢给你做",
                      "opponentRole": "资历比你老的老油条同事",
                      "opponentPersona": "习惯倚老卖老、顺手把杂活甩给新人",
                      "userGoal": "不伤和气地拒接非本职杂活",
                      "difficulty": "hard",
                      "openingHint": "对方刚又把一份本该自己整理的数据表发到了你微信上"
                    }
                  ]
                }
                """);

        Map<String, Object> generated = service.generateScenarios(
                "u-lite",
                new RoleplayService.GenerateScenariosRequest("职场沟通", List.of(), "同事推活", null, 1)
        );
        @SuppressWarnings("unchecked")
        List<RoleplayService.ScenarioPreset> scenarios =
                (List<RoleplayService.ScenarioPreset>) generated.get("scenarios");
        assertThat(scenarios).hasSize(1);
        assertThat(scenarios.get(0).title()).isEqualTo("同事总把琐事丢给你做");
        assertThat(scenarios.get(0).difficulty()).isEqualTo("normal");
        assertThat(scenarios.get(0).aiGenerated()).isTrue();
    }

    @Test
    void proUserGetsNineDailySessionsHardModeAndFallbackOnBadAiJson() {
        User proUser = User.builder().id("u-pro").subscriptionTier("pro").emailVerified(true).build();
        when(userMapper.selectById("u-pro")).thenReturn(proUser);
        when(quotaService.ensureSubscriptionValid(proUser)).thenReturn(proUser);
        when(jdbc.queryForObject(contains("operation IN"), eq(Integer.class), any(), any(), any(), any()))
                .thenReturn(9);
        when(jdbc.queryForObject(contains("operation = ?"), eq(Integer.class), any(), any(), any()))
                .thenReturn(0);

        RoleplayService.RoleplayEntitlement ent = service.getEntitlement("u-pro");
        assertThat(ent.tier()).isEqualTo("pro");
        assertThat(ent.sessionLimit()).isEqualTo(9);
        assertThat(ent.sessionsRemaining()).isZero();
        assertThat(ent.canUseHardDifficulty()).isTrue();
        assertThat(ent.canBindProfile()).isTrue();

        // 10th session blocked with requiredTier = "none"
        RoleplayService.StartRequest req = new RoleplayService.StartRequest(
                "找领导谈涨薪", "直属领导", "精明谨慎", "争取调薪窗口", "hard", null, 5
        );
        assertThatThrownBy(() -> service.startSession("u-pro", req))
                .isInstanceOf(RoleplayService.RoleplayAccessException.class)
                .satisfies(ex -> {
                    RoleplayService.RoleplayAccessException rae = (RoleplayService.RoleplayAccessException) ex;
                    assertThat(rae.getReasonCode()).isEqualTo(RoleplayService.REASON_SESSION_QUOTA_EXCEEDED);
                    assertThat(rae.getRequiredTier()).isEqualTo("none");
                });

        // Malformed AI output falls back cleanly to curated scenarios
        when(aiService.generateText(anyString(), anyString(), anyInt())).thenReturn("not valid json");
        Map<String, Object> generated = service.generateScenarios(
                "u-pro",
                new RoleplayService.GenerateScenariosRequest("亲密情侣", List.of(), null, null, 3)
        );
        @SuppressWarnings("unchecked")
        List<RoleplayService.ScenarioPreset> scenarios =
                (List<RoleplayService.ScenarioPreset>) generated.get("scenarios");
        assertThat(scenarios).hasSize(3);
        assertThat(scenarios).allSatisfy(s -> assertThat(s.badge()).isEqualTo("亲密情侣"));
    }
}
