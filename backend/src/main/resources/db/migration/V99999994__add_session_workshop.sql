-- =====================================================
-- 使用时段新增使用部门字段（迁移自 crane_usage_record.workshop）
-- =====================================================

ALTER TABLE crane_usage_session
ADD COLUMN workshop VARCHAR(100) DEFAULT NULL COMMENT '使用部门';
