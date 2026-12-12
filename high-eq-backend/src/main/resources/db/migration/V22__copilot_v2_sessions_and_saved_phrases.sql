-- HighEQ v2.0: 统一沟通副驾会话扩展 + 个人单条话术素材库

ALTER TABLE reply_chat_session
  MODIFY COLUMN history_id VARCHAR(64) NULL,
  MODIFY COLUMN source_suggestion_id VARCHAR(64) NULL,
  ADD COLUMN person_profile_id VARCHAR(64) NULL COMMENT '关联人物档案ID' AFTER user_id,
  ADD COLUMN title VARCHAR(100) NULL COMMENT '会话自定义标题' AFTER person_profile_id,
  ADD COLUMN mode VARCHAR(20) NOT NULL DEFAULT 'reply' COMMENT 'reply/rewrite' AFTER title,
  ADD COLUMN latest_insight_json TEXT NULL COMMENT '最新一轮潜台词与情绪诊断 JSON' AFTER session_summary,
  ADD INDEX idx_reply_chat_session_profile (user_id, person_profile_id);

CREATE TABLE IF NOT EXISTS saved_phrase (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  source_suggestion_id VARCHAR(64) NULL,
  content TEXT NOT NULL,
  reason TEXT NULL,
  style_label VARCHAR(32) NULL,
  scene_tag VARCHAR(32) NULL,
  role_background VARCHAR(255) NULL,
  is_pinned TINYINT NOT NULL DEFAULT 0,
  create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_saved_phrase_user_pin (user_id, is_pinned, update_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='个人单条高情商话术素材库';
