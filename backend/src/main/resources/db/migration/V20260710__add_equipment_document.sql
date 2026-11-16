-- ============================================================
-- 技术文档管理模块：4张核心表
-- ============================================================

-- 1. 文档分类标签定义表
CREATE TABLE IF NOT EXISTS `equipment_document_tag` (
    `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '标签ID',
    `tag_name` VARCHAR(50) NOT NULL COMMENT '标签名称',
    `tag_color` VARCHAR(20) DEFAULT '#1677ff' COMMENT '标签颜色(hex)',
    `sort_order` INT DEFAULT 0 COMMENT '排序',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_tag_name` (`tag_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='文档分类标签定义';

-- 预置标签
INSERT IGNORE INTO `equipment_document_tag` (`tag_name`, `tag_color`, `sort_order`) VALUES
('操作手册', '#1677ff', 1),
('维护手册', '#52c41a', 2),
('电气图纸', '#fa8c16', 3),
('机械图纸', '#722ed1', 4),
('使用说明书', '#13c2c2', 5),
('合格证', '#eb2f96', 6),
('检验报告', '#f5222d', 7),
('其他', '#8c8c8c', 99);

-- 2. 技术文档主表
CREATE TABLE IF NOT EXISTS `equipment_document` (
    `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '文档ID',
    `equipment_id` BIGINT NOT NULL COMMENT '所属设备ID',
    `tag_id` BIGINT DEFAULT NULL COMMENT '分类标签ID',
    `file_name` VARCHAR(255) NOT NULL COMMENT '原始文件名',
    `display_name` VARCHAR(255) DEFAULT NULL COMMENT '显示名称(可重命名)',
    `file_url` VARCHAR(500) NOT NULL COMMENT '文件访问URL',
    `file_size` BIGINT NOT NULL DEFAULT 0 COMMENT '文件大小(字节)',
    `mime_type` VARCHAR(100) DEFAULT NULL COMMENT 'MIME类型',
    `file_hash` VARCHAR(64) DEFAULT NULL COMMENT '文件SHA-256哈希(用于去重)',
    `permission` VARCHAR(20) NOT NULL DEFAULT 'DOWNLOADABLE' COMMENT '权限: VIEW_ONLY / DOWNLOADABLE',
    `current_version` INT NOT NULL DEFAULT 1 COMMENT '当前版本号',
    `remark` VARCHAR(500) DEFAULT NULL COMMENT '备注说明',
    `sort_order` INT DEFAULT 0 COMMENT '排序',
    `is_deleted` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '逻辑删除: 0=正常, 1=已删除',
    `created_by` VARCHAR(100) DEFAULT NULL COMMENT '上传人',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '上传时间',
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (`id`),
    KEY `idx_equipment_id` (`equipment_id`),
    KEY `idx_tag_id` (`tag_id`),
    KEY `idx_is_deleted` (`is_deleted`),
    KEY `idx_created_at` (`created_at`),
    FULLTEXT KEY `ft_file_name` (`file_name`, `display_name`, `remark`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备技术文档';

-- 3. 文档版本历史表
CREATE TABLE IF NOT EXISTS `equipment_document_version` (
    `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '版本ID',
    `document_id` BIGINT NOT NULL COMMENT '关联文档ID',
    `version_num` INT NOT NULL COMMENT '版本号(从1开始递增)',
    `file_name` VARCHAR(255) NOT NULL COMMENT '文件名',
    `file_url` VARCHAR(500) NOT NULL COMMENT '文件URL',
    `file_size` BIGINT NOT NULL DEFAULT 0 COMMENT '文件大小(字节)',
    `file_hash` VARCHAR(64) DEFAULT NULL COMMENT '文件SHA-256',
    `change_note` VARCHAR(500) DEFAULT NULL COMMENT '变更说明',
    `created_by` VARCHAR(100) DEFAULT NULL COMMENT '上传人',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    PRIMARY KEY (`id`),
    KEY `idx_document_id` (`document_id`),
    KEY `idx_document_version` (`document_id`, `version_num`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='文档版本历史';

-- 4. 文档操作日志表
CREATE TABLE IF NOT EXISTS `equipment_document_log` (
    `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '日志ID',
    `document_id` BIGINT NOT NULL COMMENT '关联文档ID',
    `action` VARCHAR(30) NOT NULL COMMENT '操作类型: UPLOAD/DOWNLOAD/PREVIEW/DELETE/RENAME/PERMISSION_CHANGE/VERSION_UPLOAD',
    `detail` VARCHAR(500) DEFAULT NULL COMMENT '操作详情',
    `operator` VARCHAR(100) DEFAULT NULL COMMENT '操作人',
    `ip_address` VARCHAR(50) DEFAULT NULL COMMENT 'IP地址',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '操作时间',
    PRIMARY KEY (`id`),
    KEY `idx_document_id` (`document_id`),
    KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='文档操作日志';
