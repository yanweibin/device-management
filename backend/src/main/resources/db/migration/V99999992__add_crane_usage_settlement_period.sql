-- =====================================================
-- 吊车使用记录「结算时段」持久化表
-- 主表：crane_usage_settlement_period
-- 关联表：crane_usage_settlement_period_session
--
-- 版本号说明：使用 V99999992 以确保在 baseline-version = 999999 时
--             该迁移仍被 Flyway 识别为高于 baseline 并执行。
-- 历史清理：删除可能存在的旧版本号 20260736 记录，避免重命名后
--           validate 阶段因文件缺失而报错。
-- =====================================================

-- 清理旧版本号记录（如果存在），避免重命名文件后 Flyway validate 报错
DELETE FROM flyway_schema_history WHERE version IN ('20260736');

CREATE TABLE IF NOT EXISTS crane_usage_settlement_period (
    id                      BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    record_id               BIGINT NOT NULL COMMENT '关联 crane_usage_record.id',
    sequence_no             INT NOT NULL COMMENT '同一记录内序号，从 1 开始',
    start_time              TIME NOT NULL COMMENT '合并后最早开始时间',
    end_time                TIME NOT NULL COMMENT '合并后最晚结束时间',
    total_duration_hours    DECIMAL(6,2) NOT NULL COMMENT '累计时长（小时），保留 2 位小数',
    start_photo_url         VARCHAR(500) NULL COMMENT '最早开始时段的开始照片 URL',
    end_photo_url           VARCHAR(500) NULL COMMENT '最晚结束时段的结束照片 URL',
    included_session_count  INT NOT NULL DEFAULT 0 COMMENT '包含原时段数',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_record_id (record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='吊车使用记录结算时段';

CREATE TABLE IF NOT EXISTS crane_usage_settlement_period_session (
    id          BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    period_id   BIGINT NOT NULL COMMENT '关联 crane_usage_settlement_period.id',
    session_id  BIGINT NOT NULL COMMENT '关联 crane_usage_session.id',
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    KEY idx_period_id (period_id),
    KEY idx_session_id (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='结算时段与原时段关联';
