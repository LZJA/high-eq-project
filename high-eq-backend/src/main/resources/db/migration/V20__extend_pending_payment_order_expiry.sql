UPDATE manual_payment_order
SET expires_time = DATE_ADD(create_time, INTERVAL 24 HOUR)
WHERE status = 'PENDING'
  AND (expires_time IS NULL OR expires_time < DATE_ADD(create_time, INTERVAL 24 HOUR));
