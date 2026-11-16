-- 移除通用设备台账（/equipment）的定期检验自动计算功能（该功能加错地方，实际需求针对储气罐特种设备台账）
-- 删除 equipment 表「上次定期检验日期」列
-- 注意：inspection_cycle_config 表必须保留（储气罐模块仍在使用，勿删）
ALTER TABLE equipment DROP COLUMN last_inspection_date;
