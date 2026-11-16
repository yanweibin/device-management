-- 删除设备型号库所有专属表
-- equipment 表的 model_id 列保留不做 ALTER TABLE DROP COLUMN（数据已全为 NULL）
DROP TABLE IF EXISTS equipment_model_sync_log;
DROP TABLE IF EXISTS equipment_model_document_log;
DROP TABLE IF EXISTS equipment_model_document_version;
DROP TABLE IF EXISTS equipment_model_document;
DROP TABLE IF EXISTS equipment_model_param;
DROP TABLE IF EXISTS equipment_model;
