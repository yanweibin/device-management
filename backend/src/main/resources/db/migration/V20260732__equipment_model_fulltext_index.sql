-- P2：确保通用文档表全文检索索引存在（MySQL 8 不支持 CREATE FULLTEXT INDEX IF NOT EXISTS，使用动态 SQL 按需创建）
SET @add_fulltext_idx = IF(
    (SELECT COUNT(*) FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = 'equipment_document_generic' AND index_name = 'ft_file_name') = 0,
    'ALTER TABLE `equipment_document_generic` ADD FULLTEXT INDEX `ft_file_name` (`file_name`)',
    'SELECT 1'
);
PREPARE stmt FROM @add_fulltext_idx;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
