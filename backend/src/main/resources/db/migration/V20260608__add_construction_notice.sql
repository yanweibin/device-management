-- =====================================================
-- 施工通知单表
-- 创建时间: 2026-06-07
-- 背景: 大检修准备阶段，为每个检修项目开具施工通知单
-- =====================================================

CREATE TABLE IF NOT EXISTS construction_notice (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  plan_id BIGINT NOT NULL COMMENT '关联大修计划',
  item_id BIGINT COMMENT '关联检修项目（可选）',
  file_no VARCHAR(100) COMMENT '文件号 如: 生产调度〔2026〕48号',
  workshop VARCHAR(100) COMMENT '车间',
  contractor_id BIGINT COMMENT '施工单位ID',
  contractor_name VARCHAR(200) COMMENT '施工单位名称',
  supervisor_install VARCHAR(200) COMMENT '安装单位负责人 姓名+电话',
  supervisor_safety VARCHAR(200) COMMENT '施工单位安全员 姓名+电话',
  supervisor_site VARCHAR(200) COMMENT '现场项目负责人 姓名+电话',
  supervisor_quality VARCHAR(200) COMMENT '质量监督负责人 默认: 宗 建 平 18057992768',
  supervisor_safety_admin VARCHAR(200) COMMENT '安全监督负责人 默认: 阎 生 跃 15207856052',
  period_start DATE COMMENT '施工期限-开始',
  period_end DATE COMMENT '施工期限-结束',
  project_name VARCHAR(500) COMMENT '工程名称及检修内容',
  construction_content TEXT COMMENT '施工内容',
  dispatch VARCHAR(500) COMMENT '派送 默认: 生产调度中心、设备保全科、安保科、烧成车间、施工单位',
  end_date VARCHAR(50) COMMENT '末尾日期 如: 二〇二六年六月七日',
  report_to VARCHAR(300) COMMENT '送报 默认: 总经理、施工单位',
  created_date DATE COMMENT '制作日期',
  copies INT DEFAULT 5 COMMENT '发送份数',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_plan_id (plan_id),
  INDEX idx_item_id (item_id)
);
