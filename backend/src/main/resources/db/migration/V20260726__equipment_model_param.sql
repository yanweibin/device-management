-- P1：型号参数中间表 equipment_model_param
-- 替代 equipment_model.tech_params JSON 文本，实现结构化存储

CREATE TABLE IF NOT EXISTS `equipment_model_param` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `model_id` BIGINT NOT NULL COMMENT '关联型号ID',
    `param_key` VARCHAR(100) NOT NULL COMMENT '参数名称',
    `param_value` VARCHAR(500) DEFAULT NULL COMMENT '参数值',
    `param_type` VARCHAR(20) DEFAULT NULL COMMENT '参数类型：number/text/enum/boolean',
    `unit` VARCHAR(50) DEFAULT NULL COMMENT '单位',
    `design_value` VARCHAR(200) DEFAULT NULL COMMENT '设计值/额定值',
    `upper_limit` DECIMAL(18,4) DEFAULT NULL COMMENT '报警上限',
    `lower_limit` DECIMAL(18,4) DEFAULT NULL COMMENT '报警下限',
    `is_critical` TINYINT(1) DEFAULT NULL COMMENT '是否关键参数',
    `param_group` VARCHAR(100) DEFAULT NULL COMMENT '参数分组',
    `sort_order` INT DEFAULT NULL COMMENT '排序号',
    `template_id` BIGINT DEFAULT NULL COMMENT '关联 equipment_param_template.id',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX `idx_model_id` (`model_id`),
    INDEX `idx_template_id` (`template_id`),
    UNIQUE KEY `uk_model_param_key` (`model_id`, `param_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='型号技术参数';
