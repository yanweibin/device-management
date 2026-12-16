-- 新增「叉车管理」台账（特种设备管理子模块）
-- 依据：TSG 81—2022《场（厂）内专用机动车辆安全技术规程》——在用叉车定期检验每 2 年 1 次；
--       广西区特检院（玉林分院）场（厂）内专用机动车辆检验申报表字段。
-- 下次检验日期 = 上次检验日期 + inspection_cycle_config 中「叉车」类别的周期（默认 2 年），前后端计算口径一致。

CREATE TABLE IF NOT EXISTS forklift (
    id                    BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '主键',
    device_code           VARCHAR(64) NOT NULL COMMENT '设备代码（特种设备代码，18位文本）',
    name                  VARCHAR(100) NOT NULL COMMENT '设备名称',
    device_type           VARCHAR(50) NULL COMMENT '设备品种',
    manufacturer          VARCHAR(100) NULL COMMENT '制造单位',
    product_no            VARCHAR(50) NULL COMMENT '产品编号',
    model                 VARCHAR(100) NULL COMMENT '产品型号规格',
    register_no           VARCHAR(50) NULL COMMENT '使用登记证编号',
    plate_no              VARCHAR(50) NULL COMMENT '车牌号（场内/厂内）',
    manufacture_date      DATE NULL COMMENT '制造日期',
    put_into_use_date     DATE NULL COMMENT '投用日期',
    register_date         DATE NULL COMMENT '使用登记日期',
    rated_load            DECIMAL(6,2) NULL COMMENT '额定起重量(t)',
    last_inspection_date  DATE NULL COMMENT '上次检验日期',
    next_inspection_date  DATE NULL COMMENT '下次检验日期（系统自动计算）',
    inspection_result     VARCHAR(20) NULL COMMENT '检验结论',
    report_no             VARCHAR(50) NULL COMMENT '检验报告编号',
    status                VARCHAR(20) NULL DEFAULT '在用' COMMENT '使用状态',
    location              VARCHAR(100) NULL COMMENT '使用地点',
    responsible_person    VARCHAR(50) NULL COMMENT '责任人/安全管理人员',
    remark                VARCHAR(500) NULL COMMENT '备注',
    created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_forklift_device_code (device_code),
    KEY idx_forklift_product_no (product_no),
    KEY idx_forklift_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='叉车设备台账';

-- 字段库：设备品种（Excel 中品种写法不统一，导入时归一到以下选项）
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.forklift_type', '叉车设备品种', '叉车品种分类，用于台账登记与检验申报', 'select', 5, 1);

INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.forklift_type', '内燃平衡重式叉车', '内燃平衡重式叉车', 1, 1),
('special_equipment.forklift_type', '平衡重式叉车', '平衡重式叉车', 2, 1),
('special_equipment.forklift_type', '电动叉车', '电动叉车', 3, 1),
('special_equipment.forklift_type', '前移式叉车', '前移式叉车', 4, 1),
('special_equipment.forklift_type', '其他', '其他', 5, 1);

-- 特种设备类别增加「叉车」，使「定检周期配置」页可选择该类别
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.category', '叉车', '叉车', 4, 1);

-- 预置叉车的定检周期：2 年（TSG 81—2022 第 4.2.1.2 条）
INSERT IGNORE INTO inspection_cycle_config (category, cycle_years) VALUES ('叉车', 2.0);
