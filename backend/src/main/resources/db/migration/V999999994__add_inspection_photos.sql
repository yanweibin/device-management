-- =====================================================
-- 叶轮厚度测量：每条记录可上传手写单照片
-- 主表 inspection_record 增加 photos 字段，
-- 存照片 URL 列表的 JSON 数组，如 ["/api/files/2026/09/05/xxx.jpg"]
-- =====================================================

ALTER TABLE inspection_record
    ADD COLUMN photos VARCHAR(2000) NULL COMMENT '手写单照片URL列表(JSON数组)' AFTER measure_points;
