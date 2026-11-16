-- =====================================================
-- 检查台账模块化：按「检查项类型」区分
-- 1. 叶轮厚度测量 → 五大风机测厚（检查项类型统一改名）
-- 2. inspection_standard 增加 check_item_type，标准值按检查项类型独立
-- =====================================================

-- 1. 记录表：历史数据检查项类型统一改为「五大风机测厚」
UPDATE inspection_record SET check_item_type = '五大风机测厚' WHERE check_item_type = '叶轮厚度测量';
-- 修改默认值
ALTER TABLE inspection_record
    MODIFY COLUMN check_item_type VARCHAR(50) NOT NULL DEFAULT '五大风机测厚' COMMENT '检查项类型: 五大风机测厚/窑尾烟囱测厚等';

-- 2. 标准值表：增加检查项类型字段
ALTER TABLE inspection_standard
    ADD COLUMN check_item_type VARCHAR(50) NOT NULL DEFAULT '五大风机测厚' COMMENT '检查项类型' AFTER id;

-- 3. 现有标准值数据全部归属「五大风机测厚」
UPDATE inspection_standard SET check_item_type = '五大风机测厚';

-- 4. 唯一键改为 (检查项类型, 风机名称, 部位)，使不同检查项可配置同名风机部位
ALTER TABLE inspection_standard DROP INDEX uk_eq_part;
ALTER TABLE inspection_standard
    ADD UNIQUE KEY uk_type_eq_part (check_item_type, equipment_name, part);
