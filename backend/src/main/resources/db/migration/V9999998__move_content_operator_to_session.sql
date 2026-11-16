-- 为 crane_usage_session 增加 content 和 operator 字段（幂等，避免 Flyway 重复执行时报错）
ALTER TABLE crane_usage_session
    ADD COLUMN IF NOT EXISTS content VARCHAR(500) NULL COMMENT '使用内容',
    ADD COLUMN IF NOT EXISTS operator VARCHAR(100) NOT NULL DEFAULT '' COMMENT '负责人';

-- 将历史数据从 crane_usage_record 迁移到其下的所有 session（仅迁移尚未写入的历史数据，幂等）
UPDATE crane_usage_session s
JOIN crane_usage_record r ON s.record_id = r.id
SET s.content = COALESCE(s.content, r.content),
    s.operator = CASE WHEN s.operator IS NULL OR s.operator = '' THEN r.operator ELSE s.operator END
WHERE s.content IS NULL AND (s.operator IS NULL OR s.operator = '');
