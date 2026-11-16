-- =====================================================
-- 施工通知单 / 安全许可单 / 验收单 脱离检修记录独立化
-- 背景: 三种单据原先必须依附检修计划/项目才能创建，现改造为可独立创建，
--       检修记录(计划/项目)从"前提条件"降级为"可选关联"。
-- =====================================================

-- 1. 施工通知单 plan_id 改为可空（原 NOT NULL）
ALTER TABLE construction_notice
    MODIFY COLUMN plan_id BIGINT NULL COMMENT '关联大修计划（可选挂靠）';

-- 2. 安全许可单 plan_id / item_id 改为可空（原 NOT NULL）
ALTER TABLE overhaul_safety_permit
    MODIFY COLUMN plan_id BIGINT NULL COMMENT '关联检修计划（可选挂靠）';
ALTER TABLE overhaul_safety_permit
    MODIFY COLUMN item_id BIGINT NULL COMMENT '关联检修项目（可选挂靠）';

-- 3. 新建独立验收单表（脱离检修项目 1:1 绑定）
CREATE TABLE IF NOT EXISTS acceptance_record (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    plan_id BIGINT NULL COMMENT '关联检修计划（可选挂靠）',
    item_id BIGINT NULL COMMENT '关联检修项目（可选挂靠）',
    contract_id BIGINT NULL COMMENT '关联合同ID（可选）',
    contract_no VARCHAR(100) COMMENT '合同编号',
    project_name VARCHAR(300) COMMENT '工程名称',
    contractor VARCHAR(200) COMMENT '施工单位',
    leader VARCHAR(100) COMMENT '负责人',
    address VARCHAR(300) COMMENT '工程详细地址',
    start_date DATE COMMENT '开工日期',
    end_date DATE COMMENT '竣工日期',
    acceptance_date DATE COMMENT '验收日期',
    quantity VARCHAR(500) COMMENT '工程量/验收范围',
    acceptance_json MEDIUMTEXT COMMENT '完整验收单JSON（含照片base64）',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_acceptance_plan_id (plan_id),
    INDEX idx_acceptance_item_id (item_id)
);
