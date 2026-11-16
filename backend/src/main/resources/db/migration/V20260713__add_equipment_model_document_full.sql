-- 型号文档版本表
CREATE TABLE IF NOT EXISTS `equipment_model_document_version` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `document_id` BIGINT NOT NULL COMMENT '关联文档ID',
  `version` INT NOT NULL DEFAULT 1,
  `file_name` VARCHAR(500) NOT NULL,
  `file_url` VARCHAR(1000) NOT NULL,
  `file_size` BIGINT DEFAULT 0,
  `file_hash` VARCHAR(64) DEFAULT NULL,
  `change_note` VARCHAR(500) DEFAULT NULL,
  `operator` VARCHAR(50) DEFAULT 'system',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_document_id` (`document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 型号文档操作日志表
CREATE TABLE IF NOT EXISTS `equipment_model_document_log` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `document_id` BIGINT NOT NULL,
  `action` VARCHAR(30) NOT NULL COMMENT 'UPLOAD/DOWNLOAD/PREVIEW/DELETE/RENAME/PERMISSION_CHANGE/VERSION_UPLOAD',
  `operator` VARCHAR(50) DEFAULT 'system',
  `detail` VARCHAR(500) DEFAULT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_document_id` (`document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
