-- =====================================================
-- 重构：检查台账「一条测量记录 = 同一检修批次 + 同一风机」
-- 将原扁平单表 inspection_record（一行一个测点）
-- 拆分为主表 inspection_record（一条记录）+ 明细表 inspection_record_point（测点）
-- 并迁移已有数据
-- =====================================================

-- 1. 旧扁平表改名备份
RENAME TABLE inspection_record TO inspection_record_flat;

-- 2. 新建测量记录主表（表头信息）
CREATE TABLE inspection_record (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    check_item_type VARCHAR(50) NOT NULL DEFAULT '叶轮厚度测量' COMMENT '检查项类型',
    batch_name VARCHAR(100) NULL COMMENT '检修批次，如 2022春节检修',
    equipment_name VARCHAR(100) NOT NULL COMMENT '风机/设备名称',
    inspect_date DATE NULL COMMENT '检测日期',
    inspector VARCHAR(50) NULL COMMENT '检测人',
    reviewer VARCHAR(50) NULL COMMENT '审阅人',
    remark VARCHAR(500) NULL COMMENT '备注',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_check_item_type (check_item_type),
    KEY idx_batch_name (batch_name),
    KEY idx_equipment_name (equipment_name),
    KEY idx_inspect_date (inspect_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备检查测量记录（主表，一条记录=批次+风机）';

-- 3. 新建测点明细表（子表）
CREATE TABLE inspection_record_point (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    record_id BIGINT NOT NULL COMMENT '所属测量记录ID',
    part VARCHAR(50) NULL COMMENT '部位: 叶片/蜗壳/衬板/中盘/左板/右板',
    position_no VARCHAR(50) NULL COMMENT '位置编号: 叶片1~13/蜗壳/中盘',
    measure_point VARCHAR(50) NULL COMMENT '测点: 测点1/测点2/测点3 或 位置名',
    material VARCHAR(100) NULL COMMENT '材质',
    standard_value DECIMAL(6,2) NULL COMMENT '标准值 mm',
    actual_value DECIMAL(6,2) NULL COMMENT '实测值 mm',
    wear_value DECIMAL(6,2) NULL COMMENT '磨损量 mm = 标准值 - 实测值',
    is_qualified TINYINT NULL COMMENT '是否合格: 1合格/0不合格',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_record_id (record_id),
    KEY idx_part (part),
    KEY idx_is_qualified (is_qualified)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备检查测点明细（子表）';

-- 4. 迁移主表：按(检查项+批次+风机+日期+检测人+审阅人+备注)分组，每组一条记录
INSERT INTO inspection_record (check_item_type, batch_name, equipment_name, inspect_date, inspector, reviewer, remark, created_at, updated_at)
SELECT check_item_type, batch_name, equipment_name, inspect_date, inspector, reviewer, remark, MIN(created_at), MAX(updated_at)
FROM inspection_record_flat
GROUP BY check_item_type, batch_name, equipment_name, inspect_date, inspector, reviewer, remark;

-- 5. 迁移测点明细：按分组键关联回主表 id
INSERT INTO inspection_record_point (record_id, part, position_no, measure_point, material, standard_value, actual_value, wear_value, is_qualified, created_at, updated_at)
SELECT r.id, f.part, f.position_no, f.measure_point, f.material, f.standard_value, f.actual_value, f.wear_value, f.is_qualified, f.created_at, f.updated_at
FROM inspection_record_flat f
JOIN inspection_record r
  ON r.check_item_type <=> f.check_item_type
 AND r.batch_name <=> f.batch_name
 AND r.equipment_name = f.equipment_name
 AND r.inspect_date <=> f.inspect_date
 AND r.inspector <=> f.inspector
 AND r.reviewer <=> f.reviewer
 AND r.remark <=> f.remark;

-- 6. 删除旧扁平表
DROP TABLE inspection_record_flat;
