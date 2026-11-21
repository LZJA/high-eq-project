ALTER TABLE manual_payment_order
    ADD COLUMN username VARCHAR(100) NULL AFTER user_id;

UPDATE manual_payment_order order_record
LEFT JOIN `user` user_record ON user_record.id = order_record.user_id
SET order_record.username = user_record.username
WHERE order_record.username IS NULL;
