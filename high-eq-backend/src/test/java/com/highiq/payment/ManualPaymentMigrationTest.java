package com.highiq.payment;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

class ManualPaymentMigrationTest {

    @Test
    void definesPaymentOrderAndRedemptionTables() throws IOException {
        try (var input = getClass().getResourceAsStream("/db/migration/V11__create_manual_payment_tables.sql")) {
            assertThat(input).isNotNull();
            String sql = new String(input.readAllBytes(), StandardCharsets.UTF_8);

            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS manual_payment_order");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS activation_code");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS activation_code_redemption");
            assertThat(sql).contains("UNIQUE KEY uk_manual_payment_order_no");
            assertThat(sql).contains("UNIQUE KEY uk_activation_code_hash");
        }
    }

    @Test
    void definesPaymentOrderExpiryMigration() throws IOException {
        try (var input = getClass().getResourceAsStream("/db/migration/V19__add_payment_order_expiry.sql")) {
            assertThat(input).isNotNull();
            String sql = new String(input.readAllBytes(), StandardCharsets.UTF_8);

            assertThat(sql).contains("ADD COLUMN expires_time DATETIME NULL");
            assertThat(sql).contains("SET expires_time = DATE_ADD(create_time, INTERVAL 30 MINUTE)");
            assertThat(sql).contains("ADD KEY idx_manual_payment_status_expires");
        }
    }

    @Test
    void extendsPendingPaymentExpiryToOneDay() throws IOException {
        try (var input = getClass().getResourceAsStream("/db/migration/V20__extend_pending_payment_order_expiry.sql")) {
            assertThat(input).isNotNull();
            String sql = new String(input.readAllBytes(), StandardCharsets.UTF_8);

            assertThat(sql).contains("SET expires_time = DATE_ADD(create_time, INTERVAL 24 HOUR)");
            assertThat(sql).contains("WHERE status = 'PENDING'");
        }
    }

    @Test
    void addsAndBackfillsPaymentOrderUsername() throws IOException {
        try (var input = getClass().getResourceAsStream("/db/migration/V21__add_payment_order_username.sql")) {
            assertThat(input).isNotNull();
            String sql = new String(input.readAllBytes(), StandardCharsets.UTF_8);

            assertThat(sql).contains("ADD COLUMN username VARCHAR(100) NULL");
            assertThat(sql).contains("LEFT JOIN `user` user_record");
            assertThat(sql).contains("SET order_record.username = user_record.username");
        }
    }
}
