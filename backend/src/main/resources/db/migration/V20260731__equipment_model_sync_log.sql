-- P2：型号变更同步日志
CREATE TABLE IF NOT EXISTS `equipment_model_sync_log` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `model_id` BIGINT NOT NULL COMMENT '关联型号ID',
    `sync_field` VARCHAR(50) NOT NULL COMMENT '同步字段：category / manufacturer / spec / unit',
    `old_value` VARCHAR(500) DEFAULT NULL COMMENT '旧值',
    `new_value` VARCHAR(500) DEFAULT NULL COMMENT '新值',
    `equipment_count` INT DEFAULT 0 COMMENT '同步设备数量',
    `equipment_ids` JSON DEFAULT NULL COMMENT '被同步的设备ID列表',
    `operator` VARCHAR(50) DEFAULT NULL COMMENT '操作人',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX `idx_model_id` (`model_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='型号变更同步日志';
