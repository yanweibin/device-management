-- 设备型号库：新增单位字段
-- 单位选项从字段库 equipment.quantity_unit 获取
ALTER TABLE equipment_model ADD COLUMN unit VARCHAR(50) NULL COMMENT '单位（如：台、套、个等）' AFTER spec;
