-- =====================================================
-- 抢修记录模块建表
-- =====================================================

-- 抢修记录主表
CREATE TABLE IF NOT EXISTS emergency_repair (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    equipment_id BIGINT NULL COMMENT '关联设备ID',
    model_id BIGINT NULL COMMENT '关联设备型号ID',
    record_no VARCHAR(50) NOT NULL COMMENT '抢修编号，如 ER-20260629-001',
    fault_description TEXT NOT NULL COMMENT '故障现象描述',
    fault_cause VARCHAR(500) NULL COMMENT '故障原因分析',
    repair_personnel VARCHAR(200) NOT NULL COMMENT '抢修人员（多人用逗号分隔）',
    repair_start_time DATETIME NOT NULL COMMENT '抢修开始时间（故障发生时间）',
    repair_end_time DATETIME NULL COMMENT '抢修完成时间',
    handling_result TEXT NOT NULL COMMENT '处理结果（含处理措施及恢复情况）',
    status VARCHAR(30) NOT NULL DEFAULT 'completed' COMMENT '状态: pending/in_progress/completed',
    workshop VARCHAR(50) NULL COMMENT '所属车间',
    severity VARCHAR(30) NULL COMMENT '严重程度: critical/major/minor',
    remark TEXT NULL COMMENT '备注',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_record_no (record_no),
    KEY idx_equipment_id (equipment_id),
    KEY idx_model_id (model_id),
    KEY idx_status (status),
    KEY idx_repair_start_time (repair_start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='抢修记录';

-- 更换配件明细表
CREATE TABLE IF NOT EXISTS emergency_repair_part (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    repair_id BIGINT NOT NULL COMMENT '关联抢修记录ID',
    part_name VARCHAR(200) NOT NULL COMMENT '配件名称',
    part_model VARCHAR(200) NULL COMMENT '配件型号/规格',
    quantity INT NOT NULL DEFAULT 1 COMMENT '更换数量',
    unit VARCHAR(20) NOT NULL DEFAULT 'ge' COMMENT '单位',
    part_source VARCHAR(50) NULL COMMENT '配件来源: spare_part/purchase/on_site',
    old_part_condition VARCHAR(200) NULL COMMENT '旧件状态描述',
    remark VARCHAR(300) NULL COMMENT '备注',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    KEY idx_repair_id (repair_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='抢修更换配件明细';
