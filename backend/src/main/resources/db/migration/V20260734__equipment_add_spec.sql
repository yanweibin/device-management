-- P1/P2 补充：为 equipment 表增加 spec 字段，以支持型号 spec 同步到设备
ALTER TABLE `equipment` ADD COLUMN `spec` VARCHAR(500) NULL AFTER `model`;
