-- =====================================================
-- 技术参数模板化改造数据库迁移脚本（修复版：兼容旧版 MySQL）
-- 创建时间: 2026-05-17
-- 功能: 支持设备技术参数按模板管理、分组展示、继承父设备参数
-- =====================================================

-- 1. 为 equipment_param 表新增字段（兼容旧版 MySQL，先检查再添加）
-- 注：如果列已存在会报错，请根据实际数据库情况选择性执行

-- param_group
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'param_group');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN param_group VARCHAR(50) DEFAULT "其他" COMMENT "参数分组"', 'SELECT "param_group 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- param_type
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'param_type');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN param_type VARCHAR(20) DEFAULT "text" COMMENT "参数类型"', 'SELECT "param_type 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- unit
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'unit');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN unit VARCHAR(20) DEFAULT NULL COMMENT "单位"', 'SELECT "unit 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- is_critical
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'is_critical');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN is_critical TINYINT(1) DEFAULT 0 COMMENT "是否关键参数"', 'SELECT "is_critical 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- design_value
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'design_value');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN design_value VARCHAR(100) DEFAULT NULL COMMENT "设计值"', 'SELECT "design_value 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- upper_limit
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'upper_limit');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN upper_limit DECIMAL(18,4) DEFAULT NULL COMMENT "报警上限"', 'SELECT "upper_limit 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- lower_limit
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'lower_limit');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN lower_limit DECIMAL(18,4) DEFAULT NULL COMMENT "报警下限"', 'SELECT "lower_limit 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- template_id
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'template_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN template_id BIGINT DEFAULT NULL COMMENT "关联模板ID"', 'SELECT "template_id 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- sort_order
SET @exist := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'equipment_param' AND column_name = 'sort_order');
SET @sql := IF(@exist = 0, 'ALTER TABLE equipment_param ADD COLUMN sort_order INT DEFAULT 0 COMMENT "排序号"', 'SELECT "sort_order 已存在，跳过"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. 创建参数模板表
CREATE TABLE IF NOT EXISTS equipment_param_template (
    id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '模板ID',
    category VARCHAR(50) NOT NULL COMMENT '设备类别',
    param_key VARCHAR(100) NOT NULL COMMENT '参数名称',
    param_type VARCHAR(20) DEFAULT 'text' COMMENT '参数类型：number/text/enum/boolean',
    unit VARCHAR(20) DEFAULT NULL COMMENT '单位',
    is_critical TINYINT(1) DEFAULT 0 COMMENT '是否关键参数: 1=是 0=否',
    design_value VARCHAR(100) DEFAULT NULL COMMENT '设计值/额定值',
    upper_limit DECIMAL(18,4) DEFAULT NULL COMMENT '报警上限',
    lower_limit DECIMAL(18,4) DEFAULT NULL COMMENT '报警下限',
    param_group VARCHAR(50) DEFAULT '其他' COMMENT '参数分组',
    sort_order INT DEFAULT 0 COMMENT '排序号',
    remark VARCHAR(255) DEFAULT NULL COMMENT '备注',
    is_enabled TINYINT(1) DEFAULT 1 COMMENT '是否启用: 1=启用 0=禁用',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_param_template_category_key (category, param_key),
    KEY idx_param_template_category (category),
    KEY idx_param_template_group (param_group)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备参数模板表';

-- 3. 创建参数历史记录表（用于追踪参数变更）
CREATE TABLE IF NOT EXISTS equipment_param_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '历史记录ID',
    equipment_id BIGINT NOT NULL COMMENT '设备ID',
    param_key VARCHAR(100) NOT NULL COMMENT '参数名称',
    old_value VARCHAR(255) DEFAULT NULL COMMENT '变更前值',
    new_value VARCHAR(255) DEFAULT NULL COMMENT '变更后值',
    changed_by VARCHAR(50) DEFAULT NULL COMMENT '变更人',
    changed_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '变更时间',
    remark VARCHAR(255) DEFAULT NULL COMMENT '备注',
    KEY idx_param_history_equipment (equipment_id),
    KEY idx_param_history_key (param_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备参数变更历史表';

-- 4. 字段库初始化：参数分组
INSERT INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('equipment', 'equipment.param_group', '参数分组', '技术参数的分组归类', 'select', 4, 1)
ON DUPLICATE KEY UPDATE name = '参数分组', description = '技术参数的分组归类';

INSERT INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('equipment.param_group', '电气参数', '电气参数', 1, 1),
('equipment.param_group', '机械参数', '机械参数', 2, 1),
('equipment.param_group', '热工参数', '热工参数', 3, 1),
('equipment.param_group', '工艺参数', '工艺参数', 4, 1),
('equipment.param_group', '安全参数', '安全参数', 5, 1),
('equipment.param_group', '环境参数', '环境参数', 6, 1),
('equipment.param_group', '其他', '其他', 99, 1)
ON DUPLICATE KEY UPDATE label = VALUES(label), sort_order = VALUES(sort_order);

-- 5. 字段库初始化：参数类型
INSERT INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('equipment', 'equipment.param_type', '参数类型', '技术参数的数据类型', 'select', 5, 1)
ON DUPLICATE KEY UPDATE name = '参数类型', description = '技术参数的数据类型';

INSERT INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('equipment.param_type', '文本', 'text', 1, 1),
('equipment.param_type', '数值', 'number', 2, 1),
('equipment.param_type', '枚举', 'enum', 3, 1),
('equipment.param_type', '布尔', 'boolean', 4, 1)
ON DUPLICATE KEY UPDATE label = VALUES(label), sort_order = VALUES(sort_order);
