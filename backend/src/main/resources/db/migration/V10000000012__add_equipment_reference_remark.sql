-- 设备引用关系增加配件备注（用途/使用位置，如：用于活动端、用于自由端）
-- 可空，兼容已有引用数据
ALTER TABLE equipment_reference
    ADD COLUMN remark VARCHAR(500) NULL COMMENT '配件备注（用途/使用位置）' AFTER is_primary;
