-- 移除设备型号管理功能
-- 1. 清除设备的型号关联
UPDATE equipment SET model_id = NULL WHERE model_id IS NOT NULL;

-- 2. 删除型号相关表（注意外键依赖顺序：先删子表再删父表）
DROP TABLE IF EXISTS equipment_model_document_log;
DROP TABLE IF EXISTS equipment_model_document_version;
DROP TABLE IF EXISTS equipment_model_document;
DROP TABLE IF EXISTS equipment_model;

-- 注：equipment 表的 model_id 列保留（避免 ALTER TABLE 风险），但所有值已置 NULL
-- 后续如需删除该列，可单独迁移
