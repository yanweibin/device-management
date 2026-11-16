-- =====================================================
-- 件型选项更换：重命名标准件→通用标准件、禁用主机/辅机、新增结构件和非标件
-- 创建时间: 2026-07-21
-- 说明: value 编码延续数字方式，保证现有设备数据无缝兼容
--   实际数据库中「主机」「辅机」通过前端快捷添加功能录入，
--   其 value 为中文文本（'主机'/'辅机'）而非迁移脚本中的数字 '3'。
--   本次迁移按实际 DB 值操作，同时禁用不在新方案中的「辅机」。
-- =====================================================

-- 1. 重命名「标准件」为「通用标准件」(value='0' 不变，保证数据兼容)，调整排序
UPDATE field_option SET label = '通用标准件', sort_order = 1, updated_at = NOW()
WHERE field_code = 'equipment.part_type' AND value = '0';

-- 2. 调整「易损件」排序 (value='1' 不变)
UPDATE field_option SET sort_order = 2, updated_at = NOW()
WHERE field_code = 'equipment.part_type' AND value = '1';

-- 3. 调整「关键件」排序 (value='2' 不变)
UPDATE field_option SET sort_order = 3, updated_at = NOW()
WHERE field_code = 'equipment.part_type' AND value = '2';

-- 4. 禁用「主机」(value='主机'，保留历史数据，前端选项列表不显示)，排序置后
--    注：DB 实际 value 为 '主机'（前端快捷添加），非迁移脚本中的 '3'
--    现有 5 条设备记录 part_type='主机' 不受影响
UPDATE field_option SET is_enabled = 0, sort_order = 98, updated_at = NOW()
WHERE field_code = 'equipment.part_type' AND value = '主机';

-- 5. 禁用「辅机」(value='辅机'，不在新方案中，无设备引用，禁用保留历史)
UPDATE field_option SET is_enabled = 0, sort_order = 99, updated_at = NOW()
WHERE field_code = 'equipment.part_type' AND value = '辅机';

-- 6. 新增「结构件」(value='4')
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled, is_default) VALUES
('equipment.part_type', '结构件', '4', 5, 1, 0);

-- 7. 新增「非标件」(value='5')
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled, is_default) VALUES
('equipment.part_type', '非标件', '5', 6, 1, 0);
