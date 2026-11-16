-- 补全高频查询缺失索引（兼容 MySQL 8.0）
-- V99999996

-- 合作单位按名称搜索
SELECT IF(
    (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'partner' AND index_name = 'idx_partner_name') = 0,
    'CREATE INDEX idx_partner_name ON partner(name)',
    'SELECT 1'
) INTO @sql;
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 检修计划按状态 + 开始日期筛选
SELECT IF(
    (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'overhaul_plan' AND index_name = 'idx_overhaul_plan_status_start_date') = 0,
    'CREATE INDEX idx_overhaul_plan_status_start_date ON overhaul_plan(status, start_date)',
    'SELECT 1'
) INTO @sql;
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 抢修记录按状态 + 创建时间筛选
SELECT IF(
    (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'emergency_repair' AND index_name = 'idx_emergency_repair_status_created_at') = 0,
    'CREATE INDEX idx_emergency_repair_status_created_at ON emergency_repair(status, created_at)',
    'SELECT 1'
) INTO @sql;
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 吊车使用记录按日期筛选
SELECT IF(
    (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'crane_usage_record' AND index_name = 'idx_crane_usage_record_date') = 0,
    'CREATE INDEX idx_crane_usage_record_date ON crane_usage_record(use_date)',
    'SELECT 1'
) INTO @sql;
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 吊车使用记录按车牌 + 日期复合查询
SELECT IF(
    (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'crane_usage_record' AND index_name = 'idx_crane_usage_record_plate_date') = 0,
    'CREATE INDEX idx_crane_usage_record_plate_date ON crane_usage_record(plate_no, use_date)',
    'SELECT 1'
) INTO @sql;
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 合同按类型筛选
SELECT IF(
    (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'contract' AND index_name = 'idx_contract_type') = 0,
    'CREATE INDEX idx_contract_type ON contract(type)',
    'SELECT 1'
) INTO @sql;
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
