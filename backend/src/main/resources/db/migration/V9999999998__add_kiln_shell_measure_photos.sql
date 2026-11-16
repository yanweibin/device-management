-- =====================================================
-- 窑筒体测厚台账：新增「现场检测图片」
-- 主表 kiln_shell_measure 增加 photos 字段，
-- 存图片 URL 列表的 JSON 数组，如 ["/api/files/2026/09/18/xxx.jpg"]；
-- 图片实体落在 uploads/ 目录，通过 /api/files/** 访问（见 WebMvcConfig）。
-- 约定与检查台账 inspection_record.photos 一致：空为 NULL，不写 '[]'。
-- 用 TEXT 而非 VARCHAR(2000)：一条测厚记录的现场照片可能较多
-- （每条 URL 约 45 字符，2000 只能放下 44 张，容易静默截断）。
-- =====================================================

ALTER TABLE kiln_shell_measure
    ADD COLUMN photos TEXT NULL COMMENT '现场检测图片URL列表(JSON数组)' AFTER remark;
