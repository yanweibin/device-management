-- ============================================================
-- V20260711__generic_equipment.sql
-- 通用设备库基础设施 Phase 1 DDL
-- ============================================================

-- 2.2 创建 generic_equipment 表
CREATE TABLE IF NOT EXISTS generic_equipment (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(100)  NOT NULL COMMENT '通用设备编码 (GE-前缀)',
    name            VARCHAR(200)  NOT NULL COMMENT '名称',
    category        VARCHAR(100)  DEFAULT NULL COMMENT '设备类别',
    model           VARCHAR(100)  DEFAULT NULL COMMENT '型号',
    spec            VARCHAR(200)  DEFAULT NULL COMMENT '规格',
    part_type       VARCHAR(20)   DEFAULT NULL COMMENT '件型: 标准件/易损件/关键件',
    abc_class       VARCHAR(20)   DEFAULT NULL COMMENT 'ABC分类: A/B/C',
    quantity_unit   VARCHAR(20)   DEFAULT NULL COMMENT '默认单位',
    manufacturer_id BIGINT        DEFAULT NULL COMMENT '默认制造厂家ID (关联 supplier)',
    parent_id       BIGINT        DEFAULT NULL COMMENT '父级通用设备ID (自引用)',
    path            VARCHAR(2000) DEFAULT NULL COMMENT '层级路径',
    description     TEXT          DEFAULT NULL COMMENT '描述说明',
    image_url       VARCHAR(500)  DEFAULT NULL COMMENT '图片URL',
    status          VARCHAR(20)   DEFAULT 'active' COMMENT '状态: active/archived',
    created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_code (code),
    INDEX idx_category (category),
    INDEX idx_status (status),
    INDEX idx_parent_id (parent_id),
    INDEX idx_name (name),
    INDEX idx_model (model)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='通用设备库';

-- 2.3 创建 equipment_reference 表
CREATE TABLE IF NOT EXISTS equipment_reference (
    id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
    generic_equipment_id  BIGINT NOT NULL COMMENT '通用设备ID',
    equipment_id          BIGINT NOT NULL COMMENT '产线设备ID (子设备)',
    reference_type        VARCHAR(30)  DEFAULT 'sub_component' COMMENT '引用类型: sub_component/composite',
    is_primary            TINYINT(1)   DEFAULT 1 COMMENT '是否主引用',
    created_at            DATETIME     DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_generic_equip (generic_equipment_id, equipment_id),
    INDEX idx_equipment_id (equipment_id),
    INDEX idx_generic_equipment_id (generic_equipment_id),

    CONSTRAINT fk_ref_generic FOREIGN KEY (generic_equipment_id)
        REFERENCES generic_equipment(id) ON DELETE RESTRICT,
    CONSTRAINT fk_ref_equipment FOREIGN KEY (equipment_id)
        REFERENCES equipment(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备引用关系';

-- 2.1 equipment 表 ALTER（方案C）—— 幂等：仅添加不存在的列
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment' AND COLUMN_NAME='abc_class')=0, 'ALTER TABLE equipment ADD COLUMN abc_class VARCHAR(20) DEFAULT NULL COMMENT ''ABC分类''', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment' AND COLUMN_NAME='asset_code')=0, 'ALTER TABLE equipment ADD COLUMN asset_code VARCHAR(100) DEFAULT NULL COMMENT ''资产编号''', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment' AND INDEX_NAME='idx_abc_class')=0, 'ALTER TABLE equipment ADD INDEX idx_abc_class (abc_class)', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment' AND INDEX_NAME='idx_asset_code')=0, 'ALTER TABLE equipment ADD INDEX idx_asset_code (asset_code)', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2.4 equipment_param 表 ALTER（核心改造）—— 幂等
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment_param' AND COLUMN_NAME='owner_type')=0, 'ALTER TABLE equipment_param ADD COLUMN owner_type VARCHAR(20) DEFAULT ''equipment'' COMMENT ''所属类型''', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment_param' AND COLUMN_NAME='owner_id')=0, 'ALTER TABLE equipment_param ADD COLUMN owner_id BIGINT DEFAULT NULL COMMENT ''所属ID''', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment_param' AND COLUMN_NAME='is_inherited')=0, 'ALTER TABLE equipment_param ADD COLUMN is_inherited TINYINT(1) DEFAULT 0 COMMENT ''是否继承''', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment_param' AND COLUMN_NAME='source_generic_id')=0, 'ALTER TABLE equipment_param ADD COLUMN source_generic_id BIGINT DEFAULT NULL COMMENT ''来源通用设备ID''', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 回填现有数据 (现有数据全部归属 equipment)
UPDATE equipment_param SET owner_id = equipment_id WHERE owner_id IS NULL;

-- 索引（幂等）
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment_param' AND INDEX_NAME='idx_owner')=0, 'ALTER TABLE equipment_param ADD INDEX idx_owner (owner_type, owner_id)', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment_param' AND INDEX_NAME='idx_source_generic')=0, 'ALTER TABLE equipment_param ADD INDEX idx_source_generic (source_generic_id)', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = (SELECT IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='equipment_param' AND INDEX_NAME='idx_is_inherited')=0, 'ALTER TABLE equipment_param ADD INDEX idx_is_inherited (is_inherited)', 'SELECT 1')); PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
