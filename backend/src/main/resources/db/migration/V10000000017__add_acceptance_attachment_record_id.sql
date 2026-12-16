-- =====================================================
-- 独立验收单（acceptance_record）支持上传 PDF 附件
--
-- 附件表复用 acceptance_attachment，用新增的 record_id 区分来源：
--   item_id 非空 + file_path = uploads/acceptance/...       → 检修项目验收单（既有）
--   record_id 非空 + file_path = uploads/acceptance-record/ → 独立验收单（本次新增）
-- 因此 item_id / plan_id 需放开 NOT NULL 约束（独立验收单无检修项目）。
-- =====================================================

ALTER TABLE acceptance_attachment
    MODIFY COLUMN item_id BIGINT NULL COMMENT '检修项目ID（独立验收单附件为 NULL）',
    MODIFY COLUMN plan_id BIGINT NULL COMMENT '检修计划ID（独立验收单附件为 NULL）',
    ADD COLUMN record_id BIGINT NULL COMMENT '独立验收单ID（acceptance_record.id）' AFTER item_id;

CREATE INDEX idx_record ON acceptance_attachment (record_id);
