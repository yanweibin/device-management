-- 1. 标准设备类型字典表
CREATE TABLE device_category (
    id          BIGINT PRIMARY KEY AUTO_INCREMENT,
    code        VARCHAR(50)  NOT NULL COMMENT '类型编码，唯一',
    name        VARCHAR(100) NOT NULL COMMENT '类型名称',
    parent_id   BIGINT       DEFAULT NULL COMMENT '父类型ID，支持层级（最多3级）',
    sort_order  INT          DEFAULT 0 COMMENT '排序',
    is_active   TINYINT(1)   DEFAULT 1 COMMENT '启用状态',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_code (code),
    INDEX idx_parent (parent_id)
) COMMENT '标准设备类型字典';

-- 2. 类型映射表
CREATE TABLE device_category_mapping (
    id                    BIGINT PRIMARY KEY AUTO_INCREMENT,
    source_type           VARCHAR(20)  NOT NULL COMMENT '来源：EQUIPMENT / MODEL',
    source_category       VARCHAR(100) NOT NULL COMMENT '原始category值',
    standard_category_id  BIGINT       NOT NULL COMMENT '标准类型ID -> device_category.id',
    match_rule            VARCHAR(20)  DEFAULT 'MANUAL' COMMENT '匹配规则：EXACT/MANUAL',
    created_at            DATETIME     DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_source (source_type, source_category),
    INDEX idx_standard (standard_category_id)
) COMMENT '设备类型映射表';

-- 3. EquipmentParam 补充 template_snapshot 字段
ALTER TABLE equipment_param ADD COLUMN template_snapshot TEXT COMMENT '保存时模板快照（JSON）';

-- 4. EquipmentParamTemplate 补充 standard_category_code 字段
ALTER TABLE equipment_param_template ADD COLUMN standard_category_code VARCHAR(50) DEFAULT NULL COMMENT '标准类型编码';
CREATE INDEX idx_standard_code ON equipment_param_template(standard_category_code);
