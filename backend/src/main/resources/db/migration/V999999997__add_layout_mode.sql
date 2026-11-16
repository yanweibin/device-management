-- =====================================================
-- 检查台账：测量记录支持矩阵布局模式（行列互换）
-- layout_mode:
--   row-position = 行=位置 · 列=测点（默认，原布局）
--   row-point    = 行=测点 · 列=位置（转置）
-- 每条测量记录独立保存自己的布局，编辑时还原
-- =====================================================

ALTER TABLE inspection_record
    ADD COLUMN layout_mode VARCHAR(20) NOT NULL DEFAULT 'row-position'
    COMMENT '矩阵布局: row-position=行位置列测点 / row-point=行测点列位置' AFTER photos;
