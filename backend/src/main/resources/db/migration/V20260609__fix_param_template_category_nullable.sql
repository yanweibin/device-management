-- 修复：参数模板新增报错 "Field 'category' doesn't have a default value"
-- 根因：前端已将 category 替换为 standardCategoryCode，但数据库 category 列仍为 NOT NULL 无默认值
-- MyBatis-Plus 跳过 null 字段，导致 INSERT 语句不含 category 列，MySQL 拒绝

-- 1. 删除旧的 (category, param_key) 唯一约束（实际索引名为 uk_category_key）
ALTER TABLE equipment_param_template DROP INDEX uk_category_key;

-- 2. category 改为允许 NULL（已废弃，改用 standard_category_code 作为分类标识）
ALTER TABLE equipment_param_template MODIFY COLUMN category VARCHAR(50) DEFAULT NULL COMMENT '设备类别（已废弃，改用 standard_category_code）';

-- 3. 在 standard_category_code + param_key 上建唯一约束（确保同标准类别下参数名唯一）
ALTER TABLE equipment_param_template ADD UNIQUE KEY uk_standard_code_param_key (standard_category_code, param_key);
