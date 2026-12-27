-- V27: 邮箱验证码领免费体验（2次PRO专家军师 + 2次截图识别）、设备/IP防复领与转化漏斗埋点
ALTER TABLE `user`
  ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否已通过邮箱验证码认证（用于解锁高成本免费体验）',
  ADD COLUMN email_verified_at DATETIME NULL COMMENT '邮箱验证通过时间',
  ADD COLUMN email_normalized VARCHAR(160) NULL COMMENT '归一化邮箱（小写去别名，防止+号重复领体验）',
  ADD COLUMN trial_claimed_device_id VARCHAR(64) NULL COMMENT '领取免费体验时的设备标识',
  ADD COLUMN trial_claimed_ip VARCHAR(64) NULL COMMENT '领取免费体验时的客户端IP',
  ADD UNIQUE INDEX uk_user_email_normalized (email_normalized),
  ADD INDEX idx_user_trial_device (trial_claimed_device_id),
  ADD INDEX idx_user_trial_ip (trial_claimed_ip);

CREATE TABLE IF NOT EXISTS email_verification_code (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  email VARCHAR(160) NOT NULL,
  email_normalized VARCHAR(160) NOT NULL,
  code VARCHAR(10) NOT NULL,
  purpose VARCHAR(32) NOT NULL DEFAULT 'trial_unlock',
  source VARCHAR(32) NULL,
  device_id VARCHAR(64) NULL,
  client_ip VARCHAR(64) NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  attempt_count INT NOT NULL DEFAULT 0,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_evc_user_time (user_id, create_time),
  INDEX idx_evc_email_time (email_normalized, create_time),
  INDEX idx_evc_ip_time (client_ip, create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='邮箱验证码发送与核销记录';

CREATE TABLE IF NOT EXISTS trial_funnel_event (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  event_type VARCHAR(40) NOT NULL COMMENT 'email_prompt_open/email_code_sent/email_verified/email_claim_blocked/trial_pro_used/trial_vision_used',
  trigger_source VARCHAR(32) NULL COMMENT 'pro_compare/screenshot/model_selector/workspace_banner',
  detail VARCHAR(160) NULL,
  device_id VARCHAR(64) NULL,
  client_ip VARCHAR(64) NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tfe_type_time (event_type, create_time),
  INDEX idx_tfe_user_type (user_id, event_type),
  INDEX idx_tfe_time (create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='绑邮箱领体验转化漏斗埋点事件';
