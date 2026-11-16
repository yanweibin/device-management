-- =====================================================
-- 设备检查台账模块 + 五大风机叶轮厚度测量
-- =====================================================

-- 检查测量明细表（扁平单表，一行一个测点）
CREATE TABLE IF NOT EXISTS inspection_record (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    check_item_type VARCHAR(50) NOT NULL DEFAULT '叶轮厚度测量' COMMENT '检查项类型',
    batch_name VARCHAR(100) NULL COMMENT '检修批次，如 2022春节检修',
    equipment_name VARCHAR(100) NOT NULL COMMENT '风机/设备名称',
    part VARCHAR(50) NULL COMMENT '部位: 叶片/蜗壳/衬板/中盘/左板/右板',
    position_no VARCHAR(50) NULL COMMENT '位置编号: 叶片1~13/蜗壳/中盘',
    measure_point VARCHAR(50) NULL COMMENT '测点: 测点1/测点2/测点3 或 位置名',
    material VARCHAR(100) NULL COMMENT '材质',
    standard_value DECIMAL(6,2) NULL COMMENT '标准值 mm',
    actual_value DECIMAL(6,2) NULL COMMENT '实测值 mm',
    wear_value DECIMAL(6,2) NULL COMMENT '磨损量 mm = 标准值 - 实测值',
    is_qualified TINYINT NULL COMMENT '是否合格: 1合格/0不合格',
    inspect_date DATE NULL COMMENT '检测日期',
    inspector VARCHAR(50) NULL COMMENT '检测人',
    reviewer VARCHAR(50) NULL COMMENT '审阅人',
    remark VARCHAR(500) NULL COMMENT '备注',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_check_item_type (check_item_type),
    KEY idx_batch_name (batch_name),
    KEY idx_equipment_name (equipment_name),
    KEY idx_part (part),
    KEY idx_inspect_date (inspect_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备检查测量明细（台账）';

-- 标准值配置表（对应原 Excel「备用」标准值库）
CREATE TABLE IF NOT EXISTS inspection_standard (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    equipment_name VARCHAR(100) NOT NULL COMMENT '风机/设备名称',
    part VARCHAR(50) NOT NULL COMMENT '部位: 叶片/蜗壳/衬板/中盘',
    material VARCHAR(100) NULL COMMENT '材质',
    standard_value DECIMAL(6,2) NOT NULL COMMENT '标准值 mm',
    qualified_threshold DECIMAL(5,2) NOT NULL DEFAULT 30.00 COMMENT '不合格阈值(%)，磨损量>标准值×阈值判不合格',
    remark VARCHAR(500) NULL COMMENT '备注',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_eq_part (equipment_name, part),
    KEY idx_equipment_name (equipment_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='检查标准值配置';

-- 初始化五大风机标准值（源自「备用」标准值库）
INSERT INTO inspection_standard (equipment_name, part, material, standard_value, qualified_threshold) VALUES
('高温风机', '叶片', 'STRENX7700E（等同国产700MPa高强钢）', 12.00, 30.00),
('高温风机', '蜗壳', NULL, 10.00, 30.00),
('高温风机', '耐磨复合衬板', '耐磨板', 9.00, 30.00),
('生料循环风机', '叶片', 'STRENX7700E（等同国产700MPa高强钢）', 15.00, 30.00),
('生料循环风机', '蜗壳', NULL, 10.00, 30.00),
('生料循环风机', '耐磨复合衬板', '耐磨板', 9.00, 30.00),
('煤磨排风机', '叶片', 'STRENX7700E（等同国产700MPa高强钢）', 8.00, 30.00),
('煤磨排风机', '蜗壳', NULL, 10.00, 30.00),
('窑头排风机', '叶片', 'STRENX7700E（等同国产700MPa高强钢）', 12.00, 30.00),
('窑头排风机', '蜗壳', 'Q345', 10.00, 30.00),
('窑头排风机', '衬板', '耐磨板', 6.00, 30.00),
('窑尾排风机', '叶片', 'STRENX7700E（等同国产700MPa高强钢）', 6.00, 30.00),
('窑尾排风机', '蜗壳', 'Q345', 8.00, 30.00);
