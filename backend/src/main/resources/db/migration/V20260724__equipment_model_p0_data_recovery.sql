-- ============================================================
-- P0: 数据恢复与关联修复
-- Flyway 迁移脚本：V20260724__equipment_model_p0_data_recovery.sql
-- 前置：V20260723__restore_equipment_model.sql 已执行
-- 目标：
--   1. 基于 equipment.add_source='model_library' 及高频 model 文本补录 equipment_model
--   2. 按 name 匹配回填 equipment.model_id
--   3. 按 name/unit 匹配回填 overhaul_spare_part.model_id
-- 注意：本脚本包含 INSERT/UPDATE，请在测试环境验证后由 DBA/运维在生产执行
--       执行前务必备份数据库
-- ============================================================

-- 1. 补录 equipment_model 基础数据
--    去重维度：name（trim 后）、category、unit
--    型号编码格式：M-{categoryPrefix}-{seq}
--    categoryPrefix 规则：
--      - 在 category_prefix_map 中显式维护的类别取固定前缀
--      - 以英文字母/数字开头的类别取前 2 位大写
--      - 其他类别取 category 的 MD5 前 2 位大写
--    seq 为每个 prefix 内的 4 位自增序号
INSERT INTO equipment_model (code, name, category, spec, unit, manufacturer_id, manufacturer_name, status, remark)
WITH model_library AS (
    SELECT
        TRIM(e.model) AS name,
        e.category,
        e.quantity_unit AS unit,
        MAX(e.manufacturer_id) AS manufacturer_id,
        MAX(e.id) AS sample_equipment_id
    FROM equipment e
    WHERE e.add_source = 'model_library'
      AND e.model IS NOT NULL
      AND TRIM(e.model) != ''
    GROUP BY TRIM(e.model), e.category, e.quantity_unit
),
freq_models AS (
    SELECT
        TRIM(e.model) AS name,
        e.category,
        e.quantity_unit AS unit,
        MAX(e.manufacturer_id) AS manufacturer_id,
        MAX(e.id) AS sample_equipment_id
    FROM equipment e
    WHERE e.model IS NOT NULL
      AND TRIM(e.model) != ''
    GROUP BY TRIM(e.model), e.category, e.quantity_unit
    HAVING COUNT(*) >= 2
),
candidates AS (
    SELECT name, category, unit, manufacturer_id, sample_equipment_id, 'HISTORY' AS source
    FROM model_library
    UNION
    SELECT name, category, unit, manufacturer_id, sample_equipment_id, 'FREQUENCY' AS source
    FROM freq_models
),
dedup AS (
    SELECT
        name,
        category,
        unit,
        manufacturer_id,
        source,
        ROW_NUMBER() OVER (PARTITION BY name, category, unit ORDER BY source DESC, sample_equipment_id ASC) AS rn
    FROM candidates
),
-- 常用类别前缀映射，实际执行前可根据业务数据扩展
category_prefix_map(category, prefix) AS (
    SELECT '主机', 'ZJ'
    UNION ALL SELECT '传动部件', 'CDBJ'
    UNION ALL SELECT '阀门', 'FM'
    UNION ALL SELECT '泵', 'BE'
    UNION ALL SELECT '电机', 'DJ'
    UNION ALL SELECT '减速机', 'JSJ'
    UNION ALL SELECT '轴承', 'ZC'
    UNION ALL SELECT '空压机', 'KYJ'
    UNION ALL SELECT '风机', 'FJ'
    UNION ALL SELECT '输送机', 'SSJ'
    UNION ALL SELECT '液压站', 'YYZ'
    UNION ALL SELECT '皮带机', 'PDJ'
    UNION ALL SELECT '破碎机', 'PSJ'
    UNION ALL SELECT '提升机', 'TSJ'
    UNION ALL SELECT '回转窑', 'HZY'
),
resolved_prefix AS (
    SELECT
        d.name,
        d.category,
        d.unit,
        d.manufacturer_id,
        d.source,
        COALESCE(
            pm.prefix,
            CASE
                WHEN d.category IS NULL OR TRIM(d.category) = '' THEN 'UNC'
                WHEN d.category REGEXP '^[A-Za-z0-9]' THEN UPPER(LEFT(CONCAT(d.category, 'XX'), 2))
                ELSE UPPER(LEFT(MD5(d.category), 2))
            END
        ) AS prefix
    FROM dedup d
    LEFT JOIN category_prefix_map pm ON pm.category COLLATE utf8mb4_unicode_ci = d.category
    WHERE d.rn = 1
),
numbered AS (
    SELECT
        name,
        category,
        unit,
        manufacturer_id,
        source,
        prefix,
        ROW_NUMBER() OVER (PARTITION BY prefix ORDER BY name) AS seq
    FROM resolved_prefix
)
SELECT
    CONCAT('M-', prefix, '-', LPAD(seq, 4, '0')) AS code,
    name,
    category,
    NULL AS spec,
    unit,
    manufacturer_id,
    NULL AS manufacturer_name,
    1 AS status,
    CONCAT('P0 数据恢复：', source) AS remark
FROM numbered
WHERE NOT EXISTS (
    SELECT 1
    FROM equipment_model em
    WHERE em.name = numbered.name COLLATE utf8mb4_0900_ai_ci
      AND (em.category = numbered.category COLLATE utf8mb4_0900_ai_ci OR (em.category IS NULL AND numbered.category IS NULL))
);

-- 2. 修复 equipment.model_id
-- 2.1 防御性清理：清除指向已不存在型号的 model_id
UPDATE equipment e
SET e.model_id = NULL
WHERE e.model_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM equipment_model em WHERE em.id = e.model_id);

-- 2.2 按 equipment.model 精确匹配 equipment_model.name
--     若存在同名型号，取最小 id
UPDATE equipment e
SET e.model_id = (
    SELECT em.id
    FROM equipment_model em
    WHERE em.name = TRIM(e.model) COLLATE utf8mb4_0900_ai_ci
    ORDER BY em.id ASC
    LIMIT 1
)
WHERE e.model_id IS NULL
  AND e.model IS NOT NULL
  AND TRIM(e.model) != '';

-- 3. 修复 overhaul_spare_part.model_id
-- 3.1 防御性清理：清除 source='model' 中无效 model_id
UPDATE overhaul_spare_part osp
SET osp.model_id = NULL
WHERE osp.source = 'model'
  AND osp.model_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM equipment_model em WHERE em.id = osp.model_id);

-- 3.2 按 name 优先、unit 次之匹配回填
--     若存在同名型号，优先 unit 一致者，再取最小 id
UPDATE overhaul_spare_part osp
SET osp.model_id = (
    SELECT em.id
    FROM equipment_model em
    WHERE em.name = osp.name
    ORDER BY
        CASE WHEN em.unit = osp.unit THEN 0 ELSE 1 END ASC,
        em.id ASC
    LIMIT 1
)
WHERE osp.source = 'model'
  AND osp.model_id IS NULL;

-- 4. 数据质量诊断（以下 SELECT 请在 Flyway 日志或 MySQL 客户端中查看）
-- 4.1 型号库补录数量
-- SELECT 'equipment_model_count' AS metric, COUNT(*) AS value FROM equipment_model;

-- 4.2 model_library 设备匹配率
-- SELECT
--     COUNT(*) AS total,
--     SUM(CASE WHEN model_id IS NOT NULL THEN 1 ELSE 0 END) AS matched,
--     ROUND(SUM(CASE WHEN model_id IS NOT NULL THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 2) AS match_rate
-- FROM equipment
-- WHERE add_source = 'model_library';

-- 4.3 未匹配设备清单
-- SELECT id, code, name, model, category, add_source
-- FROM equipment
-- WHERE model_id IS NULL
--   AND model IS NOT NULL
--   AND TRIM(model) != ''
-- ORDER BY add_source = 'model_library' DESC, id;

-- 4.4 source='model' 备件匹配情况
-- SELECT
--     COUNT(*) AS total,
--     SUM(CASE WHEN model_id IS NOT NULL THEN 1 ELSE 0 END) AS matched
-- FROM overhaul_spare_part
-- WHERE source = 'model';

-- 4.5 未匹配 source='model' 备件清单
-- SELECT id, item_id, plan_id, name, unit, source
-- FROM overhaul_spare_part
-- WHERE source = 'model'
--   AND model_id IS NULL
-- ORDER BY id;

-- 4.6 编码重复检查
-- SELECT code, COUNT(*) AS cnt
-- FROM equipment_model
-- GROUP BY code
-- HAVING COUNT(*) > 1;
