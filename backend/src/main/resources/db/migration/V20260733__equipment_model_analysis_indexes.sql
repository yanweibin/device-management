-- P2：型号级数据分析索引（MySQL 8 不支持 CREATE INDEX IF NOT EXISTS，使用动态 SQL 按需创建）
SET @add_equipment_idx_model = IF(
    (SELECT COUNT(*) FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = 'equipment' AND index_name = 'idx_model_id') = 0,
    'ALTER TABLE `equipment` ADD INDEX `idx_model_id` (`model_id`)',
    'SELECT 1'
);
PREPARE stmt1 FROM @add_equipment_idx_model;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

SET @add_equipment_idx_workshop = IF(
    (SELECT COUNT(*) FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = 'equipment' AND index_name = 'idx_workshop_id') = 0,
    'ALTER TABLE `equipment` ADD INDEX `idx_workshop_id` (`workshop_id`)',
    'SELECT 1'
);
PREPARE stmt2 FROM @add_equipment_idx_workshop;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

SET @add_overhaul_idx_model = IF(
    (SELECT COUNT(*) FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = 'overhaul_spare_part' AND index_name = 'idx_model_id') = 0,
    'ALTER TABLE `overhaul_spare_part` ADD INDEX `idx_model_id` (`model_id`)',
    'SELECT 1'
);
PREPARE stmt3 FROM @add_overhaul_idx_model;
EXECUTE stmt3;
DEALLOCATE PREPARE stmt3;
