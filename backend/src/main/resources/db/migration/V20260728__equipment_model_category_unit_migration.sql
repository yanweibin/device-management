-- P1：category / unit 数据治理
-- 1. 清理自由文本前后空格
-- 2. 不在字段库选项中的 category 保留原值，供人工复核
-- 3. 不在字段库选项中的 unit 保留原值，供人工复核

UPDATE `equipment_model`
SET `category` = TRIM(`category`)
WHERE `category` IS NOT NULL;

UPDATE `equipment_model`
SET `unit` = TRIM(`unit`)
WHERE `unit` IS NOT NULL;

-- 诊断：未映射类别清单（可在 Flyway 日志或 MySQL 客户端中查看）
-- SELECT category AS unmapped_category, COUNT(*) AS cnt
-- FROM equipment_model
-- WHERE category IS NOT NULL AND category != ''
--   AND category NOT IN (SELECT value FROM field_option WHERE field_code = 'equipment_model.category' AND is_enabled = 1)
-- GROUP BY category;

-- 诊断：未映射单位清单
-- SELECT unit AS unmapped_unit, COUNT(*) AS cnt
-- FROM equipment_model
-- WHERE unit IS NOT NULL AND unit != ''
--   AND unit NOT IN (SELECT value FROM field_option WHERE field_code = 'equipment.quantity_unit' AND is_enabled = 1)
-- GROUP BY unit;
