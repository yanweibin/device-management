-- =====================================================
-- 特种设备管理 - 锅炉管理
-- 1. boiler（锅炉台账，基本信息登记）
-- 2. boiler_inspection_record（定期检验记录，一对多）
-- 3. 字段库：special_equipment.boiler_type（锅炉类型）、
--            special_equipment.boiler_inspection_type（检验类型）
-- 状态复用 special_equipment.tank_status（在用/停用/报废）
-- 检验结论复用 special_equipment.calibration_result（合格/不合格/维修/报废）
-- =====================================================

-- 1. 锅炉台账
CREATE TABLE IF NOT EXISTS boiler (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    device_no               VARCHAR(100) NOT NULL COMMENT '设备编号',
    name                    VARCHAR(200) NULL COMMENT '设备名称',
    boiler_type             VARCHAR(50) NULL COMMENT '锅炉类型：水泥窑AQC余热锅炉/水泥窑SP卧式余热锅炉',
    product_no              VARCHAR(100) NULL COMMENT '产品编号',
    model                   VARCHAR(100) NULL COMMENT '规格型号',
    manufacturer            VARCHAR(200) NULL COMMENT '制造单位',
    manufacture_date        DATE NULL COMMENT '制造日期',
    rated_evaporation       VARCHAR(50) NULL COMMENT '额定蒸发量(t/h)',
    rated_pressure          VARCHAR(50) NULL COMMENT '额定蒸汽压力(MPa)',
    rated_temperature       VARCHAR(50) NULL COMMENT '额定蒸汽温度(℃)',
    register_no             VARCHAR(100) NULL COMMENT '使用登记证编号',
    register_date           DATE NULL COMMENT '登记日期',
    install_location        VARCHAR(200) NULL COMMENT '安装位置',
    status                  VARCHAR(50) NULL DEFAULT '在用' COMMENT '使用状态，引用 special_equipment.tank_status',
    responsible_person      VARCHAR(50) NULL COMMENT '责任人',
    last_inspection_date    DATE NULL COMMENT '上次定期检验日期',
    next_inspection_date    DATE NULL COMMENT '下次定期检验日期',
    remark                  TEXT NULL COMMENT '备注',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_boiler_no (device_no),
    KEY idx_boiler_type (boiler_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='锅炉台账';

-- 2. 锅炉定期检验记录
CREATE TABLE IF NOT EXISTS boiler_inspection_record (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    boiler_id               BIGINT NOT NULL COMMENT '锅炉ID',
    inspection_date         DATE NULL COMMENT '检验日期',
    inspection_type         VARCHAR(50) NULL COMMENT '检验类型：外部检验/内部检验/水压试验',
    conclusion              VARCHAR(50) NULL COMMENT '检验结论，引用 special_equipment.calibration_result',
    agency                  VARCHAR(200) NULL COMMENT '检验机构',
    report_no               VARCHAR(100) NULL COMMENT '检验报告编号',
    report_url              VARCHAR(500) NULL COMMENT '检验报告附件URL',
    inspection_cycle_months INT NULL COMMENT '下次检验周期(月)',
    next_inspection_date    DATE NULL COMMENT '下次检验日期',
    remark                  TEXT NULL COMMENT '备注',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_boiler_record_boiler (boiler_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='锅炉定期检验记录';

-- 3. 字段库：锅炉类型
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.boiler_type', '锅炉类型', '水泥窑余热锅炉类型', 'select', 5, 1);

INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.boiler_type', '水泥窑AQC余热锅炉', '水泥窑AQC余热锅炉', 1, 1),
('special_equipment.boiler_type', '水泥窑SP卧式余热锅炉', '水泥窑SP卧式余热锅炉', 2, 1);

-- 4. 字段库：锅炉检验类型
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.boiler_inspection_type', '锅炉检验类型', '外部检验/内部检验/水压试验', 'select', 6, 1);

INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.boiler_inspection_type', '外部检验', '外部检验', 1, 1),
('special_equipment.boiler_inspection_type', '内部检验', '内部检验', 2, 1),
('special_equipment.boiler_inspection_type', '水压试验', '水压试验', 3, 1);
