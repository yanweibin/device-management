-- 储气罐定期检验自动计算：上次定期检验日期 + 定检周期（按设备类别统一配置）
-- 1. air_tank 新增「上次定期检验日期」（下次定期检验日期已有列，改为留空时自动计算、可手动覆盖）
ALTER TABLE air_tank ADD COLUMN last_inspection_date DATE NULL COMMENT '上次定期检验日期';

-- 2. 预置「储气罐」类别定检周期 3 年（TSG 21-2015 固定式压力容器定期检验周期一般 3~6 年，可在配置页调整）
INSERT IGNORE INTO inspection_cycle_config (category, cycle_years) VALUES ('储气罐', 3.0);
