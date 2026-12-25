-- V25: 免费用户聊天截图识别体验次数 & 支付订单邮箱改为可选直通开通
ALTER TABLE `user`
  ADD COLUMN free_vision_trial_used INT NOT NULL DEFAULT 0 COMMENT '免费用户已使用的聊天截图识别体验次数';

ALTER TABLE manual_payment_order
  MODIFY COLUMN email VARCHAR(255) NOT NULL DEFAULT '' COMMENT '可选收件邮箱（核账后直通开通，邮箱仅作通知）';
