-- V28: 深度优化特性：隐式改写学习日志、人物沟通攻略卡缓存、PRO 重要谈判模拟对练会话
ALTER TABLE person_profile
  ADD COLUMN guide_json TEXT NULL COMMENT '人物沟通攻略卡JSON（《和TA相处说明书》）',
  ADD COLUMN guide_updated_at DATETIME NULL COMMENT '人物沟通攻略卡更新时间';

CREATE TABLE IF NOT EXISTS user_style_edit_log (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  session_id VARCHAR(36) NULL,
  suggestion_id VARCHAR(36) NULL,
  original_content TEXT NOT NULL,
  edited_content TEXT NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_usel_user_time (user_id, create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户采用前手动改写AI建议的隐式风格学习日志';

CREATE TABLE IF NOT EXISTS roleplay_session (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  person_profile_id VARCHAR(36) NULL,
  scenario_title VARCHAR(120) NOT NULL,
  opponent_role VARCHAR(80) NOT NULL,
  opponent_persona TEXT NULL,
  user_goal VARCHAR(240) NOT NULL,
  difficulty VARCHAR(20) NOT NULL DEFAULT 'normal' COMMENT 'normal/hard',
  messages_json MEDIUMTEXT NULL COMMENT 'JSON数组：对练历史消息及实时教练提示',
  review_json TEXT NULL COMMENT 'JSON对象：对练结束后的情商复盘报告',
  turn_count INT NOT NULL DEFAULT 0,
  max_turns INT NOT NULL DEFAULT 5,
  status VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT 'active/completed',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rps_user_time (user_id, update_time),
  INDEX idx_rps_profile (person_profile_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PRO专属重要场景模拟对练会话';
