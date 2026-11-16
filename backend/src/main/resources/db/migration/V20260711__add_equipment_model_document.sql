-- ============================================================
-- 设备型号技术文档表
-- 复用 equipment_document_tag 标签表（标签同时适用于设备和型号）
-- ============================================================

CREATE TABLE IF NOT EXISTS `equipment_model_document` (
    `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    `model_id` BIGINT NOT NULL COMMENT '关联型号ID',
    `tag_id` BIGINT DEFAULT NULL COMMENT '分类标签ID',
    `file_name` VARCHAR(500) NOT NULL COMMENT '原始文件名',
    `display_name` VARCHAR(500) DEFAULT NULL COMMENT '显示名称',
    `file_url` VARCHAR(1000) NOT NULL COMMENT '文件存储路径',
    `file_size` BIGINT DEFAULT 0 COMMENT '文件大小(字节)',
    `mime_type` VARCHAR(100) DEFAULT NULL COMMENT 'MIME类型',
    `file_hash` VARCHAR(64) DEFAULT NULL COMMENT '文件SHA256',
    `permission` VARCHAR(20) NOT NULL DEFAULT 'DOWNLOADABLE' COMMENT '权限: VIEW_ONLY / DOWNLOADABLE',
    `current_version` INT NOT NULL DEFAULT 1 COMMENT '当前版本号',
    `is_deleted` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '软删除标记',
    `remark` VARCHAR(500) DEFAULT NULL COMMENT '备注',
    `created_by` VARCHAR(50) DEFAULT NULL COMMENT '上传人',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (`id`) USING BTREE,
    INDEX `idx_model_id` (`model_id`) USING BTREE,
    INDEX `idx_tag_id` (`tag_id`) USING BTREE,
    FULLTEXT INDEX `ft_file_name` (`file_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备型号技术文档表';
