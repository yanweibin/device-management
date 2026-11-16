-- =====================================================
-- 储气罐字段改名：出厂编号 → 产品编号
-- factory_no → product_no
-- =====================================================

ALTER TABLE air_tank RENAME COLUMN factory_no TO product_no;
