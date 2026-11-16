-- 检修项目新增子设备/配件清单（JSON 字符串存储）
ALTER TABLE overhaul_item ADD COLUMN sub_items TEXT COMMENT '子设备/配件清单 JSON';
