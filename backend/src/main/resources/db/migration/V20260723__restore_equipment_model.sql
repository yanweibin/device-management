-- 恢复设备型号管理功能（回滚 V9999997）
-- 注意：equipment.model_id 关联数据在 V9999997 中已被清空，此处仅恢复表结构；历史关联数据无法恢复

-- 确保 equipment.model_id 列及索引存在（兼容 MySQL 的条件存储过程）
DELIMITER $$

DROP PROCEDURE IF EXISTS ensure_equipment_model_id$$

CREATE PROCEDURE ensure_equipment_model_id()
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE()
        AND table_name = 'equipment'
        AND column_name = 'model_id'
    ) THEN
        ALTER TABLE equipment ADD COLUMN model_id BIGINT COMMENT '关联的设备型号ID';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.statistics
        WHERE table_schema = DATABASE()
        AND table_name = 'equipment'
        AND index_name = 'idx_model_id'
    ) THEN
        ALTER TABLE equipment ADD INDEX idx_model_id (model_id);
    END IF;
END$$

DELIMITER ;

CALL ensure_equipment_model_id();
DROP PROCEDURE IF EXISTS ensure_equipment_model_id;

-- 1. 设备型号主表
CREATE TABLE IF NOT EXISTS `equipment_model` (
    `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    `code` VARCHAR(100) NOT NULL COMMENT '型号编码（全局唯一）',
    `name` VARCHAR(200) NOT NULL COMMENT '型号名称',
    `spec` VARCHAR(500) DEFAULT NULL COMMENT '规格描述',
    `unit` VARCHAR(50) DEFAULT NULL COMMENT '单位（如：台、套、个等）',
    `category` VARCHAR(100) DEFAULT NULL COMMENT '设备类别',
    `manufacturer_id` BIGINT DEFAULT NULL COMMENT '默认制造厂家ID（关联partner表）',
    `manufacturer_name` VARCHAR(200) DEFAULT NULL COMMENT '默认制造厂家名称',
    `tech_params` TEXT DEFAULT NULL COMMENT '技术参数（JSON格式）',
    `status` TINYINT DEFAULT 1 COMMENT '状态：1=启用 0=停用',
    `remark` VARCHAR(500) DEFAULT NULL COMMENT '备注',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_code` (`code`),
    KEY `idx_category` (`category`),
    KEY `idx_status` (`status`),
    KEY `idx_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备型号库';

-- 2. 型号技术文档表（复用 equipment_document_tag 标签表）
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
    PRIMARY KEY (`id`),
    KEY `idx_model_id` (`model_id`),
    KEY `idx_tag_id` (`tag_id`),
    FULLTEXT INDEX `ft_file_name` (`file_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备型号技术文档表';

-- 3. 型号文档版本表
CREATE TABLE IF NOT EXISTS `equipment_model_document_version` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `document_id` BIGINT NOT NULL COMMENT '关联文档ID',
    `version_num` INT NOT NULL DEFAULT 1 COMMENT '版本号（从1递增）',
    `file_name` VARCHAR(500) NOT NULL COMMENT '文件名',
    `file_url` VARCHAR(1000) NOT NULL COMMENT '文件URL',
    `file_size` BIGINT DEFAULT 0 COMMENT '文件大小(字节)',
    `file_hash` VARCHAR(64) DEFAULT NULL COMMENT '文件SHA256',
    `change_note` VARCHAR(500) DEFAULT NULL COMMENT '变更说明',
    `created_by` VARCHAR(50) DEFAULT 'system' COMMENT '上传人',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    PRIMARY KEY (`id`),
    KEY `idx_document_id` (`document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='型号文档版本历史';

-- 4. 型号文档操作日志表
CREATE TABLE IF NOT EXISTS `equipment_model_document_log` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `document_id` BIGINT NOT NULL COMMENT '关联文档ID',
    `action` VARCHAR(30) NOT NULL COMMENT 'UPLOAD/DOWNLOAD/PREVIEW/DELETE/RENAME/PERMISSION_CHANGE/VERSION_UPLOAD',
    `detail` VARCHAR(500) DEFAULT NULL COMMENT '操作详情',
    `operator` VARCHAR(50) DEFAULT 'system' COMMENT '操作人',
    `ip_address` VARCHAR(50) DEFAULT NULL COMMENT 'IP地址',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    PRIMARY KEY (`id`),
    KEY `idx_document_id` (`document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='型号文档操作日志';
