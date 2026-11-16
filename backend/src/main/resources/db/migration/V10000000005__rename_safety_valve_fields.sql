-- =====================================================
-- 安全阀字段改名（对齐导入模板）
-- 1. valve_no（编号/位号）→ factory_no（出厂编号）
-- 2. certificate_no（证书编号）→ report_no（报告编号）
-- =====================================================

ALTER TABLE safety_valve RENAME COLUMN valve_no TO factory_no;
ALTER TABLE safety_valve RENAME COLUMN certificate_no TO report_no;
