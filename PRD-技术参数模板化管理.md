# PRD：设备技术参数模板化管理功能

## 1. 背景

现有技术参数功能采用简单的 `key-value` 字符串存储（`equipment_param` 表：param_key + param_value），存在以下问题：

- **无分类体系**：电气、机械、热工、工艺参数混为一谈，查阅困难
- **无单位管理**："45kW"、"45000W"、"45千瓦"格式不统一，无法做数值运算
- **无关键性标记**：无法区分窑速、喂料量等关键运行参数与一般参数
- **无设计基准值**：没有额定功率、设计产能等基准，无法做偏差分析
- **重复录入**：每台同类型设备都要手动录入相同参数（如每台电机都要录入功率、电压、电流）
- **与型号库脱节**：型号模板的技术参数是 JSON 字符串，与设备实例参数无关联
- **无参数继承**：子设备无法继承父设备参数

## 2. 目标

建立一套**参数模板化管理机制**：

1. 按设备类别（category）预定义标准参数模板（如"回转窑"应有功率、转速、产量等）
2. 创建设备时，根据设备类别自动从模板加载参数列表，用户只需填写具体值
3. 参数支持分类、类型、单位、关键性标记、设计值、报警阈值等结构化字段
4. 型号库的技术参数也关联到参数模板库，改模板即改所有关联型号
5. 子设备可选择继承父设备参数
6. 同类设备支持参数横向对比

## 3. 数据库设计

### 3.1 改造现有表：equipment_param

```sql
ALTER TABLE equipment_param
  ADD COLUMN param_group VARCHAR(20) DEFAULT '其他' COMMENT '参数分组（从字段库 equipment.param_group 加载）',
  ADD COLUMN param_type VARCHAR(20) DEFAULT 'text' COMMENT '参数类型：number数值/text文本/enum枚举/boolean布尔',
  ADD COLUMN unit VARCHAR(20) DEFAULT NULL COMMENT '单位：kW、A、rpm、℃、MPa、t/h等',
  ADD COLUMN is_critical TINYINT(1) DEFAULT 0 COMMENT '是否关键参数：0=否 1=是',
  ADD COLUMN design_value VARCHAR(100) DEFAULT NULL COMMENT '设计值/额定值',
  ADD COLUMN upper_limit DECIMAL(18,4) DEFAULT NULL COMMENT '报警上限（仅数值型）',
  ADD COLUMN lower_limit DECIMAL(18,4) DEFAULT NULL COMMENT '报警下限（仅数值型）',
  ADD COLUMN template_id BIGINT DEFAULT NULL COMMENT '关联的参数模板ID',
  ADD COLUMN sort_order INT DEFAULT 0 COMMENT '同分类内的排序号';

CREATE INDEX idx_equipment_param_category ON equipment_param(equipment_id, category);
CREATE INDEX idx_equipment_param_template ON equipment_param(template_id);
```

### 3.2 新增表：equipment_param_template

```sql
CREATE TABLE equipment_param_template (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(50) NOT NULL COMMENT '设备类别（如：回转窑、球磨机、破碎机、电机）',
    param_key VARCHAR(100) NOT NULL COMMENT '参数名称（如：额定功率、转速）',
    param_type VARCHAR(20) DEFAULT 'text' COMMENT '参数类型：number/text/enum/boolean',
    unit VARCHAR(20) DEFAULT NULL COMMENT '单位',
    is_critical TINYINT(1) DEFAULT 0 COMMENT '是否关键参数',
    design_value VARCHAR(100) DEFAULT NULL COMMENT '设计值/额定值',
    upper_limit DECIMAL(18,4) DEFAULT NULL COMMENT '报警上限',
    lower_limit DECIMAL(18,4) DEFAULT NULL COMMENT '报警下限',
    param_group VARCHAR(20) DEFAULT '其他' COMMENT '参数分组（从字段库 equipment.param_group 加载）',
    sort_order INT DEFAULT 0 COMMENT '排序号',
    remark VARCHAR(255) DEFAULT NULL COMMENT '备注说明',
    is_enabled TINYINT(1) DEFAULT 1 COMMENT '是否启用',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_category_key (category, param_key)
) COMMENT='设备参数模板库';
```

### 3.3 新增表：equipment_param_history（可选，方案C预留）

```sql
CREATE TABLE equipment_param_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    equipment_id BIGINT NOT NULL COMMENT '设备ID',
    param_key VARCHAR(100) NOT NULL COMMENT '参数名称',
    old_value VARCHAR(500) DEFAULT NULL COMMENT '变更前值',
    new_value VARCHAR(500) DEFAULT NULL COMMENT '变更后值',
    change_reason VARCHAR(255) DEFAULT NULL COMMENT '变更原因：大修/技改/更换备件/定期校准',
    changed_by VARCHAR(50) DEFAULT NULL COMMENT '变更人',
    changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    KEY idx_equipment (equipment_id)
) COMMENT='设备参数变更历史';
```

### 3.4 字段库初始化配置

参数分组和参数类型通过字段库（`field_option` 表）动态管理，实施前需执行以下初始化 SQL：

```sql
-- 参数分组（param_group）
INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default, remark) VALUES
('equipment.param_group', NULL, 0, '电气', '电气', 1, 1, 0, '电气参数'),
('equipment.param_group', NULL, 0, '机械', '机械', 2, 1, 0, '机械参数'),
('equipment.param_group', NULL, 0, '热工', '热工', 3, 1, 0, '热工参数'),
('equipment.param_group', NULL, 0, '工艺', '工艺', 4, 1, 0, '工艺参数'),
('equipment.param_group', NULL, 0, '安全', '安全', 5, 1, 0, '安全参数'),
('equipment.param_group', NULL, 0, '环境', '环境', 6, 1, 0, '环境参数'),
('equipment.param_group', NULL, 0, '其他', '其他', 7, 1, 1, '其他参数');

-- 参数类型（param_type）
INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default, remark) VALUES
('equipment.param_type', NULL, 0, '数值', 'number', 1, 1, 0, '数值型，可设置单位、报警阈值'),
('equipment.param_type', NULL, 0, '文本', 'text', 2, 1, 1, '文本型'),
('equipment.param_type', NULL, 0, '枚举', 'enum', 3, 1, 0, '枚举型，值从预设选项中选择'),
('equipment.param_type', NULL, 0, '布尔', 'boolean', 4, 1, 0, '布尔型：是/否');
```

前端通过 `fieldOptionApi.getOptionsByField('equipment.param_group')` 和 `fieldOptionApi.getOptionsByField('equipment.param_type')` 加载选项。

## 4. 实体类设计

### 4.1 EquipmentParam（改造）

```java
@Data
@TableName("equipment_param")
public class EquipmentParam {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long equipmentId;
    private String paramKey;
    private String paramValue;
    private String paramGroup;      // 新增：参数分组（从字段库加载）
    private String paramType;       // 新增：参数类型
    private String unit;            // 新增：单位
    private Boolean isCritical;     // 新增：是否关键参数
    private String designValue;     // 新增：设计值
    private BigDecimal upperLimit;  // 新增：报警上限
    private BigDecimal lowerLimit;  // 新增：报警下限
    private Long templateId;        // 新增：关联模板ID
    private Integer sortOrder;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
```

### 4.2 EquipmentParamTemplate（新增）

```java
@Data
@TableName("equipment_param_template")
public class EquipmentParamTemplate {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String category;
    private String paramKey;
    private String paramType;
    private String unit;
    private Boolean isCritical;
    private String designValue;
    private BigDecimal upperLimit;
    private BigDecimal lowerLimit;
    private String paramGroup;      // 参数分组：电气/机械/热工/工艺/安全/环境/其他
    private Integer sortOrder;
    private String remark;
    private Boolean enabled;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
```

### 4.3 DTO

```java
@Data
public class EquipmentParamDTO {
    private Long id;
    private Long equipmentId;
    private String paramKey;
    private String paramValue;
    private String paramGroup;
    private String paramType;
    private String unit;
    private Boolean isCritical;
    private String designValue;
    private BigDecimal upperLimit;
    private BigDecimal lowerLimit;
    private Long templateId;
    private Integer sortOrder;
}

@Data
public class EquipmentParamTemplateDTO {
    private Long id;
    private String category;
    private String paramKey;
    private String paramType;
    private String unit;
    private Boolean isCritical;
    private String designValue;
    private BigDecimal upperLimit;
    private BigDecimal lowerLimit;
    private String paramGroup;
    private Integer sortOrder;
    private String remark;
    private Boolean enabled;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
```

## 5. API 接口设计

### 5.1 参数模板管理接口

```java
@RestController
@RequestMapping("/param-templates")
public class EquipmentParamTemplateController {

    /** 获取所有参数模板（分页） */
    @GetMapping("/page")
    public Result<IPage<EquipmentParamTemplateDTO>> page(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String paramGroup,
            @RequestParam(required = false) String keyword) { ... }

    /** 按设备类别获取参数模板列表 */
    @GetMapping("/by-category/{category}")
    public Result<List<EquipmentParamTemplateDTO>> getByCategory(
            @PathVariable String category) { ... }

    /** 获取所有设备类别（去重） */
    @GetMapping("/categories")
    public Result<List<String>> getCategories() { ... }

    /** 获取所有参数分组（去重） */
    @GetMapping("/groups")
    public Result<List<String>> getGroups() { ... }

    /** 新增模板 */
    @PostMapping
    public Result<Long> create(@RequestBody EquipmentParamTemplate template) { ... }

    /** 修改模板 */
    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id,
                                @RequestBody EquipmentParamTemplate template) { ... }

    /** 删除模板 */
    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) { ... }

    /** 批量导入模板（Excel） */
    @PostMapping("/import")
    public Result<Map<String, Object>> importFromExcel(
            @RequestParam("file") MultipartFile file) { ... }

    /** 批量为某类别添加模板 */
    @PostMapping("/batch")
    public Result<Void> batchCreate(
            @RequestParam String category,
            @RequestBody List<EquipmentParamTemplate> templates) { ... }
}
```

### 5.2 设备参数接口（改造现有）

```java
@RestController
@RequestMapping("/equipment")
public class EquipmentController {

    // ... 现有接口不变 ...

    /** 根据设备类别加载参数模板（创建设备时用） */
    @GetMapping("/param-templates/{category}")
    public Result<List<EquipmentParamDTO>> getParamTemplatesByCategory(
            @PathVariable String category) { ... }

    /** 参数对比：对比两台设备的参数差异 */
    @GetMapping("/param-compare")
    public Result<Map<String, Object>> compareParams(
            @RequestParam Long equipmentId1,
            @RequestParam Long equipmentId2) { ... }
}
```

## 6. 前端交互设计

### 6.1 新增页面：参数模板管理（/system/param-templates）

**页面布局**：
- 顶部：搜索区（设备类别下拉、参数分组下拉、关键词搜索）+ 新增按钮 + 批量导入按钮
- 中部：表格（列：参数名称、设备类别、分组、类型、单位、关键性、设计值、上下限、操作）
- 底部：分页

**新增/编辑弹窗**：
- 表单字段：
  - 设备类别（Cascader/Select，必填）
  - 参数名称（Input，必填）
  - 参数分组（Select，从字段库 `equipment.param_group` 加载）
  - 参数类型（Select，从字段库 `equipment.param_type` 加载）
  - 单位（Input，可选）
  - 是否关键参数（Switch）
  - 设计值（Input，可选）
  - 报警上限（InputNumber，仅数值型显示）
  - 报警下限（InputNumber，仅数值型显示）
  - 排序号（InputNumber）
  - 备注（TextArea）
  - 是否启用（Switch）

**批量导入**：
- 下载模板 Excel → 填写 → 上传 → 预览 → 确认导入

### 6.2 改造：设备表单（EquipmentForm.jsx）

**技术参数区域改造**：

```
┌─ 技术参数 ──────────────────────────────────────┐
│                                                 │
│  [设备类别已选：回转窑]                          │
│  [从模板加载参数]  [清空参数]                    │
│                                                 │
│  ┌─ 电气参数 ─────────────────────────────┐    │
│  │  额定功率     [ 4500  ] kW    [关键✓]  │    │
│  │  额定电压     [ 10000 ] V    [关键✓]  │    │
│  │  额定电流     [ 289   ] A            │    │
│  └────────────────────────────────────────┘    │
│                                                 │
│  ┌─ 机械参数 ─────────────────────────────┐    │
│  │  筒体直径     [ 4.8   ] m    [关键✓]  │    │
│  │  筒体长度     [ 72    ] m    [关键✓]  │    │
│  │  斜度         [ 3.5   ] %            │    │
│  └────────────────────────────────────────┘    │
│                                                 │
│  ┌─ 热工参数 ─────────────────────────────┐    │
│  │  设计产量     [ 5000  ] t/d  [关键✓]  │    │
│  │  出口温度     [ 1350  ] ℃   [关键✓]  │    │
│  └────────────────────────────────────────┘    │
│                                                 │
│  [+ 添加自定义参数]                              │
└─────────────────────────────────────────────────┘
```

**交互逻辑**：
1. 用户选择设备类别后，「从模板加载参数」按钮变为可用
2. 点击「从模板加载参数」→ 调用 API 获取该类别的参数模板 → 按 paramGroup 分组渲染到表单
3. 每个参数项显示：参数名称 + 值输入框 + 单位标签 + 关键性标记
4. 用户可修改值，不可修改参数名称（如需修改，提示去模板管理页）
5. 支持「添加自定义参数」：不受模板限制，自由添加 key-value
6. 提交时：params 数组包含所有参数（模板参数 + 自定义参数）

### 6.3 改造：设备详情页（EquipmentDetail.jsx / EquipmentTreeView.jsx）

**技术参数 Tab 改造**：

```
技术参数 (12)          [关键参数] [全部]

┌─ 关键参数 ──────────────────────────────────────┐
│  额定功率      4500 kW      设计值：5000 kW     │
│  设计产量      4800 t/d     设计值：5000 t/d    │
│  出口温度      1380 ℃       设计值：1350 ℃     │
└─────────────────────────────────────────────────┘

┌─ 电气参数 ──────────────────────────────────────┐
│  额定功率      4500 kW                          │
│  额定电压      10000 V                          │
│  额定电流      289 A                            │
│  功率因数      0.88                             │
└─────────────────────────────────────────────────┘

┌─ 机械参数 ──────────────────────────────────────┐
│  筒体直径      4.8 m                            │
│  筒体长度      72 m                             │
│  斜度          3.5 %                            │
└─────────────────────────────────────────────────┘

[参数对比] — 点击可选择另一台同类别设备做参数对比
```

**参数对比弹窗**：
- 左侧：当前设备参数
- 右侧：选择对比设备（同类别下拉选择）
- 差异行高亮：值不同时标红，并显示差值

### 6.4 型号库关联（EquipmentModelList.jsx）

型号表单中的「技术参数」改造：
- 选择型号类别后，自动加载该类别的参数模板
- 型号参数与模板关联，修改模板库后，型号参数可同步更新
- 型号参数保存时，同时写入 `equipment_model.tech_params`（兼容旧数据）

## 7. 业务规则

| 规则编号 | 规则描述 |
|---------|---------|
| R1 | 参数模板按 `(category, param_key)` 唯一，重复添加时提示已存在 |
| R2 | 删除参数模板时，如果已有设备实例引用了该模板（template_id 非空），提示确认是否同步删除实例参数 |
| R3 | 创建设备时，选择设备类别后，「从模板加载参数」按钮可用；点击后加载该类别所有启用的模板参数 |
| R4 | 从模板加载的参数，paramKey 不可编辑（只读），值可编辑 |
| R5 | 自定义参数不受模板限制，可自由增删改 |
| R6 | 参数对比仅支持同类别设备对比，不同类别设备提示无法对比 |
| R7 | 数值型参数输入时校验：upperLimit > lowerLimit |
| R8 | 关键参数在详情页默认展开显示，非关键参数折叠在分组内 |
| R9 | 创建设备表单中增加「继承父设备参数」复选框，勾选后自动复制父设备的所有参数（含 paramGroup/paramType/unit/designValue 等），继承的参数作为新设备的初始值，用户可独立修改 |

## 8. 验收标准

### 8.1 功能验收

| 验收项 | 验收标准 |
|--------|---------|
| 参数模板管理 | 可新增、编辑、删除、查询参数模板；支持按设备类别和参数分组筛选；支持批量导入 Excel |
| 模板加载 | 创建设备时，选择设备类别后点击「从模板加载参数」，正确加载该类别所有模板参数，按分组展示 |
| 参数编辑 | 表单中模板参数的 key 只读、value 可编辑；可添加自定义参数；可删除任意参数 |
| 参数展示 | 详情页技术参数 Tab 按分组展示，关键参数优先显示；数值参数显示单位；设计值与运行值并列显示 |
| 参数对比 | 可选择两台同类别设备对比参数，差异行高亮显示，显示差值 |
| 型号库关联 | 型号表单中技术参数支持从模板加载，型号参数与模板库关联 |
| 数据一致性 | 修改设备参数后保存，数据库中 equipment_param 表正确记录 category、paramType、unit 等新字段 |

### 8.2 性能验收

| 验收项 | 验收标准 |
|--------|---------|
| 模板查询 | 按类别获取模板接口响应时间 < 200ms |
| 详情加载 | 含参数的详情页加载时间 < 500ms |
| 批量导入 | 单次导入 100 条模板数据，响应时间 < 3s |

### 8.3 兼容性验收

| 验收项 | 验收标准 |
|--------|---------|
| 旧数据兼容 | 现有 equipment_param 数据（无新字段）正常展示，新字段显示为默认值 |
| 型号库兼容 | 现有型号的 tech_params（JSON 格式）继续可用，新功能并行 |
| API 兼容 | 现有 `/equipment/{id}` 接口返回的 params 结构不变（新增字段为可选） |

## 9. 实施计划

| 阶段 | 任务 | 预计工期 |
|------|------|---------|
| 阶段1 | 数据库改造 + 后端实体/DTO/Mapper | 0.5 天 |
| 阶段2 | 后端 Service + Controller 实现 | 1 天 |
| 阶段3 | 前端参数模板管理页面 | 1 天 |
| 阶段4 | 前端设备表单改造（参数加载+编辑） | 1 天 |
| 阶段5 | 前端详情页改造（参数展示+对比） | 1 天 |
| 阶段6 | 型号库关联 + 测试修复 | 1 天 |
| **合计** | | **5.5 天** |
