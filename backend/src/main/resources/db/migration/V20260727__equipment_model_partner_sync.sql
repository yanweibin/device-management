-- P1：厂家规范化
-- 1. 为 equipment_model 增加 manufacturer_id 索引（MySQL 8 不支持 CREATE INDEX IF NOT EXISTS，使用动态 SQL 按需创建）
-- 2. 从 partner 表同步 manufacturer_name

SET @add_idx_manufacturer = IF(
    (SELECT COUNT(*) FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = 'equipment_model' AND index_name = 'idx_manufacturer_id') = 0,
    'ALTER TABLE `equipment_model` ADD INDEX `idx_manufacturer_id` (`manufacturer_id`)',
    'SELECT 1'
);
PREPARE stmt FROM @add_idx_manufacturer;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

UPDATE `equipment_model` em
LEFT JOIN `partner` p ON p.id = em.manufacturer_id
SET em.manufacturer_name = p.name
WHERE em.manufacturer_id IS NOT NULL
  AND (em.manufacturer_name IS NULL OR em.manufacturer_name = '');
