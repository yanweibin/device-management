-- 配件来源双模式：型号库 / 自定义
ALTER TABLE emergency_repair_part
    ADD COLUMN IF NOT EXISTS part_source_type VARCHAR(20) NOT NULL DEFAULT 'custom' COMMENT '配件来源类型: model_library(从型号库)/custom(自定义)' AFTER sub_equipment_id;

-- 将已有通过子设备关联的配件标记为型号库来源
UPDATE emergency_repair_part SET part_source_type = 'model_library' WHERE sub_equipment_id IS NOT NULL;
