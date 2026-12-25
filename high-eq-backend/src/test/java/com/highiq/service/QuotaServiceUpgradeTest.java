package com.highiq.service;

import com.highiq.enums.SubscriptionTier;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class QuotaServiceUpgradeTest {

    @Test
    void convertsRemainingLiteDurationProportionallyWhenUpgradingToPro() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 25, 12, 0, 0);
        LocalDateTime liteEnd = now.plusDays(30);

        LocalDateTime result = QuotaService.calculateNewSubscriptionEndTime(
                SubscriptionTier.LITE, liteEnd, SubscriptionTier.PRO, 1, now);

        long expectedConvertedSeconds = Math.round(Duration.between(now, liteEnd).getSeconds() * 499.0 / 999.0);
        assertThat(result).isEqualTo(now.plusMonths(1).plusSeconds(expectedConvertedSeconds));
        // 30 days of Lite converts to ~15 days of Pro (14.985 days)
        assertThat(Duration.between(now.plusMonths(1), result).toHours()).isEqualTo(359);
    }

    @Test
    void extendsSameTierSubscriptionOneToOne() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 25, 12, 0, 0);
        LocalDateTime currentEnd = now.plusDays(20);

        LocalDateTime liteRenew = QuotaService.calculateNewSubscriptionEndTime(
                SubscriptionTier.LITE, currentEnd, SubscriptionTier.LITE, 1, now);
        LocalDateTime proRenew = QuotaService.calculateNewSubscriptionEndTime(
                SubscriptionTier.PRO, currentEnd, SubscriptionTier.PRO, 1, now);

        assertThat(liteRenew).isEqualTo(currentEnd.plusMonths(1));
        assertThat(proRenew).isEqualTo(currentEnd.plusMonths(1));
    }

    @Test
    void startsFromNowWhenFreeOrExpired() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 25, 12, 0, 0);

        assertThat(QuotaService.calculateNewSubscriptionEndTime(
                SubscriptionTier.FREE, null, SubscriptionTier.PRO, 1, now))
                .isEqualTo(now.plusMonths(1));

        assertThat(QuotaService.calculateNewSubscriptionEndTime(
                SubscriptionTier.LITE, now.minusDays(2), SubscriptionTier.PRO, 1, now))
                .isEqualTo(now.plusMonths(1));
    }

    @Test
    void rejectsDowngradingActiveProToLite() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 25, 12, 0, 0);

        assertThatThrownBy(() -> QuotaService.calculateNewSubscriptionEndTime(
                SubscriptionTier.PRO, now.plusDays(10), SubscriptionTier.LITE, 1, now))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("PRO");
    }
}
