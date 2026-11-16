-- 抢修记录模块字段调整：移除型号/人员/严重程度，新增子设备关联

-- 1. 移除不再使用的字段
ALTER TABLE emergency_repair DROP COLUMN IF EXISTS model_id;
ALTER TABLE emergency_repair DROP COLUMN IF EXISTS repair_personnel;
ALTER TABLE emergency_repair DROP COLUMN IF EXISTS severity;

-- 2. 配件明细增加关联子设备字段
ALTER TABLE emergency_repair_part
    ADD COLUMN IF NOT EXISTS sub_equipment_id BIGINT NULL COMMENT '配件来源子设备ID',
    ADD KEY IF NOT EXISTS idx_sub_equipment_id (sub_equipment_id);

-- 3. 抢修记录与子设备关联表
CREATE TABLE IF NOT EXISTS emergency_repair_sub_equipment (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    repair_id BIGINT NOT NULL COMMENT '抢修记录ID',
    equipment_id BIGINT NOT NULL COMMENT '子设备ID',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    KEY idx_repair_id (repair_id),
    KEY idx_equipment_id (equipment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='抢修记录关联子设备';
