-- =====================================================
-- 锅炉检验拆分为两个相互独立业务模块（方案B）
--   1. boiler_external_inspection 锅炉外部检验记录（运行状态/每年1次）
--   2. boiler_internal_inspection 锅炉内部检验记录（停炉状态/一般每2年）
--      水压试验作为内检的「检验性质」并入本表，不单独建表
--   3. boiler 台账拆出两组独立到期日（外检 / 内检）
--   4. 历史数据按 inspection_type 分流迁移
--   5. 字段库：special_equipment.boiler_internal_nature（内检性质）
--
-- 法规依据：TSG 11-2020《锅炉安全技术规程》9.5 + TSG G7002-2015
--   外检每年1次；内检一般每2年（首次投运后1年，成套/电站3~6年）；
--   水(耐)压试验为特殊/替代检验，无法内检时每3年。
-- 锅炉外管道定检（压力管道体系）本次暂不建表。
-- 旧表 boiler_inspection_record 保留兼容，服务层不再使用。
-- =====================================================

-- ---------- 1. 外部检验记录 ----------
CREATE TABLE IF NOT EXISTS boiler_external_inspection (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    boiler_id               BIGINT NOT NULL COMMENT '锅炉ID',
    inspection_date         DATE NULL COMMENT '检验日期（运行状态下）',
    conclusion              VARCHAR(50) NULL COMMENT '检验结论，引用 special_equipment.calibration_result',
    agency                  VARCHAR(200) NULL COMMENT '检验机构',
    report_no               VARCHAR(100) NULL COMMENT '检验报告编号',
    report_url              VARCHAR(500) NULL COMMENT '检验报告附件URL',
    inspection_cycle_months INT NULL DEFAULT 12 COMMENT '检验周期(月)，法规默认12',
    next_inspection_date    DATE NULL COMMENT '下次外检日期',
    defect                  TEXT NULL COMMENT '缺陷与整改情况',
    remark                  TEXT NULL COMMENT '备注',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_bei_boiler (boiler_id),
    KEY idx_bei_next (next_inspection_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='锅炉外部检验记录（每年1次，运行状态）';

-- ---------- 2. 内部检验记录（含水压试验性质） ----------
CREATE TABLE IF NOT EXISTS boiler_internal_inspection (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    boiler_id               BIGINT NOT NULL COMMENT '锅炉ID',
    inspection_nature       VARCHAR(50) NULL DEFAULT '内部检验' COMMENT '检验性质：内部检验/水压试验',
    inspection_date         DATE NULL COMMENT '检验日期（停炉状态下）',
    conclusion              VARCHAR(50) NULL COMMENT '检验结论，引用 special_equipment.calibration_result',
    agency                  VARCHAR(200) NULL COMMENT '检验机构',
    report_no               VARCHAR(100) NULL COMMENT '检验报告编号',
    report_url              VARCHAR(500) NULL COMMENT '检验报告附件URL',
    inspection_cycle_months INT NULL DEFAULT 24 COMMENT '检验周期(月)，内部检验默认24、水压试验默认36',
    next_inspection_date    DATE NULL COMMENT '下次内检日期',
    outage_start            DATE NULL COMMENT '停炉开始日期',
    outage_end              DATE NULL COMMENT '停炉结束日期',
    defect                  TEXT NULL COMMENT '缺陷与整改情况',
    remark                  TEXT NULL COMMENT '备注',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_bii_boiler (boiler_id),
    KEY idx_bii_next (next_inspection_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='锅炉内部检验记录（每2年，停炉状态；含内部检验/水压试验）';

-- ---------- 3. 台账拆出两组到期日（动态判列，幂等兼容 MySQL 8.0 各版本） ----------
SET @col_count = (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'boiler' AND COLUMN_NAME = 'next_internal_inspection_date');
SET @sql = IF(@col_count = 0,
    'ALTER TABLE boiler
        ADD COLUMN last_external_inspection_date DATE NULL COMMENT ''上次外部检验日期'' AFTER next_inspection_date,
        ADD COLUMN next_external_inspection_date DATE NULL COMMENT ''下次外部检验日期'' AFTER last_external_inspection_date,
        ADD COLUMN last_internal_inspection_date DATE NULL COMMENT ''上次内部检验日期'' AFTER next_external_inspection_date,
        ADD COLUMN next_internal_inspection_date DATE NULL COMMENT ''下次内部检验日期'' AFTER last_internal_inspection_date',
    'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------- 4. 历史数据分流迁移（幂等：仅在新表为空时迁入） ----------
INSERT INTO boiler_external_inspection
    (boiler_id, inspection_date, conclusion, agency, report_no, report_url,
     inspection_cycle_months, next_inspection_date, remark, created_at, updated_at)
SELECT r.boiler_id, r.inspection_date, r.conclusion, r.agency, r.report_no, r.report_url,
       COALESCE(r.inspection_cycle_months, 12), r.next_inspection_date, r.remark, r.created_at, r.updated_at
FROM boiler_inspection_record r
WHERE r.inspection_type = '外部检验'
  AND NOT EXISTS (SELECT 1 FROM boiler_external_inspection e WHERE e.boiler_id = r.boiler_id AND e.inspection_date <=> r.inspection_date AND e.report_no <=> r.report_no);

INSERT INTO boiler_internal_inspection
    (boiler_id, inspection_nature, inspection_date, conclusion, agency, report_no, report_url,
     inspection_cycle_months, next_inspection_date, remark, created_at, updated_at)
SELECT r.boiler_id,
       CASE WHEN r.inspection_type = '水压试验' THEN '水压试验' ELSE '内部检验' END,
       r.inspection_date, r.conclusion, r.agency, r.report_no, r.report_url,
       COALESCE(r.inspection_cycle_months, CASE WHEN r.inspection_type = '水压试验' THEN 36 ELSE 24 END),
       r.next_inspection_date, r.remark, r.created_at, r.updated_at
FROM boiler_inspection_record r
WHERE r.inspection_type IN ('内部检验', '水压试验')
  AND NOT EXISTS (SELECT 1 FROM boiler_internal_inspection i WHERE i.boiler_id = r.boiler_id AND i.inspection_date <=> r.inspection_date AND i.report_no <=> r.report_no);

-- 回写台账两组到期日（取各自模块最新一条）
UPDATE boiler b
SET last_external_inspection_date = (
        SELECT e.inspection_date FROM boiler_external_inspection e WHERE e.boiler_id = b.id ORDER BY e.inspection_date DESC, e.id DESC LIMIT 1),
    next_external_inspection_date = (
        SELECT e.next_inspection_date FROM boiler_external_inspection e WHERE e.boiler_id = b.id ORDER BY e.inspection_date DESC, e.id DESC LIMIT 1),
    last_internal_inspection_date = (
        SELECT i.inspection_date FROM boiler_internal_inspection i WHERE i.boiler_id = b.id ORDER BY i.inspection_date DESC, i.id DESC LIMIT 1),
    next_internal_inspection_date = (
        SELECT i.next_inspection_date FROM boiler_internal_inspection i WHERE i.boiler_id = b.id ORDER BY i.inspection_date DESC, i.id DESC LIMIT 1);

-- ---------- 5. 字段库：内检性质 ----------
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.boiler_internal_nature', '锅炉内检性质', '内部检验/水压试验', 'select', 7, 1);

INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.boiler_internal_nature', '内部检验', '内部检验', 1, 1),
('special_equipment.boiler_internal_nature', '水压试验', '水压试验', 2, 1);
