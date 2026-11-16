-- 为参数模板表和设备参数表添加枚举值来源字段编码
-- 用于字段库联动方案：枚举型参数的可选值从字段库动态加载

-- 1. 参数模板表添加 enum_field_code
SET @db_name = DATABASE();

SET @exist1 = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = @db_name
      AND table_name = 'equipment_param_template'
      AND column_name = 'enum_field_code'
);

SET @sql1 = IF(@exist1 = 0,
    'ALTER TABLE equipment_param_template ADD COLUMN enum_field_code VARCHAR(100) NULL COMMENT "枚举值来源字段库字段编码，如 equipment.enum_cooling_method"',
    'SELECT 1'
);
PREPARE stmt1 FROM @sql1;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

-- 2. 设备参数表添加 enum_field_code
SET @exist2 = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = @db_name
      AND table_name = 'equipment_param'
      AND column_name = 'enum_field_code'
);

SET @sql2 = IF(@exist2 = 0,
    'ALTER TABLE equipment_param ADD COLUMN enum_field_code VARCHAR(100) NULL COMMENT "枚举值来源字段库字段编码"',
    'SELECT 1'
);
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
