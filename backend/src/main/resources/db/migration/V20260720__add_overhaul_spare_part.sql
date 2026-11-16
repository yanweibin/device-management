-- 备品备件表（统一替代 overhaul_item.subItems 和 overhaul_item.materials）
CREATE TABLE IF NOT EXISTS overhaul_spare_part (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    item_id BIGINT NOT NULL COMMENT '检修项目ID',
    plan_id BIGINT NOT NULL COMMENT '检修计划ID',
    name VARCHAR(200) NOT NULL COMMENT '备件名称',
    equipment_id BIGINT COMMENT '来源设备ID（从设备清单获取时）',
    model_id BIGINT COMMENT '来源型号ID（从型号库获取时）',
    source VARCHAR(20) NOT NULL DEFAULT 'manual' COMMENT '来源：equipment/model/manual',
    qty INT NOT NULL DEFAULT 1 COMMENT '数量',
    unit VARCHAR(50) COMMENT '单位',
    type VARCHAR(20) DEFAULT 'replace' COMMENT '类型：replace(更换)/repair(检修)',
    scheduled_date DATE COMMENT '计划到货日期',
    actual_date DATE COMMENT '实际到货日期',
    status VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '状态：pending/ordered/delivered',
    sort_order INT NOT NULL DEFAULT 0 COMMENT '排序',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_item_id (item_id),
    INDEX idx_plan_id (plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='大检修备品备件';

-- 数据迁移：将现有 materials JSON 迁移至新表
-- 注意：旧 subItems 字段结构与新表不完全对应，且数据量通常较小，此处仅迁移 materials
-- 如有需要可手动迁移 subItems
INSERT INTO overhaul_spare_part (item_id, plan_id, name, equipment_id, model_id, source, qty, unit, scheduled_date, actual_date, status)
SELECT
    oi.id AS item_id,
    oi.plan_id,
    COALESCE(json_val.name, '') AS name,
    CASE WHEN json_val.source = 'equipment' THEN json_val.partId ELSE NULL END AS equipment_id,
    CASE WHEN json_val.source = 'model' THEN json_val.partId ELSE NULL END AS model_id,
    COALESCE(json_val.source, 'manual') AS source,
    COALESCE(json_val.qty, 1) AS qty,
    NULLIF(json_val.unit, '') AS unit,
    CASE WHEN json_val.scheduledDate IS NOT NULL AND json_val.scheduledDate != '' THEN STR_TO_DATE(json_val.scheduledDate, '%Y-%m-%d') ELSE NULL END AS scheduled_date,
    CASE WHEN json_val.actualDate IS NOT NULL AND json_val.actualDate != '' THEN STR_TO_DATE(json_val.actualDate, '%Y-%m-%d') ELSE NULL END AS actual_date,
    COALESCE(NULLIF(json_val.status, ''), 'pending') AS status
FROM overhaul_item oi
CROSS JOIN JSON_TABLE(
    COALESCE(NULLIF(oi.materials, ''), '[]'),
    '$[*]' COLUMNS (
        name VARCHAR(200) PATH '$.name',
        partId BIGINT PATH '$.partId',
        source VARCHAR(20) PATH '$.source',
        qty INT PATH '$.qty',
        unit VARCHAR(50) PATH '$.unit',
        scheduledDate VARCHAR(20) PATH '$.scheduledDate',
        actualDate VARCHAR(20) PATH '$.actualDate',
        status VARCHAR(20) PATH '$.status'
    )
) AS json_val
WHERE oi.materials IS NOT NULL AND oi.materials != '' AND oi.materials != '[]';
