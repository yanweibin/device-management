-- =====================================================
-- 测点模板增加「标准值」列：
-- 1. inspection_template 加 standard_value（每个位置行带标准值）
-- 2. 高温风机模板填充标准值：叶片1~13=12 / 耐磨复合衬板(叶片1~13)=9 / 蜗壳(左/右)=10
-- =====================================================

ALTER TABLE inspection_template
    ADD COLUMN standard_value DECIMAL(6,2) NULL COMMENT '标准值 mm' AFTER position_no;

-- 高温风机模板标准值
UPDATE inspection_template SET standard_value = 12.00
WHERE check_item_type = '五大风机测厚' AND equipment_name = '高温风机' AND part = '叶片';

UPDATE inspection_template SET standard_value = 9.00
WHERE check_item_type = '五大风机测厚' AND equipment_name = '高温风机' AND part = '耐磨复合衬板';

UPDATE inspection_template SET standard_value = 10.00
WHERE check_item_type = '五大风机测厚' AND equipment_name = '高温风机' AND part = '蜗壳';
