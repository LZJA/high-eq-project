package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.highiq.dto.QuotaStatusDTO;
import com.highiq.entity.TrialFunnelEvent;
import com.highiq.entity.User;
import com.highiq.enums.AiModel;
import com.highiq.enums.PaymentPlan;
import com.highiq.enums.SubscriptionTier;
import com.highiq.mapper.TrialFunnelEventMapper;
import com.highiq.mapper.UserMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * 配额与订阅服务
 */
@Slf4j
@Service
public class QuotaService extends ServiceImpl<UserMapper, User> {

    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Autowired(required = false)
    private TrialFunnelEventMapper trialFunnelEventMapper;

    private static final int DEFAULT_SUBSCRIPTION_MONTHS = 1;
    public static final int FREE_VISION_TRIAL_LIMIT = 2;
    public static final int FREE_PRO_TRIAL_LIMIT = 2;

    /**
     * 检查并消耗配额
     */
    @Transactional
    public boolean checkAndConsumeQuota(String userId) {
        return checkAndConsumeQuota(userId, AiModel.DEFAULT_MODEL);
    }

    /**
     * 检查并按模型消耗点数
     */
    @Transactional
    public boolean checkAndConsumeQuota(String userId, String model) {
        return checkAndConsumeQuota(userId,model,"生成回复");
    }

    @Transactional
    public boolean checkAndConsumeQuota(String userId, String model, String operation) {
        User user = baseMapper.selectOne(new QueryWrapper<User>().eq("id",userId).last("FOR UPDATE"));
        if (user == null) {
            throw new RuntimeException("用户不存在");
        }

        user = ensureSubscriptionValid(user);
        SubscriptionTier tier = SubscriptionTier.fromCode(user.getSubscriptionTier());

        if (tier.isUnlimited()) {
            recordUsage(userId,model,operation,0);
            return true;
        }

        resetDailyQuotaIfNeeded(user);
        user = baseMapper.selectById(userId);

        int pointCost = AiModel.pointCostOf(model);
        if (user.getDailyQuotaUsed() + pointCost > user.getDailyQuota()) {
            return false;
        }

        user.setDailyQuotaUsed(user.getDailyQuotaUsed() + pointCost);
        baseMapper.updateById(user);
        recordUsage(userId,model,operation,pointCost);
        return true;
    }

    private void recordUsage(String userId, String model, String operation, int points) {
        jdbc.update("INSERT INTO point_usage(user_id,operation,model,points) VALUES(?,?,?,?)",
                userId, operation, AiModel.fromId(model).getId(), points);
    }

    /**
     * 如有必要重置每日配额
     */
    @Transactional
    public void resetDailyQuotaIfNeeded(User user) {
        LocalDate today = LocalDate.now();
        LocalDate resetDate = user.getQuotaResetDate();
        SubscriptionTier tier = SubscriptionTier.fromCode(user.getSubscriptionTier());

        if (resetDate == null || !resetDate.equals(today) || user.getDailyQuota() == null || user.getDailyQuota() != tier.getDailyQuota()) {
            user.setDailyQuota(tier.getDailyQuota());
            user.setDailyQuotaUsed(0);
            user.setQuotaResetDate(today);
            baseMapper.updateById(user);
            log.info("Reset daily points for user {}: quota={}, used=0", user.getId(), tier.getDailyQuota());
        }
    }

    /**
     * 获取用户配额状态
     */
    public QuotaStatusDTO getQuotaStatus(String userId) {
        User user = baseMapper.selectById(userId);
        if (user == null) {
            throw new RuntimeException("用户不存在");
        }

        user = ensureSubscriptionValid(user);
        resetDailyQuotaIfNeeded(user);
        user = baseMapper.selectById(userId);

        SubscriptionTier tier = SubscriptionTier.fromCode(user.getSubscriptionTier());
        int remainingQuota = tier.isUnlimited() ? -1 : Math.max(0, user.getDailyQuota() - user.getDailyQuotaUsed());

        LocalDateTime endTime = user.getSubscriptionEndTime();
        Long remainingSeconds = endTime == null ? null : Math.max(0L, Duration.between(LocalDateTime.now(), endTime).getSeconds());
        int freeVisionTotal = tier == SubscriptionTier.FREE ? FREE_VISION_TRIAL_LIMIT : -1;
        int freeVisionUsed = user.getFreeVisionTrialUsed() == null ? 0 : user.getFreeVisionTrialUsed();
        int freeVisionRemaining = tier == SubscriptionTier.FREE
                ? Math.max(0, FREE_VISION_TRIAL_LIMIT - freeVisionUsed)
                : -1;
        int freeProTotal = tier != SubscriptionTier.PRO ? FREE_PRO_TRIAL_LIMIT : -1;
        int freeProUsed = user.getFreeProTrialUsed() == null ? 0 : user.getFreeProTrialUsed();
        int freeProRemaining = tier != SubscriptionTier.PRO
                ? Math.max(0, FREE_PRO_TRIAL_LIMIT - freeProUsed)
                : -1;

        return QuotaStatusDTO.builder()
                .tier(tier.getCode())
                .dailyQuota(user.getDailyQuota())
                .dailyQuotaUsed(user.getDailyQuotaUsed())
                .remainingQuota(remainingQuota)
                .isUnlimited(tier.isUnlimited())
                .resetDate(user.getQuotaResetDate())
                .availableModels(tier.getAllowedModels())
                .subscriptionEndTime(endTime)
                .subscriptionRemainingSeconds(remainingSeconds)
                .subscriptionExpired(false)
                .freeVisionTrialTotal(freeVisionTotal)
                .freeVisionTrialRemaining(freeVisionRemaining)
                .freeProTrialTotal(freeProTotal)
                .freeProTrialRemaining(freeProRemaining)
                .email(user.getEmail())
                .emailVerified(Boolean.TRUE.equals(user.getEmailVerified()))
                .build();
    }

    /**
     * 检查模型是否可用
     */
    public boolean isModelAvailable(String userId, String model) {
        User user = baseMapper.selectById(userId);
        if (user == null) {
            return false;
        }

        user = ensureSubscriptionValid(user);
        SubscriptionTier tier = SubscriptionTier.fromCode(user.getSubscriptionTier());
        return tier.isModelAllowed(model);
    }

    /**
     * 检查免费用户是否还有聊天截图识别体验次数（需先完成邮箱验证）
     */
    public boolean hasFreeVisionTrial(String userId) {
        User user = baseMapper.selectById(userId);
        if (user == null) {
            return false;
        }
        user = ensureSubscriptionValid(user);
        if (SubscriptionTier.fromCode(user.getSubscriptionTier()) != SubscriptionTier.FREE) {
            return false;
        }
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            return false;
        }
        int used = user.getFreeVisionTrialUsed() == null ? 0 : user.getFreeVisionTrialUsed();
        return used < FREE_VISION_TRIAL_LIMIT;
    }

    /**
     * 扣减 1 次免费聊天截图识别体验次数（需先完成邮箱验证）
     */
    @Transactional
    public boolean consumeFreeVisionTrial(String userId, String operation) {
        User user = baseMapper.selectOne(new QueryWrapper<User>().eq("id", userId).last("FOR UPDATE"));
        if (user == null) {
            throw new RuntimeException("用户不存在");
        }
        user = ensureSubscriptionValid(user);
        if (SubscriptionTier.fromCode(user.getSubscriptionTier()) != SubscriptionTier.FREE) {
            return false;
        }
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            return false;
        }
        int used = user.getFreeVisionTrialUsed() == null ? 0 : user.getFreeVisionTrialUsed();
        if (used >= FREE_VISION_TRIAL_LIMIT) {
            return false;
        }
        user.setFreeVisionTrialUsed(used + 1);
        baseMapper.updateById(user);
        recordUsage(userId, AiModel.QWEN3_VL_PLUS.getId(), operation, 0);
        recordTrialUsageEvent(userId, "trial_vision_used", operation);
        return true;
    }

    /**
     * 检查非 PRO 用户是否还有 PRO 专家军师免费体验次数（需先完成邮箱验证）
     */
    public boolean hasFreeProTrial(String userId) {
        User user = baseMapper.selectById(userId);
        if (user == null) {
            return false;
        }
        user = ensureSubscriptionValid(user);
        if (SubscriptionTier.fromCode(user.getSubscriptionTier()) == SubscriptionTier.PRO) {
            return false;
        }
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            return false;
        }
        int used = user.getFreeProTrialUsed() == null ? 0 : user.getFreeProTrialUsed();
        return used < FREE_PRO_TRIAL_LIMIT;
    }

    /**
     * 扣减 1 次 PRO 专家军师免费体验次数（不消耗每日点数，需先完成邮箱验证）
     */
    @Transactional
    public boolean consumeFreeProTrial(String userId, String operation) {
        User user = baseMapper.selectOne(new QueryWrapper<User>().eq("id", userId).last("FOR UPDATE"));
        if (user == null) {
            throw new RuntimeException("用户不存在");
        }
        user = ensureSubscriptionValid(user);
        if (SubscriptionTier.fromCode(user.getSubscriptionTier()) == SubscriptionTier.PRO) {
            return false;
        }
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            return false;
        }
        int used = user.getFreeProTrialUsed() == null ? 0 : user.getFreeProTrialUsed();
        if (used >= FREE_PRO_TRIAL_LIMIT) {
            return false;
        }
        user.setFreeProTrialUsed(used + 1);
        baseMapper.updateById(user);
        recordUsage(userId, AiModel.DOUBAO_SEED_2_PRO.getId(), "PRO专家体验-" + operation, 0);
        recordTrialUsageEvent(userId, "trial_pro_used", operation);
        return true;
    }

    private void recordTrialUsageEvent(String userId, String eventType, String detail) {
        if (trialFunnelEventMapper == null) {
            return;
        }
        try {
            trialFunnelEventMapper.insert(TrialFunnelEvent.builder()
                    .id(UUID.randomUUID().toString())
                    .userId(userId)
                    .eventType(eventType)
                    .detail(detail != null && detail.length() > 160 ? detail.substring(0, 160) : detail)
                    .createTime(LocalDateTime.now())
                    .build());
        } catch (Exception e) {
            log.warn("Failed to record trial usage funnel event ({}): {}", eventType, e.getMessage());
        }
    }

    /**
     * 获取用户订阅级别
     */
    public SubscriptionTier getUserTier(String userId) {
        User user = baseMapper.selectById(userId);
        if (user == null) {
            return SubscriptionTier.FREE;
        }
        user = ensureSubscriptionValid(user);
        return SubscriptionTier.fromCode(user.getSubscriptionTier());
    }

    /**
     * 升级订阅并设置到期时间（支付成功后调用）
     */
    @Transactional
    public QuotaStatusDTO upgradeSubscription(String userId, String targetTierCode, Integer durationMonths) {
        User user = baseMapper.selectById(userId);
        if (user == null) {
            throw new RuntimeException("用户不存在");
        }

        SubscriptionTier targetTier = SubscriptionTier.fromCode(targetTierCode);
        if (targetTier == SubscriptionTier.FREE) {
            throw new RuntimeException("升级目标必须是 lite 或 pro");
        }

        int months = (durationMonths == null || durationMonths < 1) ? DEFAULT_SUBSCRIPTION_MONTHS : durationMonths;
        LocalDateTime now = LocalDateTime.now();
        SubscriptionTier currentTier = SubscriptionTier.fromCode(user.getSubscriptionTier());
        LocalDateTime newEndTime = calculateNewSubscriptionEndTime(
                currentTier, user.getSubscriptionEndTime(), targetTier, months, now);

        user.setSubscriptionTier(targetTier.getCode());
        user.setSubscriptionEndTime(newEndTime);
        user.setDailyQuota(targetTier.getDailyQuota());
        user.setDailyQuotaUsed(0);
        user.setQuotaResetDate(LocalDate.now());
        baseMapper.updateById(user);

        log.info("Upgraded user {} from {} to {} until {}", userId, currentTier.getCode(), targetTier.getCode(), newEndTime);
        return getQuotaStatus(userId);
    }

    /**
     * 计算升级/续费后的新到期时间：
     * - 免费或已过期：从当前时间起 +months 个月
     * - 同级续费（Lite→Lite / Pro→Pro）：在原到期时间上顺延 +months 个月
     * - Lite 升级 Pro：原 Lite 剩余时长按套餐价格比（499/999）折算为 Pro 时长，与新购 months 个月叠加
     * - 有效期内 Pro 不允许降级购买 Lite
     */
    public static LocalDateTime calculateNewSubscriptionEndTime(
            SubscriptionTier currentTier,
            LocalDateTime currentEndTime,
            SubscriptionTier targetTier,
            int months,
            LocalDateTime now) {
        boolean hasActiveSubscription = currentEndTime != null && currentEndTime.isAfter(now);
        if (!hasActiveSubscription || currentTier == null || currentTier == SubscriptionTier.FREE) {
            return now.plusMonths(months);
        }
        if (currentTier == SubscriptionTier.PRO && targetTier == SubscriptionTier.LITE) {
            throw new IllegalArgumentException("当前已是有效期内的 PRO 会员，暂不支持降级为 Lite");
        }
        if (currentTier == SubscriptionTier.LITE && targetTier == SubscriptionTier.PRO) {
            long remainingSeconds = Duration.between(now, currentEndTime).getSeconds();
            long convertedProSeconds = Math.round(
                    (double) remainingSeconds * PaymentPlan.LITE.getAmountCents() / PaymentPlan.PRO.getAmountCents());
            return now.plusMonths(months).plusSeconds(convertedProSeconds);
        }
        return currentEndTime.plusMonths(months);
    }

    /**
     * 定时任务调用：降级全部已过期用户
     */
    @Transactional
    public int downgradeExpiredSubscriptions() {
        QueryWrapper<User> queryWrapper = new QueryWrapper<>();
        queryWrapper.in("subscription_tier", "lite", "pro")
                .isNotNull("subscription_end_time")
                .le("subscription_end_time", LocalDateTime.now());

        List<User> expiredUsers = baseMapper.selectList(queryWrapper);
        int affected = 0;
        for (User user : expiredUsers) {
            downgradeToFree(user);
            affected++;
        }
        return affected;
    }

    /**
     * 确保当前用户订阅有效，过期则立即降级
     */
    @Transactional
    public User ensureSubscriptionValid(User user) {
        if (user == null) {
            return null;
        }
        if (isSubscriptionExpired(user)) {
            downgradeToFree(user);
            return baseMapper.selectById(user.getId());
        }
        return user;
    }

    private boolean isSubscriptionExpired(User user) {
        SubscriptionTier tier = SubscriptionTier.fromCode(user.getSubscriptionTier());
        if (tier == SubscriptionTier.FREE) {
            return false;
        }
        return user.getSubscriptionEndTime() != null
                && !user.getSubscriptionEndTime().isAfter(LocalDateTime.now());
    }

    private void downgradeToFree(User user) {
        user.setSubscriptionTier(SubscriptionTier.FREE.getCode());
        user.setSubscriptionEndTime(null);
        user.setDailyQuota(SubscriptionTier.FREE.getDailyQuota());
        user.setDailyQuotaUsed(0);
        user.setQuotaResetDate(LocalDate.now());
        baseMapper.updateById(user);
        log.info("Subscription expired, downgraded user {} to free", user.getId());
    }
}
