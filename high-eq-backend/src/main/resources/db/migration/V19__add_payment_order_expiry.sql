ALTER TABLE manual_payment_order
    ADD COLUMN expires_time DATETIME NULL AFTER status;

UPDATE manual_payment_order
SET expires_time = DATE_ADD(create_time, INTERVAL 30 MINUTE)
WHERE status = 'PENDING' AND expires_time IS NULL;

ALTER TABLE manual_payment_order
    ADD KEY idx_manual_payment_status_expires (status, expires_time);
