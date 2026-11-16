-- =====================================================
-- 特种设备管理 - 储气罐管理模块建表
-- 主表 air_tank（储气罐设备台账）
-- 子表 air_tank_attachment（安全附件校验记录，一对多）
-- 同时预置 special_equipment 字段库模块/字段/选项值
-- =====================================================

-- 1. 储气罐设备台账
CREATE TABLE IF NOT EXISTS air_tank (
    id                              BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    device_no                       VARCHAR(50) NOT NULL COMMENT '设备编号',
    name                            VARCHAR(100) NOT NULL COMMENT '设备名称',
    category                        VARCHAR(50) NULL DEFAULT '储气罐' COMMENT '设备类别',
    model                           VARCHAR(100) NULL COMMENT '规格型号',
    design_pressure                 VARCHAR(50) NULL COMMENT '设计压力(MPa)',
    working_pressure                VARCHAR(50) NULL COMMENT '工作压力(MPa)',
    volume                          VARCHAR(50) NULL COMMENT '容积(m³)',
    design_temperature              VARCHAR(50) NULL COMMENT '设计温度(℃)',
    medium                          VARCHAR(50) NULL DEFAULT '空气' COMMENT '介质',
    manufacturer                    VARCHAR(200) NULL COMMENT '制造单位',
    factory_no                      VARCHAR(100) NULL COMMENT '出厂编号',
    manufacture_date                DATE NULL COMMENT '制造日期',
    put_into_use_date               DATE NULL COMMENT '投用日期',
    register_no                     VARCHAR(100) NULL COMMENT '使用登记证编号',
    register_date                   DATE NULL COMMENT '登记日期',
    install_location                VARCHAR(200) NULL COMMENT '安装位置',
    status                          VARCHAR(50) NULL COMMENT '使用状态，引用 special_equipment.tank_status',
    responsible_person              VARCHAR(50) NULL COMMENT '责任人',
    next_periodic_inspection_date   DATE NULL COMMENT '下次定期检验日期(本体)',
    remark                          TEXT NULL COMMENT '备注',
    created_at                      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at                      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_air_tank_device_no (device_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='储气罐设备台账';

-- 2. 安全附件校验记录（一对多，依附于储气罐）
CREATE TABLE IF NOT EXISTS air_tank_attachment (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    tank_id                 BIGINT NOT NULL COMMENT '关联 air_tank.id',
    attachment_type         VARCHAR(50) NULL COMMENT '附件类型，引用 special_equipment.attachment_type',
    attachment_no           VARCHAR(100) NULL COMMENT '附件编号/位号',
    spec                    VARCHAR(100) NULL COMMENT '规格型号',
    manufacturer            VARCHAR(200) NULL COMMENT '制造单位',
    calibration_unit        VARCHAR(200) NULL COMMENT '校验/检定单位',
    calibration_date        DATE NULL COMMENT '本次校验日期',
    calibration_cycle_months INT NULL COMMENT '校验周期(月)',
    next_calibration_date   DATE NULL COMMENT '下次校验日期(后端按周期自动算，可手动改)',
    calibration_result      VARCHAR(50) NULL COMMENT '校验结论，引用 special_equipment.calibration_result',
    certificate_no          VARCHAR(100) NULL COMMENT '证书编号',
    certificate_url         VARCHAR(500) NULL COMMENT '证书附件URL',
    remark                  TEXT NULL COMMENT '备注',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_air_tank_attachment_tank (tank_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='储气罐安全附件校验记录';

-- 3. 预置 special_equipment 字段库模块
INSERT IGNORE INTO field_module (code, name, description, sort_order, is_enabled, is_system) VALUES
('special_equipment', '特种设备管理', '储气罐等特种设备相关字段', 6, 1, 1);

-- 4. 预置字段定义
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.tank_status', '储气罐使用状态', '储气罐的在用/停用/报废状态', 'select', 1, 1),
('special_equipment', 'special_equipment.attachment_type', '安全附件类型', '安全阀、压力表等安全附件类型', 'select', 2, 1),
('special_equipment', 'special_equipment.calibration_result', '校验结论', '安全附件校验/检定结论', 'select', 3, 1);

-- 5. 预置选项值
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.tank_status', '在用', '在用', 1, 1),
('special_equipment.tank_status', '停用', '停用', 2, 1),
('special_equipment.tank_status', '报废', '报废', 3, 1),
('special_equipment.attachment_type', '安全阀', '安全阀', 1, 1),
('special_equipment.attachment_type', '压力表', '压力表', 2, 1),
('special_equipment.attachment_type', '温度计', '温度计', 3, 1),
('special_equipment.attachment_type', '爆破片', '爆破片', 4, 1),
('special_equipment.calibration_result', '合格', '合格', 1, 1),
('special_equipment.calibration_result', '不合格', '不合格', 2, 1),
('special_equipment.calibration_result', '维修', '维修', 3, 1),
('special_equipment.calibration_result', '报废', '报废', 4, 1);
