-- 新增设备件型字段定义
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('equipment', 'equipment.part_type', '件型', '设备的件型分类：标准件、易损件、关键件', 'select', 4, 1);

-- 新增设备件型选项（value 与 is_vulnerable 字段映射：0=标准件, 1=易损件, 2=关键件）
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled, is_default) VALUES
('equipment.part_type', '标准件', '0', 1, 1, 1),
('equipment.part_type', '易损件', '1', 2, 1, 0),
('equipment.part_type', '关键件', '2', 3, 1, 0);

-- 新增工艺位置字段定义
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('equipment', 'equipment.process_location', '工艺位置', '设备在水泥生产工艺线中的位置', 'select', 5, 1);

-- 新增工艺位置选项（扁平存储完整路径，前端按 "/" 拆分构建级联树）
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('equipment.process_location', '原料破碎', '原料破碎', 1, 1),
('equipment.process_location', '原料破碎/一级破碎', '原料破碎/一级破碎', 2, 1),
('equipment.process_location', '原料破碎/二级破碎', '原料破碎/二级破碎', 3, 1),
('equipment.process_location', '原料破碎/三级破碎', '原料破碎/三级破碎', 4, 1),
('equipment.process_location', '原料均化', '原料均化', 5, 1),
('equipment.process_location', '生料粉磨', '生料粉磨', 6, 1),
('equipment.process_location', '生料粉磨/立磨系统', '生料粉磨/立磨系统', 7, 1),
('equipment.process_location', '生料粉磨/球磨系统', '生料粉磨/球磨系统', 8, 1),
('equipment.process_location', '熟料煅烧', '熟料煅烧', 9, 1),
('equipment.process_location', '熟料煅烧/预热器', '熟料煅烧/预热器', 10, 1),
('equipment.process_location', '熟料煅烧/回转窑', '熟料煅烧/回转窑', 11, 1),
('equipment.process_location', '熟料煅烧/冷却机', '熟料煅烧/冷却机', 12, 1),
('equipment.process_location', '煤粉制备', '煤粉制备', 13, 1),
('equipment.process_location', '水泥粉磨', '水泥粉磨', 14, 1),
('equipment.process_location', '水泥粉磨/水泥磨', '水泥粉磨/水泥磨', 15, 1),
('equipment.process_location', '水泥粉磨/选粉机', '水泥粉磨/选粉机', 16, 1),
('equipment.process_location', '包装发运', '包装发运', 17, 1),
('equipment.process_location', '余热发电', '余热发电', 18, 1),
('equipment.process_location', '辅助设施', '辅助设施', 19, 1),
('equipment.process_location', '辅助设施/空压机站', '辅助设施/空压机站', 20, 1),
('equipment.process_location', '辅助设施/水泵房', '辅助设施/水泵房', 21, 1),
('equipment.process_location', '辅助设施/变电站', '辅助设施/变电站', 22, 1);
