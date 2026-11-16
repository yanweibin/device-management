-- =====================================================
-- 重齿JH系列硬齿面窑主减速机参数模板
-- 创建时间: 2026-08-06
-- 标准类型: 减速机（根类型）
-- 适用: 重齿 JH 系列硬齿面窑主减速机
--       用于水泥厂回转窑主传动
--       型号范围: JH280 ~ JH1000（数字=中心距 mm）
--       额定功率: 55kW ~ 2000kW
-- =====================================================

-- 1. 确保"减速机"标准类型存在于 device_category
INSERT IGNORE INTO device_category (code, name, parent_id, sort_order, is_active)
VALUES ('减速机', '减速机', NULL, 2, 1);

-- 2. 确保"减速机"存在于字段库 equipment.category 选项
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled)
SELECT 'equipment.category', '减速机', '减速机', 12, 1
WHERE NOT EXISTS (
    SELECT 1 FROM field_option
    WHERE field_code = 'equipment.category' AND value = '减速机'
);

-- 3. 插入重齿JH系列硬齿面窑主减速机参数模板
INSERT IGNORE INTO equipment_param_template
(standard_category_code, param_key, param_type, unit, is_critical, design_value, upper_limit, lower_limit, param_group, sort_order, is_enabled)
VALUES

-- ==================== 基本参数 (9条) ====================
('减速机', '型号规格',                'text',   NULL,    1, NULL, NULL, NULL, '基本参数', 1, 1),
('减速机', '额定功率',                'number', 'kW',    1, NULL, NULL, NULL, '基本参数', 2, 1),
('减速机', '输入转速',                'number', 'r/min', 0, NULL, NULL, NULL, '基本参数', 3, 1),
('减速机', '输出转速',                'number', 'r/min', 0, NULL, NULL, NULL, '基本参数', 4, 1),
('减速机', '公称传动比',              'number', NULL,    1, NULL, NULL, NULL, '基本参数', 5, 1),
('减速机', '额定输出扭矩',            'number', 'kN·m', 1, NULL, NULL, NULL, '基本参数', 6, 1),
('减速机', '中心距',                  'number', 'mm',    1, NULL, NULL, NULL, '基本参数', 7, 1),
('减速机', '级数',                    'enum',   NULL,    0, NULL, NULL, NULL, '基本参数', 8, 1),
('减速机', '传动型式',                'enum',   NULL,    1, NULL, NULL, NULL, '基本参数', 9, 1),

-- ==================== 机械参数 (14条) ====================
('减速机', '齿轮精度等级',            'text',   NULL,    1, NULL, NULL, NULL, '机械参数', 1, 1),
('减速机', '齿面硬度',                'text',   NULL,    0, NULL, NULL, NULL, '机械参数', 2, 1),
('减速机', '齿轮材料',                'text',   NULL,    1, NULL, NULL, NULL, '机械参数', 3, 1),
('减速机', '齿形',                    'text',   NULL,    0, NULL, NULL, NULL, '机械参数', 4, 1),
('减速机', '润滑方式',                'enum',   NULL,    1, NULL, NULL, NULL, '机械参数', 5, 1),
('减速机', '润滑油牌号',              'text',   NULL,    0, NULL, NULL, NULL, '机械参数', 6, 1),
('减速机', '润滑油量',                'number', 'L',     0, NULL, NULL, NULL, '机械参数', 7, 1),
('减速机', '冷却方式',                'enum',   NULL,    0, NULL, NULL, NULL, '机械参数', 8, 1),
('减速机', '冷却水用量',              'number', 'm³/h', 0, NULL, NULL, NULL, '机械参数', 9, 1),
('减速机', '整机重量',                'number', 'kg',    0, NULL, NULL, NULL, '机械参数', 10, 1),
('减速机', '外形尺寸(长)',            'number', 'mm',    0, NULL, NULL, NULL, '机械参数', 11, 1),
('减速机', '外形尺寸(宽)',            'number', 'mm',    0, NULL, NULL, NULL, '机械参数', 12, 1),
('减速机', '外形尺寸(高)',            'number', 'mm',    0, NULL, NULL, NULL, '机械参数', 13, 1),
('减速机', '箱体材质',                'text',   NULL,    0, NULL, NULL, NULL, '机械参数', 14, 1),

-- ==================== 运行参数 (7条) ====================
('减速机', '输入轴轴承温度报警值',    'number', '℃',    1, NULL, 80.0,  NULL, '运行参数', 1, 1),
('减速机', '输出轴轴承温度报警值',    'number', '℃',    1, NULL, 80.0,  NULL, '运行参数', 2, 1),
('减速机', '推力轴承温度报警值',      'number', '℃',    1, NULL, 75.0,  NULL, '运行参数', 3, 1),
('减速机', '润滑油温报警值',          'number', '℃',    1, NULL, 65.0,  NULL, '运行参数', 4, 1),
('减速机', '振动速度限值',            'number', 'mm/s', 1, NULL, 4.5,   NULL, '运行参数', 5, 1),
('减速机', '振动位移限值',            'number', 'μm',   0, NULL, 50.0,  NULL, '运行参数', 6, 1),
('减速机', '噪音限值',                'number', 'dB(A)', 0, NULL, 85.0, NULL, '运行参数', 7, 1),

-- ==================== 安装参数 (9条) ====================
('减速机', '安装方式',                'enum',   NULL,    0, NULL, NULL, NULL, '安装参数', 1, 1),
('减速机', '输入联轴器类型',          'text',   NULL,    0, NULL, NULL, NULL, '安装参数', 2, 1),
('减速机', '输出联轴器类型',          'text',   NULL,    0, NULL, NULL, NULL, '安装参数', 3, 1),
('减速机', '输入轴径',                'number', 'mm',    0, NULL, NULL, NULL, '安装参数', 4, 1),
('减速机', '输出轴径',                'number', 'mm',    0, NULL, NULL, NULL, '安装参数', 5, 1),
('减速机', '输入轴伸长度',            'number', 'mm',    0, NULL, NULL, NULL, '安装参数', 6, 1),
('减速机', '输出轴伸长度',            'number', 'mm',    0, NULL, NULL, NULL, '安装参数', 7, 1),
('减速机', '地脚螺栓规格',            'text',   NULL,    0, NULL, NULL, NULL, '安装参数', 8, 1),
('减速机', '地脚螺栓数量',            'number', '个',    0, NULL, NULL, NULL, '安装参数', 9, 1),

-- ==================== 辅助系统 (8条) ====================
('减速机', '油站型号',                'text',   NULL,    0, NULL, NULL, NULL, '辅助系统', 1, 1),
('减速机', '油站电机功率',            'number', 'kW',    0, NULL, NULL, NULL, '辅助系统', 2, 1),
('减速机', '油泵流量',                'number', 'L/min', 0, NULL, NULL, NULL, '辅助系统', 3, 1),
('减速机', '油泵压力',                'number', 'MPa',   0, NULL, NULL, NULL, '辅助系统', 4, 1),
('减速机', '加热器功率',              'number', 'kW',    0, NULL, NULL, NULL, '辅助系统', 5, 1),
('减速机', '加热器数量',              'number', '个',    0, NULL, NULL, NULL, '辅助系统', 6, 1),
('减速机', '油冷却器型号',            'text',   NULL,    0, NULL, NULL, NULL, '辅助系统', 7, 1),
('减速机', '油冷却面积',              'number', 'm²',   0, NULL, NULL, NULL, '辅助系统', 8, 1);
