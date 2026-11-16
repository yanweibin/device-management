-- =====================================================
-- 窑筒体厚度测量台账（定期测量）
-- 一条记录 = 一次定期测厚；明细一行 = 某节段的某一组测点（4 个测量点）
-- 说明：窑筒体节段固定 33 节、每节 3 行（3 组），亦可在「节段设置」中自定义，
--       故明细表按「节段序号 + 组序号」存储，节段名称/厚度随行冗余，便于按节段做趋势查询。
-- =====================================================

-- 测量记录主表（台账表头）
CREATE TABLE IF NOT EXISTS kiln_shell_measure (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    measure_date DATE NULL COMMENT '测量日期',
    drafter VARCHAR(50) NULL COMMENT '制表人',
    section_count INT NOT NULL DEFAULT 0 COMMENT '节段数',
    group_count INT NOT NULL DEFAULT 0 COMMENT '测点组总数',
    filled_group_count INT NOT NULL DEFAULT 0 COMMENT '四点填全的组数',
    warn_group_count INT NOT NULL DEFAULT 0 COMMENT '磨损量 > 30% 的组数',
    negative_group_count INT NOT NULL DEFAULT 0 COMMENT '磨损量为负（实测 > 原厚度）的组数',
    notes TEXT NULL COMMENT '底部「监测点定义及测量说明」文字',
    remark VARCHAR(500) NULL COMMENT '备注',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_measure_date (measure_date),
    KEY idx_drafter (drafter)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='窑筒体厚度测量记录（主表，一条=一次定期测厚）';

-- 测点明细表（子表，一行 = 一节段的一组测点）
CREATE TABLE IF NOT EXISTS kiln_shell_measure_item (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    measure_id BIGINT NOT NULL COMMENT '所属测量记录ID',
    section_seq INT NOT NULL COMMENT '节段序号，1..N（窑尾 → 窑头）',
    section_name VARCHAR(100) NULL COMMENT '节段名称，如 第6节（三档轮带）',
    original_thickness DECIMAL(6,2) NULL COMMENT '原厚度 mm',
    expected_thickness DECIMAL(6,2) NULL COMMENT '期望厚度 mm',
    group_index INT NOT NULL DEFAULT 1 COMMENT '组序号（该节段第几行，从 1 起）',
    p1 DECIMAL(6,2) NULL COMMENT '测量点1（0°）实测 mm',
    p2 DECIMAL(6,2) NULL COMMENT '测量点2（90°）实测 mm',
    p3 DECIMAL(6,2) NULL COMMENT '测量点3（180°）实测 mm',
    p4 DECIMAL(6,2) NULL COMMENT '测量点4（270°）实测 mm',
    avg_value DECIMAL(6,2) NULL COMMENT '四点平均值 mm（四点填全才有值）',
    wear_percent DECIMAL(6,2) NULL COMMENT '磨损量% =（原厚度 - 四点平均）/ 原厚度 × 100',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_measure_id (measure_id),
    KEY idx_measure_section (measure_id, section_seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='窑筒体测点明细（子表，一行=一节段的一组测点）';
