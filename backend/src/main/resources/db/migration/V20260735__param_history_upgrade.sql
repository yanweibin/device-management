-- ============================================================
-- V20260735__param_history_upgrade.sql
-- 升级 equipment_param_history 表，支持通用设备参数版本历史
-- Phase 4 进阶功能：记录参数快照（含设计值、上下限、单位等）
-- ============================================================

-- 若表不存在则创建
CREATE TABLE IF NOT EXISTS equipment_param_history (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    equipment_id BIGINT       DEFAULT NULL COMMENT '设备ID（旧字段，兼容已有数据）',
    owner_type   VARCHAR(20)  DEFAULT 'generic_equipment' COMMENT '所属类型: equipment / generic_equipment',
    owner_id     BIGINT       DEFAULT NULL COMMENT '所属ID',
    param_key    VARCHAR(200) DEFAULT NULL COMMENT '参数键名',
    old_value    VARCHAR(500) DEFAULT NULL COMMENT '旧值',
    new_value    VARCHAR(500) DEFAULT NULL COMMENT '新值',
    param_value  VARCHAR(500) DEFAULT NULL COMMENT '参数值快照（当前值）',
    design_value VARCHAR(500) DEFAULT NULL COMMENT '设计值快照',
    upper_limit  DECIMAL(20,6) DEFAULT NULL COMMENT '报警上限快照',
    lower_limit  DECIMAL(20,6) DEFAULT NULL COMMENT '报警下限快照',
    unit         VARCHAR(50)   DEFAULT NULL COMMENT '单位快照',
    param_type   VARCHAR(30)   DEFAULT NULL COMMENT '参数类型快照',
    is_critical  TINYINT(1)    DEFAULT NULL COMMENT '是否关键参数快照',
    changed_by   VARCHAR(100)  DEFAULT NULL COMMENT '变更人',
    changed_at   DATETIME      DEFAULT CURRENT_TIMESTAMP COMMENT '变更时间',
    remark       VARCHAR(500)  DEFAULT NULL COMMENT '备注',

    INDEX idx_owner (owner_type, owner_id),
    INDEX idx_equipment_id (equipment_id),
    INDEX idx_changed_at (changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备参数变更历史';

-- 如果表已存在但缺少新列，则追加
-- 使用存储过程安全地逐列添加（忽略已存在的列）

-- owner_type
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'owner_type') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN owner_type VARCHAR(20) DEFAULT ''generic_equipment'' COMMENT ''所属类型'' AFTER equipment_id',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- owner_id
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'owner_id') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN owner_id BIGINT DEFAULT NULL COMMENT ''所属ID'' AFTER owner_type',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- param_value
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'param_value') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN param_value VARCHAR(500) DEFAULT NULL COMMENT ''参数值快照'' AFTER new_value',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- design_value
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'design_value') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN design_value VARCHAR(500) DEFAULT NULL COMMENT ''设计值快照'' AFTER param_value',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- upper_limit
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'upper_limit') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN upper_limit DECIMAL(20,6) DEFAULT NULL COMMENT ''报警上限快照'' AFTER design_value',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- lower_limit
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'lower_limit') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN lower_limit DECIMAL(20,6) DEFAULT NULL COMMENT ''报警下限快照'' AFTER upper_limit',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- unit
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'unit') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN unit VARCHAR(50) DEFAULT NULL COMMENT ''单位快照'' AFTER lower_limit',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- param_type
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'param_type') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN param_type VARCHAR(30) DEFAULT NULL COMMENT ''参数类型快照'' AFTER unit',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- is_critical
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND COLUMN_NAME = 'is_critical') = 0,
    'ALTER TABLE equipment_param_history ADD COLUMN is_critical TINYINT(1) DEFAULT NULL COMMENT ''是否关键参数快照'' AFTER param_type',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 确保索引存在（忽略已存在的）
SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND INDEX_NAME = 'idx_owner') = 0,
    'CREATE INDEX idx_owner ON equipment_param_history (owner_type, owner_id)',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipment_param_history' AND INDEX_NAME = 'idx_changed_at') = 0,
    'CREATE INDEX idx_changed_at ON equipment_param_history (changed_at)',
    'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
