-- =====================================================
-- 修复 crane_usage_record.operator / content NOT NULL 导致的插入异常
-- 背景：operator / content 已迁移到 crane_usage_session，
--       但 crane_usage_record 原列仍为 NOT NULL，导致新增记录时报错：
--       Field 'operator' doesn't have a default value
-- 本脚本幂等执行：仅当列存在且当前为 NOT NULL 时才修改。
--
-- 版本号说明：使用 V99999991 以确保在 baseline-version = 999999 时
--             该迁移仍被 Flyway 识别为高于 baseline 并执行。
-- 历史清理：删除可能存在的旧版本号 20260735 记录，避免重命名后
--           validate 阶段因文件缺失而报错。
-- =====================================================

-- 清理旧版本号记录（如果存在），避免重命名文件后 Flyway validate 报错
DELETE FROM flyway_schema_history WHERE version IN ('20260735');

DELIMITER $$

DROP PROCEDURE IF EXISTS fix_crane_record_operator_nullable$$

CREATE PROCEDURE fix_crane_record_operator_nullable()
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'crane_usage_record'
          AND column_name = 'operator'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE crane_usage_record
            MODIFY COLUMN operator VARCHAR(100) NULL COMMENT '负责人（已迁移到 session，保留兼容）';
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'crane_usage_record'
          AND column_name = 'content'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE crane_usage_record
            MODIFY COLUMN content VARCHAR(500) NULL COMMENT '使用内容（已迁移到 session，保留兼容）';
    END IF;
END$$

DELIMITER ;

CALL fix_crane_record_operator_nullable();

DROP PROCEDURE IF EXISTS fix_crane_record_operator_nullable;
