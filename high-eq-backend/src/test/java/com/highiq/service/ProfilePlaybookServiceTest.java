package com.highiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.entity.PersonProfile;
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
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProfilePlaybookServiceTest {

    @Mock
    private PersonProfileMapper profileMapper;
    @Mock
    private UserMapper userMapper;
    @Mock
    private QuotaService quotaService;
    @Mock
    private CopilotTools copilotTools;
    @Mock
    private AiService aiService;
    @Mock
    private JdbcTemplate jdbc;

    private ProfilePlaybookService service;

    @BeforeEach
    void setUp() {
        service = new ProfilePlaybookService(
                profileMapper, userMapper, quotaService, copilotTools, aiService, jdbc, new ObjectMapper()
        );
    }

    @Test
    void blocksFreeUserFromGeneratingPlaybook() {
        PersonProfile profile = PersonProfile.builder().id("p-1").userId("u-1").name("张总").status(1).build();
        User freeUser = User.builder().id("u-1").subscriptionTier("free").build();
        when(profileMapper.selectById("p-1")).thenReturn(profile);
        when(userMapper.selectById("u-1")).thenReturn(freeUser);
        when(quotaService.ensureSubscriptionValid(freeUser)).thenReturn(freeUser);

        assertThatThrownBy(() -> service.generateGuide("u-1", "p-1"))
                .isInstanceOf(SecurityException.class)
                .hasMessageContaining("Lite / PRO");
    }

    @Test
    void generatesAndCachesPlaybookForLiteUser() {
        PersonProfile profile = PersonProfile.builder().id("p-1").userId("u-1").name("张总").relationship("领导").status(1).build();
        User liteUser = User.builder().id("u-1").subscriptionTier("lite").build();
        when(profileMapper.selectById("p-1")).thenReturn(profile);
        when(userMapper.selectById("u-1")).thenReturn(liteUser);
        when(quotaService.ensureSubscriptionValid(liteUser)).thenReturn(liteUser);
        when(copilotTools.memories("u-1", "p-1")).thenReturn(List.of());
        when(jdbc.queryForList(anyString(), eq("u-1"), eq("p-1"))).thenReturn(List.of());
        when(quotaService.checkAndConsumeQuota(anyString(), anyString(), anyString())).thenReturn(true);
        when(aiService.generateText(anyString(), anyString(), anyInt())).thenReturn("""
                {
                  "summary": "张总重结果轻过程，先给结论再谈困难最有效。",
                  "temperature": "职场博弈",
                  "temperatureReason": "近期在关键项目上沟通频繁",
                  "whatWorks": ["先给明确时间节点", "附带备选方案"],
                  "taboos": ["临近截止才汇报延期"],
                  "openingTips": ["用两行结论开场"],
                  "nextStepAdvice": "重要进展每周三提前同步一次"
                }
                """);

        Map<String, Object> result = service.generateGuide("u-1", "p-1");
        assertThat(result.get("canGenerate")).isEqualTo(true);
        ProfilePlaybookService.PlaybookData guide = (ProfilePlaybookService.PlaybookData) result.get("guide");
        assertThat(guide.temperature()).isEqualTo("职场博弈");
        assertThat(guide.whatWorks()).hasSize(2);
        verify(profileMapper).updateById(profile);
        assertThat(profile.getGuideJson()).contains("先给明确时间节点");
    }
}
