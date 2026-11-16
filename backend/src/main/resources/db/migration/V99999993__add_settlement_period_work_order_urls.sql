-- =====================================================
-- 结算时段新增作业单图片URL字段（幂等）
-- =====================================================

DROP PROCEDURE IF EXISTS add_work_order_urls_if_not_exists;
CREATE PROCEDURE add_work_order_urls_if_not_exists()
BEGIN
    IF NOT EXISTS (
        SELECT * FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'crane_usage_settlement_period'
          AND column_name = 'work_order_urls'
    ) THEN
        ALTER TABLE crane_usage_settlement_period
        ADD COLUMN work_order_urls VARCHAR(2000) DEFAULT NULL COMMENT '作业单图片URL列表（JSON数组）';
    END IF;
END;
CALL add_work_order_urls_if_not_exists();
DROP PROCEDURE add_work_order_urls_if_not_exists;
