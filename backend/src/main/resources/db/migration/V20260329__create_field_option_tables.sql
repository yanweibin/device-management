-- =====================================================
-- 统一字段管理模块数据库表结构
-- 创建时间: 2026-03-29
-- 功能: 管理系统中所有下拉选择字段的选项值
-- =====================================================

-- 模块定义表
CREATE TABLE IF NOT EXISTS field_module (
    id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '模块ID',
    code VARCHAR(50) NOT NULL COMMENT '模块编码（唯一）',
    name VARCHAR(100) NOT NULL COMMENT '模块名称',
    description VARCHAR(255) COMMENT '模块描述',
    sort_order INT DEFAULT 0 COMMENT '排序号',
    is_enabled TINYINT(1) DEFAULT 1 COMMENT '是否启用: 1=启用 0=禁用',
    is_system TINYINT(1) DEFAULT 0 COMMENT '是否系统内置: 1=是 0=否（系统内置不可删除）',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_field_module_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='字段管理-模块定义表';

-- 字段定义表
CREATE TABLE IF NOT EXISTS field_definition (
    id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '字段ID',
    module_code VARCHAR(50) NOT NULL COMMENT '所属模块编码',
    code VARCHAR(50) NOT NULL COMMENT '字段编码（唯一，格式: module_code.field_code）',
    name VARCHAR(100) NOT NULL COMMENT '字段名称',
    description VARCHAR(255) COMMENT '字段描述',
    control_type VARCHAR(20) DEFAULT 'select' COMMENT '控件类型: select=下拉选择 radio=单选 checkbox=多选',
    sort_order INT DEFAULT 0 COMMENT '排序号',
    is_enabled TINYINT(1) DEFAULT 1 COMMENT '是否启用: 1=启用 0=禁用',
    is_system TINYINT(1) DEFAULT 0 COMMENT '是否系统内置: 1=是 0=否',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_field_def_code (code),
    KEY idx_field_def_module (module_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='字段管理-字段定义表';

-- 字段选项值表
CREATE TABLE IF NOT EXISTS field_option (
    id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '选项ID',
    field_code VARCHAR(50) NOT NULL COMMENT '所属字段编码',
    label VARCHAR(100) NOT NULL COMMENT '选项显示标签',
    value VARCHAR(100) NOT NULL COMMENT '选项值（存储值）',
    sort_order INT DEFAULT 0 COMMENT '排序号',
    is_enabled TINYINT(1) DEFAULT 1 COMMENT '是否启用: 1=启用 0=禁用',
    is_default TINYINT(1) DEFAULT 0 COMMENT '是否默认选中: 1=是 0=否',
    remark VARCHAR(255) COMMENT '备注说明',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_field_option_field_value (field_code, value),
    KEY idx_field_option_field (field_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='字段管理-选项值表';

-- 初始化系统内置模块
INSERT IGNORE INTO field_module (code, name, description, sort_order, is_system) VALUES
('equipment', '设备管理', '设备清单、设备型号等相关字段', 1, 1),
('maintenance', '维修管理', '检修记录、维修工单等相关字段', 2, 1),
('contract', '合同管理', '合同、项目等相关字段', 3, 1);

-- 初始化设备管理模块字段
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('equipment', 'equipment.category', '设备类别', '设备的分类类别', 'select', 1, 1),
('equipment', 'equipment.status', '设备状态', '设备的运行状态', 'select', 2, 1),
('equipment', 'equipment.quantity_unit', '数量单位', '设备数量的计量单位', 'select', 3, 1);

-- 初始化维修管理模块字段
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('maintenance', 'maintenance.category', '检修类别', '检修工作的类别', 'select', 1, 1),
('maintenance', 'maintenance.status', '检修状态', '检修工作的执行状态', 'select', 2, 1);

-- 初始化合同管理模块字段
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('contract', 'contract.type', '合同类型', '合同的分类类型', 'select', 1, 1),
('contract', 'contract.completion_status', '完成状态', '合同的执行完成状态', 'select', 2, 1);

-- 初始化设备类别选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('equipment.category', '主机', '主机', 1, 1),
('equipment.category', '传动部件', '传动部件', 2, 1),
('equipment.category', '电气仪表', '电气仪表', 3, 1),
('equipment.category', '阀门', '阀门', 4, 1),
('equipment.category', '泵类', '泵类', 5, 1),
('equipment.category', '风机', '风机', 6, 1),
('equipment.category', '压缩机', '压缩机', 7, 1),
('equipment.category', '输送设备', '输送设备', 8, 1),
('equipment.category', '破碎设备', '破碎设备', 9, 1),
('equipment.category', '磨机', '磨机', 10, 1),
('equipment.category', '窑炉', '窑炉', 11, 1),
('equipment.category', '其他', '其他', 99, 1);

-- 初始化设备状态选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('equipment.status', '在用', '1', 1, 1),
('equipment.status', '停用', '0', 2, 1),
('equipment.status', '报废', '-1', 3, 1),
('equipment.status', '维修中', '2', 4, 1),
('equipment.status', '库存', '3', 5, 1);

-- 初始化数量单位选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('equipment.quantity_unit', '台', '台', 1, 1),
('equipment.quantity_unit', '套', '套', 2, 1),
('equipment.quantity_unit', '个', '个', 3, 1),
('equipment.quantity_unit', '米', '米', 4, 1),
('equipment.quantity_unit', '批', '批', 5, 1),
('equipment.quantity_unit', '组', '组', 6, 1),
('equipment.quantity_unit', '件', '件', 7, 1);

-- 初始化检修类别选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('maintenance.category', '外协检修', '外协检修', 1, 1),
('maintenance.category', '内部检修', '内部检修', 2, 1),
('maintenance.category', '合作抢修', '合作抢修', 3, 1),
('maintenance.category', '技改项目', '技改项目', 4, 1),
('maintenance.category', '预防性维护', '预防性维护', 5, 1),
('maintenance.category', '故障维修', '故障维修', 6, 1);

-- 初始化检修状态选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('maintenance.status', '待分配', '待分配', 1, 1),
('maintenance.status', '进行中', '进行中', 2, 1),
('maintenance.status', '待验收', '待验收', 3, 1),
('maintenance.status', '已完成', '已完成', 4, 1),
('maintenance.status', '已验收', '已验收', 5, 1),
('maintenance.status', '已取消', '已取消', 6, 1);

-- 初始化合同类型选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('contract.type', '合作检修合同', '合作检修合同', 1, 1),
('contract.type', '设备采购合同', '设备采购合同', 2, 1),
('contract.type', '技术服务合同', '技术服务合同', 3, 1),
('contract.type', '工程承包合同', '工程承包合同', 4, 1),
('contract.type', '备件采购合同', '备件采购合同', 5, 1);

-- 初始化合同完成状态选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('contract.completion_status', '待执行', '待执行', 1, 1),
('contract.completion_status', '进行中', '进行中', 2, 1),
('contract.completion_status', '已完成', '已完成', 3, 1),
('contract.completion_status', '已验收', '已验收', 4, 1),
('contract.completion_status', '已关闭', '已关闭', 5, 1);
