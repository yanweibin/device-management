-- 抢修记录配件明细：拆分配件型号与规格为两个独立字段
ALTER TABLE emergency_repair_part
    ADD COLUMN IF NOT EXISTS part_spec VARCHAR(500) NULL COMMENT '规格描述' AFTER part_model;
