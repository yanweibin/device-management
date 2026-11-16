-- =====================================================
-- 窑尾排风机模板 = 窑头排风机模板（用户确认「与窑头完全一致」）
--
-- 主体区块：5 个部位 × 叶片1~叶片11，标准厚度 7 / 7 / 21 / 7 / 7
--           部位从左到右：叶片衬板a / 叶片a / 中盘 / 叶片b / 叶片衬板b
--           材质说明横条：STRENX7700E（等同国产700MPa高强钢）
-- 蜗壳Q345 对照区块：左蜗壳 / 右蜗壳 × 测点1/2/3，标准厚度 10
--
-- 注意：主体区块行的 measure_points 必须留空（NULL），
--       否则会被 getTemplate 判成「测点为列」区块（见 V9999999993 的说明）。
-- =====================================================

-- 1. 主体区块：5 个部位 × 叶片1~叶片11（sort_no = 部位序号*100 + 叶片序号）
INSERT INTO inspection_template
    (check_item_type, equipment_name, layout, part, position_no, standard_value, block_name, material_note, sort_no)
SELECT '五大风机测厚', '窑尾排风机', 'col-part', p.part, CONCAT('叶片', s.n), p.std,
       '主体', 'STRENX7700E（等同国产700MPa高强钢）', p.ord * 100 + s.n
FROM (
    SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
    UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11
) s
CROSS JOIN (
    SELECT '叶片衬板a' AS part, 7.00 AS std, 1 AS ord
    UNION ALL SELECT '叶片a', 7.00, 2
    UNION ALL SELECT '中盘', 21.00, 3
    UNION ALL SELECT '叶片b', 7.00, 4
    UNION ALL SELECT '叶片衬板b', 7.00, 5
) p;

-- 2. 蜗壳Q345 对照区块：2 行 × 3 个测点列，标准厚度 10
INSERT INTO inspection_template
    (check_item_type, equipment_name, layout, part, position_no, standard_value, measure_points, block_name, material_note, sort_no) VALUES
('五大风机测厚', '窑尾排风机', 'col-part', '蜗壳Q345', '左蜗壳', 10.00, '["测点1","测点2","测点3"]', '蜗壳Q345', 'Q345', 601),
('五大风机测厚', '窑尾排风机', 'col-part', '蜗壳Q345', '右蜗壳', 10.00, '["测点1","测点2","测点3"]', '蜗壳Q345', 'Q345', 602);

-- 3. 同步「标准值配置」：部位名与模板对齐（材质用于自动带出、标准值用于阈值判定）
--    原窑尾排风机的 叶片(6.00) / 蜗壳(8.00) 两行作废，改为下面 6 行
DELETE FROM inspection_standard
WHERE check_item_type = '五大风机测厚' AND equipment_name = '窑尾排风机';

INSERT INTO inspection_standard
    (check_item_type, equipment_name, part, position_no, material, standard_value, qualified_threshold) VALUES
('五大风机测厚', '窑尾排风机', '叶片衬板a', NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑尾排风机', '叶片a',     NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑尾排风机', '中盘',       NULL, 'STRENX7700E（等同国产700MPa高强钢）', 21.00, 30.00),
('五大风机测厚', '窑尾排风机', '叶片b',     NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑尾排风机', '叶片衬板b', NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑尾排风机', '蜗壳Q345',  NULL, 'Q345', 10.00, 30.00);
