-- =====================================================
-- 特种设备管理 - 安全阀 / 压力表独立台账（模型重构）
-- 1. 新建 safety_valve（安全阀台账）、pressure_gauge（压力表台账）
-- 2. 迁移旧 air_tank_attachment 中的安全阀/压力表数据
-- 3. 废弃 air_tank_attachment 表
-- 4. 字段库：新增 attachment_status、删除 attachment_type
-- 关联关系：储气罐 1 — N 安全阀 / 压力表（tank_id 外键，可空=备用/未绑定）
-- =====================================================

-- 1. 安全阀台账
CREATE TABLE IF NOT EXISTS safety_valve (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    valve_no                VARCHAR(100) NOT NULL COMMENT '编号/位号',
    spec                    VARCHAR(100) NULL COMMENT '规格型号',
    nominal_diameter        VARCHAR(50) NULL COMMENT '公称通径 DN',
    set_pressure            VARCHAR(50) NULL COMMENT '整定压力(MPa)',
    manufacturer            VARCHAR(200) NULL COMMENT '制造单位',
    calibration_unit        VARCHAR(200) NULL COMMENT '校验/检定单位',
    calibration_date        DATE NULL COMMENT '本次校验日期',
    calibration_cycle_months INT NULL COMMENT '校验周期(月)',
    next_calibration_date   DATE NULL COMMENT '下次校验日期',
    calibration_result      VARCHAR(50) NULL COMMENT '校验结论',
    certificate_no          VARCHAR(100) NULL COMMENT '证书编号',
    certificate_url         VARCHAR(500) NULL COMMENT '证书附件URL',
    status                  VARCHAR(50) NULL DEFAULT '在用' COMMENT '使用状态，引用 special_equipment.attachment_status',
    tank_id                 BIGINT NULL COMMENT '绑定储气罐 air_tank.id',
    remark                  TEXT NULL COMMENT '备注',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_safety_valve_tank (tank_id),
    KEY idx_safety_valve_no (valve_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='安全阀台账';

-- 2. 压力表台账
CREATE TABLE IF NOT EXISTS pressure_gauge (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    gauge_no                VARCHAR(100) NOT NULL COMMENT '编号/位号',
    spec                    VARCHAR(100) NULL COMMENT '量程/规格型号',
    accuracy                VARCHAR(50) NULL COMMENT '精度等级',
    manufacturer            VARCHAR(200) NULL COMMENT '制造单位',
    calibration_unit        VARCHAR(200) NULL COMMENT '校验/检定单位',
    calibration_date        DATE NULL COMMENT '本次校验日期',
    calibration_cycle_months INT NULL COMMENT '校验周期(月)',
    next_calibration_date   DATE NULL COMMENT '下次校验日期',
    calibration_result      VARCHAR(50) NULL COMMENT '校验结论',
    certificate_no          VARCHAR(100) NULL COMMENT '证书编号',
    certificate_url         VARCHAR(500) NULL COMMENT '证书附件URL',
    status                  VARCHAR(50) NULL DEFAULT '在用' COMMENT '使用状态，引用 special_equipment.attachment_status',
    tank_id                 BIGINT NULL COMMENT '绑定储气罐 air_tank.id',
    remark                  TEXT NULL COMMENT '备注',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_pressure_gauge_tank (tank_id),
    KEY idx_pressure_gauge_no (gauge_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='压力表台账';

-- 3. 数据迁移（旧附件记录 → 新表，仅迁移安全阀/压力表）
INSERT INTO safety_valve
    (valve_no, spec, manufacturer, calibration_unit, calibration_date,
     calibration_cycle_months, next_calibration_date, calibration_result,
     certificate_no, certificate_url, status, tank_id, remark, created_at, updated_at)
SELECT attachment_no, spec, manufacturer, calibration_unit, calibration_date,
       calibration_cycle_months, next_calibration_date, calibration_result,
       certificate_no, certificate_url, '在用', tank_id, remark, created_at, updated_at
FROM air_tank_attachment
WHERE attachment_type = '安全阀';

INSERT INTO pressure_gauge
    (gauge_no, spec, manufacturer, calibration_unit, calibration_date,
     calibration_cycle_months, next_calibration_date, calibration_result,
     certificate_no, certificate_url, status, tank_id, remark, created_at, updated_at)
SELECT attachment_no, spec, manufacturer, calibration_unit, calibration_date,
       calibration_cycle_months, next_calibration_date, calibration_result,
       certificate_no, certificate_url, '在用', tank_id, remark, created_at, updated_at
FROM air_tank_attachment
WHERE attachment_type = '压力表';

-- 4. 废弃旧表
DROP TABLE IF EXISTS air_tank_attachment;

-- 5. 字段库：新增「安全附件使用状态」（安全阀/压力表共用）
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.attachment_status', '安全附件使用状态', '安全阀/压力表的使用状态', 'select', 4, 1);

INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.attachment_status', '在用', '在用', 1, 1),
('special_equipment.attachment_status', '备用', '备用', 2, 1),
('special_equipment.attachment_status', '停用', '停用', 3, 1),
('special_equipment.attachment_status', '报废', '报废', 4, 1);

-- 6. 字段库：删除不再使用的「安全附件类型」
DELETE FROM field_option WHERE field_code = 'special_equipment.attachment_type';
DELETE FROM field_definition WHERE code = 'special_equipment.attachment_type';
