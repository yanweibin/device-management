-- =====================================================
-- 窑头排风机模板（「部位为列」布局）+ 模板布局/区块字段
--
-- 1. inspection_template 增加：
--    layout        布局标记：row-position(默认，行=部位-位置 / 列=测点) | col-part(行=位置 / 列=部位)
--    block_name    区块名，col-part 下用于分区（主体 / 蜗壳Q345），空视为单区块
--    material_note 顶部材质说明横条（跨所有数据列），区块级
-- 2. 预置窑头排风机模板：
--    主体区块   5 个部位 × 叶片1~11，标准厚度 7 / 7 / 21 / 7 / 7，
--               材质说明 STRENX7700E（等同国产700MPa高强钢）
--    蜗壳Q345   左蜗壳 / 右蜗壳 2 行，标准厚度留空（NULL）
-- 3. 同步「标准值配置」：窑头排风机部位改为上述 5 个部位 + 蜗壳Q345
-- =====================================================

-- 1. 模板布局 / 区块 / 材质说明字段
ALTER TABLE inspection_template
    ADD COLUMN layout VARCHAR(20) NOT NULL DEFAULT 'row-position'
        COMMENT '矩阵布局: row-position=行位置列测点 / col-part=行位置列部位' AFTER equipment_name,
    ADD COLUMN block_name VARCHAR(50) NULL
        COMMENT '区块名（col-part 下分区，如 主体/蜗壳Q345）' AFTER measure_points,
    ADD COLUMN material_note VARCHAR(200) NULL
        COMMENT '顶部材质说明（跨所有数据列的横条）' AFTER block_name;

-- 2.1 主体区块：5 个部位 × 叶片1~11（sort_no = 部位序号*100 + 叶片序号）
INSERT INTO inspection_template
    (check_item_type, equipment_name, layout, part, position_no, standard_value, block_name, material_note, sort_no)
SELECT '五大风机测厚', '窑头排风机', 'col-part', p.part, CONCAT('叶片', s.n), p.std,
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

-- 2.2 蜗壳Q345 对比区块：2 行整行录入，标准厚度留空
INSERT INTO inspection_template
    (check_item_type, equipment_name, layout, part, position_no, standard_value, block_name, material_note, sort_no) VALUES
('五大风机测厚', '窑头排风机', 'col-part', '蜗壳Q345', '左蜗壳', NULL, '蜗壳Q345', 'Q345', 601),
('五大风机测厚', '窑头排风机', 'col-part', '蜗壳Q345', '右蜗壳', NULL, '蜗壳Q345', 'Q345', 602);

-- 3. 同步「标准值配置」：部位名与模板对齐，材质用于自动带出、标准值用于阈值判定
DELETE FROM inspection_standard
WHERE check_item_type = '五大风机测厚' AND equipment_name = '窑头排风机';

INSERT INTO inspection_standard
    (check_item_type, equipment_name, part, position_no, material, standard_value, qualified_threshold) VALUES
('五大风机测厚', '窑头排风机', '叶片衬板a', NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑头排风机', '叶片a',     NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑头排风机', '中盘',       NULL, 'STRENX7700E（等同国产700MPa高强钢）', 21.00, 30.00),
('五大风机测厚', '窑头排风机', '叶片b',     NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑头排风机', '叶片衬板b', NULL, 'STRENX7700E（等同国产700MPa高强钢）', 7.00, 30.00),
('五大风机测厚', '窑头排风机', '蜗壳Q345',  NULL, 'Q345', 10.00, 30.00);
