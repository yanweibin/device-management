-- =====================================================
-- 水泥厂设备参数模板预置数据（修复版：使用 INSERT IGNORE 避免重复）
-- 创建时间: 2026-05-17
-- 覆盖10类常见设备，共70条参数模板
-- =====================================================

-- 使用 INSERT IGNORE 避免重复键冲突（如果数据已存在则跳过）
INSERT IGNORE INTO equipment_param_template (category, param_key, param_type, unit, is_critical, design_value, upper_limit, lower_limit, param_group, sort_order, is_enabled) VALUES

-- ==================== 电机 (10条) ====================
('电气仪表', '额定功率', 'number', 'kW', 1, NULL, NULL, NULL, '电气参数', 1, 1),
('电气仪表', '额定电压', 'number', 'V', 1, NULL, NULL, NULL, '电气参数', 2, 1),
('电气仪表', '额定电流', 'number', 'A', 1, NULL, NULL, NULL, '电气参数', 3, 1),
('电气仪表', '额定转速', 'number', 'r/min', 1, NULL, NULL, NULL, '电气参数', 4, 1),
('电气仪表', '绝缘等级', 'text', NULL, 1, NULL, NULL, NULL, '电气参数', 5, 1),
('电气仪表', '防护等级', 'text', NULL, 1, NULL, NULL, NULL, '电气参数', 6, 1),
('电气仪表', '功率因数', 'number', NULL, 0, NULL, 1.0, 0.8, '电气参数', 7, 1),
('电气仪表', '启动方式', 'enum', NULL, 1, NULL, NULL, NULL, '电气参数', 8, 1),
('电气仪表', '接线方式', 'enum', NULL, 0, NULL, NULL, NULL, '电气参数', 9, 1),
('电气仪表', '轴承型号', 'text', NULL, 0, NULL, NULL, NULL, '机械参数', 10, 1),

-- ==================== 破碎设备 (7条) ====================
('破碎设备', '处理能力', 'number', 't/h', 1, NULL, NULL, NULL, '工艺参数', 1, 1),
('破碎设备', '进料粒度', 'number', 'mm', 1, NULL, NULL, NULL, '工艺参数', 2, 1),
('破碎设备', '出料粒度', 'number', 'mm', 1, NULL, NULL, NULL, '工艺参数', 3, 1),
('破碎设备', '主轴转速', 'number', 'r/min', 0, NULL, NULL, NULL, '机械参数', 4, 1),
('破碎设备', '锤头数量', 'number', '个', 0, NULL, NULL, NULL, '机械参数', 5, 1),
('破碎设备', '衬板材质', 'text', NULL, 0, NULL, NULL, NULL, '机械参数', 6, 1),
('破碎设备', '整机重量', 'number', 't', 0, NULL, NULL, NULL, '机械参数', 7, 1),

-- ==================== 风机 (7条) ====================
('风机', '风量', 'number', 'm³/h', 1, NULL, NULL, NULL, '工艺参数', 1, 1),
('风机', '全压', 'number', 'Pa', 1, NULL, NULL, NULL, '工艺参数', 2, 1),
('风机', '风机效率', 'number', '%', 0, NULL, 100.0, 70.0, '工艺参数', 3, 1),
('风机', '叶轮直径', 'number', 'mm', 0, NULL, NULL, NULL, '机械参数', 4, 1),
('风机', '叶轮转速', 'number', 'r/min', 0, NULL, NULL, NULL, '机械参数', 5, 1),
('风机', '轴承温度报警值', 'number', '℃', 1, NULL, 85.0, NULL, '热工参数', 6, 1),
('风机', '振动速度限值', 'number', 'mm/s', 1, NULL, 4.5, NULL, '机械参数', 7, 1),

-- ==================== 窑炉 (8条) ====================
('窑炉', '设计产能', 'number', 't/d', 1, NULL, NULL, NULL, '工艺参数', 1, 1),
('窑炉', '窑体直径', 'number', 'm', 1, NULL, NULL, NULL, '机械参数', 2, 1),
('窑炉', '窑体长度', 'number', 'm', 1, NULL, NULL, NULL, '机械参数', 3, 1),
('窑炉', '斜度', 'number', '%', 0, NULL, NULL, NULL, '机械参数', 4, 1),
('窑炉', '最高工作温度', 'number', '℃', 1, NULL, 1450.0, NULL, '热工参数', 5, 1),
('窑炉', '转速范围', 'number', 'r/min', 0, NULL, NULL, NULL, '机械参数', 6, 1),
('窑炉', '主电机功率', 'number', 'kW', 1, NULL, NULL, NULL, '电气参数', 7, 1),
('窑炉', '托轮轴承温度报警', 'number', '℃', 1, NULL, 70.0, NULL, '热工参数', 8, 1),

-- ==================== 磨机 (7条) ====================
('磨机', '生产能力', 'number', 't/h', 1, NULL, NULL, NULL, '工艺参数', 1, 1),
('磨机', '磨机直径', 'number', 'm', 1, NULL, NULL, NULL, '机械参数', 2, 1),
('磨机', '磨机长度', 'number', 'm', 0, NULL, NULL, NULL, '机械参数', 3, 1),
('磨机', '研磨体装载量', 'number', 't', 0, NULL, NULL, NULL, '机械参数', 4, 1),
('磨机', '主电机功率', 'number', 'kW', 1, NULL, NULL, NULL, '电气参数', 5, 1),
('磨机', '转速', 'number', 'r/min', 0, NULL, NULL, NULL, '机械参数', 6, 1),
('磨机', '入磨粒度', 'number', 'mm', 0, NULL, NULL, NULL, '工艺参数', 7, 1),

-- ==================== 传动部件 (6条) ====================
('传动部件', '传动比', 'number', NULL, 1, NULL, NULL, NULL, '机械参数', 1, 1),
('传动部件', '输入转速', 'number', 'r/min', 0, NULL, NULL, NULL, '机械参数', 2, 1),
('传动部件', '输出转速', 'number', 'r/min', 0, NULL, NULL, NULL, '机械参数', 3, 1),
('传动部件', '额定扭矩', 'number', 'N·m', 1, NULL, NULL, NULL, '机械参数', 4, 1),
('传动部件', '齿轮模数', 'number', NULL, 0, NULL, NULL, NULL, '机械参数', 5, 1),
('传动部件', '润滑方式', 'enum', NULL, 0, NULL, NULL, NULL, '机械参数', 6, 1),

-- ==================== 输送设备 (7条) ====================
('输送设备', '输送能力', 'number', 't/h', 1, NULL, NULL, NULL, '工艺参数', 1, 1),
('输送设备', '输送长度', 'number', 'm', 0, NULL, NULL, NULL, '机械参数', 2, 1),
('输送设备', '带速', 'number', 'm/s', 0, NULL, NULL, NULL, '机械参数', 3, 1),
('输送设备', '带宽', 'number', 'mm', 0, NULL, NULL, NULL, '机械参数', 4, 1),
('输送设备', '电机功率', 'number', 'kW', 1, NULL, NULL, NULL, '电气参数', 5, 1),
('输送设备', '托辊直径', 'number', 'mm', 0, NULL, NULL, NULL, '机械参数', 6, 1),
('输送设备', '倾角', 'number', '°', 0, NULL, 25.0, 0.0, '机械参数', 7, 1),

-- ==================== 泵类 (7条) ====================
('泵类', '流量', 'number', 'm³/h', 1, NULL, NULL, NULL, '工艺参数', 1, 1),
('泵类', '扬程', 'number', 'm', 1, NULL, NULL, NULL, '工艺参数', 2, 1),
('泵类', '转速', 'number', 'r/min', 0, NULL, NULL, NULL, '机械参数', 3, 1),
('泵类', '汽蚀余量', 'number', 'm', 0, NULL, NULL, NULL, '工艺参数', 4, 1),
('泵类', '轴功率', 'number', 'kW', 0, NULL, NULL, NULL, '电气参数', 5, 1),
('泵类', '进口直径', 'number', 'mm', 0, NULL, NULL, NULL, '机械参数', 6, 1),
('泵类', '出口直径', 'number', 'mm', 0, NULL, NULL, NULL, '机械参数', 7, 1),

-- ==================== 阀门 (6条) ====================
('阀门', '公称通径', 'number', 'mm', 1, NULL, NULL, NULL, '机械参数', 1, 1),
('阀门', '公称压力', 'number', 'MPa', 1, NULL, NULL, NULL, '机械参数', 2, 1),
('阀门', '适用温度', 'number', '℃', 0, NULL, NULL, NULL, '热工参数', 3, 1),
('阀门', '连接方式', 'enum', NULL, 0, NULL, NULL, NULL, '机械参数', 4, 1),
('阀门', '阀体材质', 'text', NULL, 0, NULL, NULL, NULL, '机械参数', 5, 1),
('阀门', '密封等级', 'text', NULL, 0, NULL, NULL, NULL, '机械参数', 6, 1),

-- ==================== 压缩机 (5条) ====================
('压缩机', '排气量', 'number', 'm³/min', 1, NULL, NULL, NULL, '工艺参数', 1, 1),
('压缩机', '排气压力', 'number', 'MPa', 1, NULL, NULL, NULL, '工艺参数', 2, 1),
('压缩机', '电机功率', 'number', 'kW', 1, NULL, NULL, NULL, '电气参数', 3, 1),
('压缩机', '冷却方式', 'enum', NULL, 0, NULL, NULL, NULL, '热工参数', 4, 1),
('压缩机', '润滑油型号', 'text', NULL, 0, NULL, NULL, NULL, '机械参数', 5, 1);
