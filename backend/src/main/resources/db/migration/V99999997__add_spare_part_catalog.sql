-- 备件目录模块
-- V99999997

CREATE TABLE IF NOT EXISTS spare_part (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL COMMENT '备件编码 SP-年月日-序号',
    name VARCHAR(200) NOT NULL COMMENT '备件名称',
    category VARCHAR(50) DEFAULT NULL COMMENT '分类（字段库 spare_part.category）',
    spec VARCHAR(200) DEFAULT NULL COMMENT '规格型号',
    model VARCHAR(100) DEFAULT NULL COMMENT '型号',
    unit VARCHAR(20) DEFAULT NULL COMMENT '单位',
    drawing_no VARCHAR(50) DEFAULT NULL COMMENT '图号',
    material VARCHAR(50) DEFAULT NULL COMMENT '材质',
    applicable_equipment VARCHAR(200) DEFAULT NULL COMMENT '适用设备类型',
    remark VARCHAR(500) DEFAULT NULL COMMENT '备注',
    deleted TINYINT NOT NULL DEFAULT 0 COMMENT '逻辑删除',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_code (code),
    KEY idx_category (category),
    KEY idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='备件目录';

-- overhaul_spare_part 新增 spare_part_id 关联备件目录
ALTER TABLE overhaul_spare_part
    ADD COLUMN spare_part_id BIGINT DEFAULT NULL COMMENT '关联备件目录ID' AFTER item_id;

-- emergency_repair_part 新增 spare_part_id 关联备件目录
ALTER TABLE emergency_repair_part
    ADD COLUMN spare_part_id BIGINT DEFAULT NULL COMMENT '关联备件目录ID' AFTER repair_id;

-- 初始化备件分类字段选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('spare_part.category', '机械备件', '机械备件', 1, 1),
('spare_part.category', '电气备件', '电气备件', 2, 1),
('spare_part.category', '液压备件', '液压备件', 3, 1),
('spare_part.category', '气动备件', '气动备件', 4, 1),
('spare_part.category', '密封件', '密封件', 5, 1),
('spare_part.category', '轴承', '轴承', 6, 1),
('spare_part.category', '紧固件', '紧固件', 7, 1),
('spare_part.category', '传动件', '传动件', 8, 1),
('spare_part.category', '管道管件', '管道管件', 9, 1),
('spare_part.category', '仪表仪器', '仪表仪器', 10, 1),
('spare_part.category', '其他', '其他', 99, 1);
