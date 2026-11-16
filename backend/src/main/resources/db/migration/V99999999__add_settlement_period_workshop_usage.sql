-- 结算时段新增部门使用时间占比列
ALTER TABLE crane_usage_settlement_period
ADD COLUMN workshop_usage VARCHAR(2000) DEFAULT NULL COMMENT '部门使用时间占比JSON：[{"workshop":"部门名","durationHours":2.5,"proportion":0.625}]';
