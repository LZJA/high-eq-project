-- V26: 非 PRO 用户赠送 2 次 PRO 专家军师模型免费体验次数
ALTER TABLE `user`
  ADD COLUMN free_pro_trial_used INT NOT NULL DEFAULT 0 COMMENT '非PRO用户已使用的PRO专家军师体验次数';
