-- 检修方式 + 外协单位 + 验收数据
ALTER TABLE emergency_repair
    ADD COLUMN IF NOT EXISTS repair_method VARCHAR(20) NOT NULL DEFAULT 'self' COMMENT '检修方式: outside(外协)/self(自行)',
    ADD COLUMN IF NOT EXISTS external_contractor_id BIGINT NULL COMMENT '外协单位ID',
    ADD COLUMN IF NOT EXISTS acceptance MEDIUMTEXT NULL COMMENT '验收数据JSON（含照片base64）';
