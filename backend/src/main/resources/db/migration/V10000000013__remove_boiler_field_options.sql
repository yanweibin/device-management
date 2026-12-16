-- =====================================================
-- 移除锅炉功能：清理字段库中的锅炉专属配置项
--   special_equipment.boiler_type         锅炉类型
--   special_equipment.boiler_inspection_type  锅炉检验类型
--   special_equipment.boiler_internal_nature  锅炉内检性质
--
-- 说明：
--   1. 仅删除字段库配置，不删除 boiler / boiler_inspection_record /
--      boiler_external_inspection / boiler_internal_inspection 等业务表和数据，
--      历史数据表保留，避免不可逆的数据丢失。
--   2. 历史迁移脚本 V7/V8/V11 保持不动，确保 flyway_schema_history 校验通过。
--   3. DELETE 语句天然幂等，可安全重复执行。
-- =====================================================

DELETE FROM field_option
WHERE field_code IN (
    'special_equipment.boiler_type',
    'special_equipment.boiler_inspection_type',
    'special_equipment.boiler_internal_nature'
);

DELETE FROM field_definition
WHERE code IN (
    'special_equipment.boiler_type',
    'special_equipment.boiler_inspection_type',
    'special_equipment.boiler_internal_nature'
);
