-- =====================================================
-- 吊车使用记录模块建表
-- 表头 crane_usage_record（同一天 + 同一车牌号 = 一条记录）
-- 明细 crane_usage_session（一对多，照片以 URL 列存储，非独立表）
-- =====================================================

-- 表头：一条记录 = 同一天 + 同一车牌号
CREATE TABLE IF NOT EXISTS crane_usage_record (
    id          BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    use_date    DATE NOT NULL COMMENT '使用日期',
    plate_no    VARCHAR(20) NOT NULL COMMENT '车牌号',
    workshop    VARCHAR(50) NULL COMMENT '使用部门，引用 maintenance.workshop 的 code',
    spec        VARCHAR(200) NULL COMMENT '规格',
    operator    VARCHAR(100) NOT NULL COMMENT '负责人',
    content     VARCHAR(500) NULL COMMENT '使用内容',
    remark      TEXT NULL COMMENT '备注',
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_use_date (use_date),
    KEY idx_plate_no (plate_no),
    KEY idx_workshop (workshop)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='吊车使用记录（表头）';

-- 明细：一对多，依附于 record；照片以 URL 存储
CREATE TABLE IF NOT EXISTS crane_usage_session (
    id              BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    record_id       BIGINT NOT NULL COMMENT '关联 crane_usage_record.id',
    start_time      TIME NOT NULL COMMENT '开始时间（当日时刻 HH:mm）',
    end_time        TIME NOT NULL COMMENT '结束时间（当日时刻 HH:mm）',
    duration_hours  DECIMAL(5,1) NULL COMMENT '使用时长(小时)，后端按 end-start 自动算，保留1位',
    start_photo_url VARCHAR(500) NULL COMMENT '开始照片URL',
    end_photo_url   VARCHAR(500) NULL COMMENT '结束照片URL',
    work_order_url  VARCHAR(500) NULL COMMENT '作业单照片URL',
    sort_order      INT NOT NULL DEFAULT 0 COMMENT '时段排序',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_record_id (record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='吊车使用时段明细';
