-- 账号登录验证 + 分组/账号权限分配（RBAC）
-- V10000000018
-- 权限目录（模块 + 功能）由后端 PermissionCatalog 统一维护，本表只保存授权关系。
-- 默认管理员：admin / admin123（首次登录后请及时修改密码）

CREATE TABLE IF NOT EXISTS sys_account_group (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    group_name VARCHAR(100) NOT NULL COMMENT '分组名称',
    description VARCHAR(500) DEFAULT NULL COMMENT '分组说明',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_group_name (group_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='账号分组';

CREATE TABLE IF NOT EXISTS sys_account (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL COMMENT '登录账号',
    password_hash VARCHAR(255) NOT NULL COMMENT '密码散列(PBKDF2)',
    display_name VARCHAR(100) DEFAULT NULL COMMENT '姓名/显示名',
    group_id BIGINT DEFAULT NULL COMMENT '所属账号分组',
    is_admin TINYINT NOT NULL DEFAULT 0 COMMENT '是否超级管理员: 1是 0否',
    status TINYINT NOT NULL DEFAULT 1 COMMENT '状态: 1启用 0禁用',
    remark VARCHAR(500) DEFAULT NULL COMMENT '备注',
    last_login_at DATETIME DEFAULT NULL COMMENT '最后登录时间',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_username (username),
    KEY idx_group_id (group_id),
    KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='系统账号';

CREATE TABLE IF NOT EXISTS sys_group_permission (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    group_id BIGINT NOT NULL COMMENT '账号分组ID',
    permission_code VARCHAR(100) NOT NULL COMMENT '权限编码 模块:功能',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    UNIQUE KEY uk_group_perm (group_id, permission_code),
    KEY idx_group_id (group_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='账号分组权限';

CREATE TABLE IF NOT EXISTS sys_account_permission (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    account_id BIGINT NOT NULL COMMENT '账号ID',
    permission_code VARCHAR(100) NOT NULL COMMENT '权限编码 模块:功能（账号独立授权）',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    UNIQUE KEY uk_account_perm (account_id, permission_code),
    KEY idx_account_id (account_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='账号独立权限';

-- 默认管理员分组
INSERT INTO sys_account_group (id, group_name, description)
SELECT 1, '系统管理员组', '拥有系统全部模块与功能权限'
WHERE NOT EXISTS (SELECT 1 FROM sys_account_group WHERE group_name = '系统管理员组');

-- 默认管理员账号（admin / admin123，PBKDF2-HMAC-SHA256 120000 次迭代）
INSERT INTO sys_account (id, username, password_hash, display_name, group_id, is_admin, status, remark)
SELECT 1, 'admin', 'pbkdf2$120000$FBWmKx2PMLmuHTUWekh2tA==$fZfBwdqXSxzviP9HB96xd6zBycfaqUaPUy0e8J3eGas=', '系统管理员', 1, 1, 1, '系统内置超级管理员账号'
WHERE NOT EXISTS (SELECT 1 FROM sys_account WHERE username = 'admin');

-- 管理员分组默认拥有全部权限（与 PermissionCatalog 保持一致）
INSERT IGNORE INTO sys_group_permission (group_id, permission_code)
SELECT g.id, p.code
FROM sys_account_group g
JOIN (
    SELECT 'dashboard:view' AS code
    UNION ALL SELECT 'equipment:view'
    UNION ALL SELECT 'equipment:create'
    UNION ALL SELECT 'equipment:update'
    UNION ALL SELECT 'equipment:delete'
    UNION ALL SELECT 'equipment:export'
    UNION ALL SELECT 'equipment:archive'
    UNION ALL SELECT 'generic_equipment:view'
    UNION ALL SELECT 'generic_equipment:create'
    UNION ALL SELECT 'generic_equipment:update'
    UNION ALL SELECT 'generic_equipment:delete'
    UNION ALL SELECT 'generic_equipment:import'
    UNION ALL SELECT 'generic_equipment:export'
    UNION ALL SELECT 'generic_equipment:sync'
    UNION ALL SELECT 'overhaul:view'
    UNION ALL SELECT 'overhaul:create'
    UNION ALL SELECT 'overhaul:update'
    UNION ALL SELECT 'overhaul:delete'
    UNION ALL SELECT 'overhaul:export'
    UNION ALL SELECT 'notices:view'
    UNION ALL SELECT 'notices:create'
    UNION ALL SELECT 'notices:update'
    UNION ALL SELECT 'notices:delete'
    UNION ALL SELECT 'notices:export'
    UNION ALL SELECT 'acceptance:view'
    UNION ALL SELECT 'acceptance:create'
    UNION ALL SELECT 'acceptance:update'
    UNION ALL SELECT 'acceptance:delete'
    UNION ALL SELECT 'acceptance:export'
    UNION ALL SELECT 'spare_parts_overview:view'
    UNION ALL SELECT 'spare_parts_overview:export'
    UNION ALL SELECT 'emergency_repair:view'
    UNION ALL SELECT 'emergency_repair:create'
    UNION ALL SELECT 'emergency_repair:update'
    UNION ALL SELECT 'emergency_repair:delete'
    UNION ALL SELECT 'emergency_repair:acceptance'
    UNION ALL SELECT 'crane_usage:view'
    UNION ALL SELECT 'crane_usage:create'
    UNION ALL SELECT 'crane_usage:update'
    UNION ALL SELECT 'crane_usage:delete'
    UNION ALL SELECT 'crane_usage:export'
    UNION ALL SELECT 'crane_usage:settle'
    UNION ALL SELECT 'spare_parts:view'
    UNION ALL SELECT 'spare_parts:create'
    UNION ALL SELECT 'spare_parts:update'
    UNION ALL SELECT 'spare_parts:delete'
    UNION ALL SELECT 'inspection:view'
    UNION ALL SELECT 'inspection:create'
    UNION ALL SELECT 'inspection:update'
    UNION ALL SELECT 'inspection:delete'
    UNION ALL SELECT 'inspection:export'
    UNION ALL SELECT 'inspection:config'
    UNION ALL SELECT 'air_tank:view'
    UNION ALL SELECT 'air_tank:create'
    UNION ALL SELECT 'air_tank:update'
    UNION ALL SELECT 'air_tank:delete'
    UNION ALL SELECT 'air_tank:import'
    UNION ALL SELECT 'air_tank:export'
    UNION ALL SELECT 'air_tank:bind'
    UNION ALL SELECT 'safety_valve:view'
    UNION ALL SELECT 'safety_valve:create'
    UNION ALL SELECT 'safety_valve:update'
    UNION ALL SELECT 'safety_valve:delete'
    UNION ALL SELECT 'safety_valve:import'
    UNION ALL SELECT 'safety_valve:export'
    UNION ALL SELECT 'pressure_gauge:view'
    UNION ALL SELECT 'pressure_gauge:create'
    UNION ALL SELECT 'pressure_gauge:update'
    UNION ALL SELECT 'pressure_gauge:delete'
    UNION ALL SELECT 'pressure_gauge:import'
    UNION ALL SELECT 'pressure_gauge:export'
    UNION ALL SELECT 'forklift:view'
    UNION ALL SELECT 'forklift:create'
    UNION ALL SELECT 'forklift:update'
    UNION ALL SELECT 'forklift:delete'
    UNION ALL SELECT 'forklift:import'
    UNION ALL SELECT 'forklift:export'
    UNION ALL SELECT 'boiler:view'
    UNION ALL SELECT 'boiler:create'
    UNION ALL SELECT 'boiler:update'
    UNION ALL SELECT 'boiler:delete'
    UNION ALL SELECT 'boiler:import'
    UNION ALL SELECT 'boiler:export'
    UNION ALL SELECT 'boiler:inspection'
    UNION ALL SELECT 'inspection_cycle_config:view'
    UNION ALL SELECT 'inspection_cycle_config:create'
    UNION ALL SELECT 'inspection_cycle_config:update'
    UNION ALL SELECT 'inspection_cycle_config:delete'
    UNION ALL SELECT 'supplier:view'
    UNION ALL SELECT 'supplier:create'
    UNION ALL SELECT 'supplier:update'
    UNION ALL SELECT 'supplier:delete'
    UNION ALL SELECT 'contract:view'
    UNION ALL SELECT 'contract:create'
    UNION ALL SELECT 'contract:update'
    UNION ALL SELECT 'contract:delete'
    UNION ALL SELECT 'contract:export'
    UNION ALL SELECT 'field_management:view'
    UNION ALL SELECT 'field_management:create'
    UNION ALL SELECT 'field_management:update'
    UNION ALL SELECT 'field_management:delete'
    UNION ALL SELECT 'param_templates:view'
    UNION ALL SELECT 'param_templates:create'
    UNION ALL SELECT 'param_templates:update'
    UNION ALL SELECT 'param_templates:delete'
    UNION ALL SELECT 'param_templates:import'
    UNION ALL SELECT 'param_templates:export'
    UNION ALL SELECT 'device_category:view'
    UNION ALL SELECT 'device_category:create'
    UNION ALL SELECT 'device_category:update'
    UNION ALL SELECT 'device_category:delete'
    UNION ALL SELECT 'operation_log:view'
    UNION ALL SELECT 'account_management:view'
    UNION ALL SELECT 'account_management:create'
    UNION ALL SELECT 'account_management:update'
    UNION ALL SELECT 'account_management:delete'
    UNION ALL SELECT 'account_management:reset_password'
    UNION ALL SELECT 'account_management:assign'
    UNION ALL SELECT 'permission_management:view'
    UNION ALL SELECT 'permission_management:create'
    UNION ALL SELECT 'permission_management:update'
    UNION ALL SELECT 'permission_management:delete'
    UNION ALL SELECT 'permission_management:assign'
) p ON 1 = 1
WHERE g.group_name = '系统管理员组';
