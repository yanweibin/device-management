ALTER TABLE overhaul_item ADD COLUMN phase VARCHAR(20) DEFAULT 'prepare' COMMENT '阶段：prepare/working/acceptance/done';
ALTER TABLE overhaul_item ADD COLUMN acceptance TEXT COMMENT '验收结论 JSON：{"conclusion":"","acceptor":"","date":""}';
ALTER TABLE overhaul_item ADD COLUMN issues TEXT COMMENT '问题记录 JSON：[{"desc":"","solution":"","createdAt":""}]';
ALTER TABLE overhaul_item ADD COLUMN materials TEXT COMMENT '备件消耗 JSON：[{"name":"","qty":0,"unit":""}]';
