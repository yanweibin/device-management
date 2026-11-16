-- P1：通用文档表（方案 A）
-- 将设备文档与型号文档合并为一张通用表，通过 owner_type / owner_id 区分
-- 保留旧表 equipment_document / equipment_model_document 作为回滚基础

-- 1. 通用文档主表
CREATE TABLE IF NOT EXISTS `equipment_document_generic` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `owner_type` VARCHAR(20) NOT NULL COMMENT '所有者类型：EQUIPMENT / MODEL',
    `owner_id` BIGINT NOT NULL COMMENT '所有者ID（设备ID 或 型号ID）',
    `tag_id` BIGINT DEFAULT NULL COMMENT '分类标签ID',
    `file_name` VARCHAR(500) NOT NULL COMMENT '原始文件名',
    `display_name` VARCHAR(500) DEFAULT NULL COMMENT '显示名称',
    `file_url` VARCHAR(1000) NOT NULL COMMENT '文件访问URL',
    `file_size` BIGINT DEFAULT 0 COMMENT '文件大小（字节）',
    `mime_type` VARCHAR(100) DEFAULT NULL COMMENT 'MIME类型',
    `file_hash` VARCHAR(64) DEFAULT NULL COMMENT '文件SHA-256哈希',
    `permission` VARCHAR(20) DEFAULT 'DOWNLOADABLE' COMMENT '权限：VIEW_ONLY / DOWNLOADABLE',
    `current_version` INT DEFAULT 1 COMMENT '当前版本号',
    `is_deleted` TINYINT(1) DEFAULT 0 COMMENT '软删除：0=正常 1=已删除',
    `remark` VARCHAR(500) DEFAULT NULL COMMENT '备注',
    `created_by` VARCHAR(50) DEFAULT NULL COMMENT '上传人',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '上传时间',
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX `idx_owner` (`owner_type`, `owner_id`),
    INDEX `idx_tag` (`tag_id`),
    FULLTEXT INDEX `ft_file_name` (`file_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='通用技术文档';

-- 2. 通用文档版本历史表
CREATE TABLE IF NOT EXISTS `equipment_document_generic_version` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `document_id` BIGINT NOT NULL COMMENT '关联文档ID',
    `version_num` INT NOT NULL DEFAULT 1 COMMENT '版本号',
    `file_name` VARCHAR(500) NOT NULL COMMENT '文件名',
    `file_url` VARCHAR(1000) NOT NULL COMMENT '文件URL',
    `file_size` BIGINT DEFAULT 0 COMMENT '文件大小（字节）',
    `file_hash` VARCHAR(64) DEFAULT NULL COMMENT '文件SHA-256哈希',
    `change_note` VARCHAR(500) DEFAULT NULL COMMENT '变更说明',
    `created_by` VARCHAR(50) DEFAULT 'system' COMMENT '上传人',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX `idx_document_id` (`document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='通用文档版本历史';

-- 3. 通用文档操作日志表
CREATE TABLE IF NOT EXISTS `equipment_document_generic_log` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `document_id` BIGINT NOT NULL COMMENT '关联文档ID',
    `action` VARCHAR(30) NOT NULL COMMENT 'UPLOAD/DOWNLOAD/PREVIEW/DELETE/RENAME/PERMISSION_CHANGE/VERSION_UPLOAD',
    `detail` VARCHAR(500) DEFAULT NULL COMMENT '操作详情',
    `operator` VARCHAR(50) DEFAULT 'system' COMMENT '操作人',
    `ip_address` VARCHAR(50) DEFAULT NULL COMMENT 'IP地址',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX `idx_document_id` (`document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='通用文档操作日志';

-- 4. 迁移设备文档主表数据
INSERT INTO `equipment_document_generic` (
    `owner_type`, `owner_id`, `tag_id`, `file_name`, `display_name`, `file_url`,
    `file_size`, `mime_type`, `file_hash`, `permission`, `current_version`, `is_deleted`,
    `remark`, `created_by`, `created_at`, `updated_at`
)
SELECT
    'EQUIPMENT', `equipment_id`, `tag_id`, `file_name`, `display_name`, `file_url`,
    `file_size`, `mime_type`, `file_hash`, `permission`, `current_version`, `is_deleted`,
    `remark`, `created_by`, `created_at`, `updated_at`
FROM `equipment_document` ed
WHERE NOT EXISTS (
    SELECT 1 FROM `equipment_document_generic` eg
    WHERE eg.owner_type = 'EQUIPMENT' AND eg.owner_id = ed.equipment_id AND eg.file_url = ed.file_url
);

-- 5. 迁移型号文档主表数据
INSERT INTO `equipment_document_generic` (
    `owner_type`, `owner_id`, `tag_id`, `file_name`, `display_name`, `file_url`,
    `file_size`, `mime_type`, `file_hash`, `permission`, `current_version`, `is_deleted`,
    `remark`, `created_by`, `created_at`, `updated_at`
)
SELECT
    'MODEL', `model_id`, `tag_id`, `file_name`, `display_name`, `file_url`,
    `file_size`, `mime_type`, `file_hash`, `permission`, `current_version`, `is_deleted`,
    `remark`, `created_by`, `created_at`, `updated_at`
FROM `equipment_model_document` emd
WHERE NOT EXISTS (
    SELECT 1 FROM `equipment_document_generic` eg
    WHERE eg.owner_type = 'MODEL' AND eg.owner_id = emd.model_id AND eg.file_url = emd.file_url
);

-- 6. 迁移设备文档版本历史
INSERT INTO `equipment_document_generic_version` (
    `document_id`, `version_num`, `file_name`, `file_url`, `file_size`, `file_hash`, `change_note`, `created_by`, `created_at`
)
SELECT
    eg.id, v.version_num, v.file_name, v.file_url, v.file_size, v.file_hash, v.change_note, v.created_by, v.created_at
FROM `equipment_document_version` v
JOIN `equipment_document` ed ON ed.id = v.document_id
JOIN `equipment_document_generic` eg ON eg.owner_type = 'EQUIPMENT' AND eg.owner_id = ed.equipment_id AND eg.file_url = ed.file_url
WHERE NOT EXISTS (
    SELECT 1 FROM `equipment_document_generic_version` egv
    WHERE egv.document_id = eg.id AND egv.version_num = v.version_num
);

-- 7. 迁移型号文档版本历史
INSERT INTO `equipment_document_generic_version` (
    `document_id`, `version_num`, `file_name`, `file_url`, `file_size`, `file_hash`, `change_note`, `created_by`, `created_at`
)
SELECT
    eg.id, v.version_num, v.file_name, v.file_url, v.file_size, v.file_hash, v.change_note, v.created_by, v.created_at
FROM `equipment_model_document_version` v
JOIN `equipment_model_document` emd ON emd.id = v.document_id
JOIN `equipment_document_generic` eg ON eg.owner_type = 'MODEL' AND eg.owner_id = emd.model_id AND eg.file_url = emd.file_url
WHERE NOT EXISTS (
    SELECT 1 FROM `equipment_document_generic_version` egv
    WHERE egv.document_id = eg.id AND egv.version_num = v.version_num
);

-- 8. 迁移设备文档操作日志
INSERT INTO `equipment_document_generic_log` (
    `document_id`, `action`, `detail`, `operator`, `ip_address`, `created_at`
)
SELECT
    eg.id, l.action, l.detail, l.operator, l.ip_address, l.created_at
FROM `equipment_document_log` l
JOIN `equipment_document` ed ON ed.id = l.document_id
JOIN `equipment_document_generic` eg ON eg.owner_type = 'EQUIPMENT' AND eg.owner_id = ed.equipment_id AND eg.file_url = ed.file_url
WHERE NOT EXISTS (
    SELECT 1 FROM `equipment_document_generic_log` egl
    WHERE egl.document_id = eg.id AND egl.action = l.action AND egl.created_at = l.created_at
);

-- 9. 迁移型号文档操作日志
INSERT INTO `equipment_document_generic_log` (
    `document_id`, `action`, `detail`, `operator`, `ip_address`, `created_at`
)
SELECT
    eg.id, l.action, l.detail, l.operator, l.ip_address, l.created_at
FROM `equipment_model_document_log` l
JOIN `equipment_model_document` emd ON emd.id = l.document_id
JOIN `equipment_document_generic` eg ON eg.owner_type = 'MODEL' AND eg.owner_id = emd.model_id AND eg.file_url = emd.file_url
WHERE NOT EXISTS (
    SELECT 1 FROM `equipment_document_generic_log` egl
    WHERE egl.document_id = eg.id AND egl.action = l.action AND egl.created_at = l.created_at
);

-- 10. 诊断统计（可在 Flyway 日志或 MySQL 客户端中查看）
-- SELECT owner_type, COUNT(*) AS cnt FROM equipment_document_generic GROUP BY owner_type;
