-- 合同明细增加备注字段（项目内容列后的明细级备注）
-- 可空，兼容已有明细数据
ALTER TABLE contract_item
    ADD COLUMN remark VARCHAR(500) NULL COMMENT '明细备注' AFTER project_content;
