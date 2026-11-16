-- 添加 equipment_id 字段，建立检修记录与设备的关联
ALTER TABLE overhaul_item ADD COLUMN equipment_id BIGINT DEFAULT NULL COMMENT '关联设备ID' AFTER device_name;
ALTER TABLE overhaul_item ADD INDEX idx_equipment_id (equipment_id);

-- 回填：按设备名称匹配现有记录
UPDATE overhaul_item oi
INNER JOIN equipment e ON e.name = oi.device_name
SET oi.equipment_id = e.id
WHERE oi.equipment_id IS NULL AND oi.device_name IS NOT NULL AND oi.device_name != '';
