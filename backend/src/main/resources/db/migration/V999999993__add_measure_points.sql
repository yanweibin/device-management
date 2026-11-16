-- =====================================================
-- 叶轮厚度测量：测点列可自定义名称 + 可增删
-- 主表 inspection_record 增加 measure_points 字段，
-- 存测点列名列表的 JSON 数组，如 ["测点1","测点2","测点3"]
-- =====================================================

ALTER TABLE inspection_record
    ADD COLUMN measure_points VARCHAR(500) NULL COMMENT '测点列名列表(JSON数组), 如 ["测点1","测点2","测点3"]' AFTER remark;
