-- 操作日志表
-- V99999998

CREATE TABLE IF NOT EXISTS operation_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL COMMENT '操作人',
    operation_type VARCHAR(50) NOT NULL COMMENT '操作类型: CREATE/UPDATE/DELETE',
    target_type VARCHAR(50) NOT NULL COMMENT '目标类型: equipment/contract/overhaul_plan/emergency_repair 等',
    target_id BIGINT DEFAULT NULL COMMENT '目标ID',
    target_name VARCHAR(500) DEFAULT NULL COMMENT '目标名称',
    details TEXT DEFAULT NULL COMMENT '操作详情',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '操作时间',
    KEY idx_username (username),
    KEY idx_target_type (target_type),
    KEY idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='操作日志';
