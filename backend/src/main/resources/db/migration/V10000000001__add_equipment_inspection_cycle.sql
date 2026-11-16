-- 设备台账：定期检验（上次定期检验日期 + 按设备类别统一配置的定检周期）
-- 1. equipment 表新增「上次定期检验日期」（下次定期检验日期为计算字段，不落库）
ALTER TABLE equipment ADD COLUMN last_inspection_date DATE NULL COMMENT '上次定期检验日期';

-- 2. 定检周期配置表：设备类别 → 定检周期（年，保留1位小数），所有该类别设备自动继承
CREATE TABLE IF NOT EXISTS inspection_cycle_config (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    category    VARCHAR(50)  NOT NULL COMMENT '设备类别（= equipment.category 值）',
    cycle_years DECIMAL(4,1) NOT NULL COMMENT '定检周期（年，保留1位小数）',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_category (category)
) COMMENT '设备定检周期配置（按设备类别统一维护，设备自动继承）';
