ALTER TABLE relationship_memory
  ADD COLUMN category VARCHAR(32) NOT NULL DEFAULT 'fact' COMMENT 'preference/taboo/promise/fact' AFTER content,
  ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'active' COMMENT 'active/done' AFTER category,
  ADD COLUMN source VARCHAR(16) NOT NULL DEFAULT 'manual' COMMENT 'manual/auto/extract' AFTER status,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD INDEX idx_memory_user_profile_status (user_id, profile_id, status);
