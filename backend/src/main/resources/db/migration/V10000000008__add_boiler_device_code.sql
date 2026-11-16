-- 锅炉管理新增「设备代码」字段
ALTER TABLE boiler ADD COLUMN device_code VARCHAR(100) NULL COMMENT '设备代码' AFTER device_no;
