-- =====================================================
-- 烟囱厚度检测标准测点：inspection_standard 增加标高字段
-- 1. 新增 position_no（位置/标高）
-- 2. 唯一键加入 position_no，使同一检测点不同标高可并存
-- 3. 初始化 9 个烟囱厚度检测标准测点（源自 2026-09-06 记录）
-- =====================================================

-- 1. 增加标高字段
ALTER TABLE inspection_standard
    ADD COLUMN position_no VARCHAR(50) NULL COMMENT '位置/标高（烟囱厚度检测等）' AFTER part;

-- 2. 唯一键改为 (检查项类型, 设备, 部位, 标高)，兼容同一检测点多个标高
ALTER TABLE inspection_standard DROP INDEX uk_type_eq_part;
ALTER TABLE inspection_standard
    ADD UNIQUE KEY uk_type_eq_part_pos (check_item_type, equipment_name, part, position_no);

-- 3. 初始化烟囱厚度检测标准测点（原厚度为固定值，测量数值录入时填写）
INSERT INTO inspection_standard (check_item_type, equipment_name, part, position_no, standard_value, qualified_threshold) VALUES
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', 'C1平台', '107.8（8FL）', 10.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', 'C2平台', '94.8（7FL）', 12.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', 'C3平台', '80.8（6FL）', 12.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', 'C4平台', '66.8（5FL）', 12.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', 'C5平台', '52.8（4FL）', 12.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', 'C6平台', '37.8（3FL）', 16.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', 'C6平台', '23.8（3FL）', 16.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', '煤磨出风管', NULL, 8.00, 30.00),
('烟囱厚度检测', '窑尾烟囱和煤磨烟囱', '煤磨出风管', NULL, 8.00, 30.00);
