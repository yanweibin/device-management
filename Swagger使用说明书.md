# Swagger 使用说明书

## 一、打开 Swagger UI

确保后端已启动，浏览器访问：

```
http://localhost:8080/api/swagger-ui.html
```

页面结构如下：

```
┌──────────────────────────────────────────────────────┐
│  OpenAPI definition                    [ 搜索框 ]    │
│  /api/v3/api-docs                                    │
├──────────────────────────────────────────────────────┤
│  ▼ equipment-controller         设备管理相关接口      │
│    GET  /equipment/page          分页查询设备         │
│    GET  /equipment/{id}          查询单个设备         │
│    POST /equipment/save          新增设备             │
│    PUT  /equipment/update        更新设备             │
│    DEL  /equipment/{id}          删除设备             │
│  ▼ maintenance-controller        检修记录相关接口     │
│    ...                                               │
│  ▼ contract-controller           合同管理相关接口     │
│    ...                                               │
│  ▼ supplier-controller           供应商相关接口       │
│    ...                                               │
│  ▼ overhaul-controller           大检修相关接口       │
│    ...                                               │
│  ▼ param-template-controller     参数模板相关接口     │
│    ...                                               │
│  ▼ field-option-controller       字段库相关接口       │
│    ...                                               │
└──────────────────────────────────────────────────────┘
```

所有接口按 Controller 分组，点击分组名称展开/收起。

---

## 二、核心操作：从页面按钮定位到接口

### 工作流程

```
前端页面上点一个按钮
        │
        ▼
  F12 → Network 标签 → 筛选 /api/
        │
        ▼
  看到请求: POST /api/equipment/save
        │
        ▼
  Swagger UI 搜索 "equipment" → 找到 save 接口
        │
        ▼
  点 "Try it out" → 填入参数 → 点 Execute → 看返回结果
```

### 实际操作示例：追踪"新增设备"按钮

| 步骤 | 操作 |
|---|---|
| ① | 打开页面，F12 打开开发者工具 |
| ② | 切换到 Network 标签 |
| ③ | 筛选框输入 `/api/` |
| ④ | 点击页面上的"新增"按钮 |
| ⑤ | 填写表单，点击"确定"提交 |
| ⑥ | Network 面板出现 `POST /equipment/save` |
| ⑦ | 在 Swagger UI 的搜索框输入 `equipment` |
| ⑧ | 找到 `POST /equipment/save`，点击展开 |
| ⑨ | 这就是该按钮最终调用的后端接口 |

---

## 三、Swagger UI 功能详解

### 3.1 展开接口看详情

点击接口行，展开后看到：

```
POST /equipment/save  新增设备

Parameters                          ← 请求参数
  No parameters

Request body                        ← 请求体（JSON）
  {
    "name": "string",
    "category": "string",
    "model": "string",
    ...
  }

Responses                           ← 返回结构
  Code 200
    {
      "code": 0,
      "message": "string",
      "data": { ... }
    }
```

### 3.2 Try it out（在线测试）

```
① 点 "Try it out" 按钮
② 修改请求体中的 JSON（填入真实数据）
③ 点 "Execute" 发送请求
④ 下方显示 Responses，包含：
   - Server response：实际返回的 JSON
   - Code：HTTP 状态码
   - Response body：完整的返回数据
```

### 3.3 搜索过滤

顶部搜索框支持模糊搜索：
- 输入 `equipment` → 列出设备相关的所有接口
- 输入 `save` → 列出所有新增类接口
- 输入 `page` → 列出所有分页查询接口

---

## 四、前端模块 → 接口对照表

| 前端页面 | Swagger 分组 | 常用接口 |
|---|---|---|
| 设备清单 | equipment-controller | `GET /equipment/page` 列表查询 |
| | | `POST /equipment/save` 新增设备 |
| | | `PUT /equipment/update` 编辑设备 |
| | | `DELETE /equipment/{id}` 删除设备 |
| | | `GET /equipment/tree` 设备树 |
| 型号库 | equipment-model-controller | `GET /equipment-model/page` 型号列表 |
| | | `POST /equipment-model/save` 新增型号 |
| 检修记录 | maintenance-controller | `GET /maintenance/page` 检修列表 |
| | | `POST /maintenance/save` 新增检修记录 |
| 合同管理 | contract-controller | `GET /contract/page` 合同列表 |
| | | `POST /contract/save` 新增合同 |
| 合作单位 | supplier-controller | `GET /supplier/list` 供应商列表 |
| | | `POST /supplier/save` 新增供应商 |
| 大检修 | overhaul-controller | `GET /overhaul/plan/page` 计划列表 |
| | | `POST /overhaul/plan/save` 新建计划 |
| | | `GET /overhaul/plan/{id}` 计划详情 |
| 参数模板 | param-template-controller | `GET /param-templates/page` 模板列表 |
| | | `POST /param-templates/save` 新增模板 |
| | | `GET /param-templates/by-category/{category}` 按类别查询 |
| 字段库 | field-option-controller | `GET /field-options/list` 字段选项列表 |
| | | `POST /field-options/save` 新增选项 |

---

## 五、常见调试场景

### 场景1：页面报错，想确认接口是否正常

```
① Swagger UI 找到对应接口
② 点 "Try it out"
③ 填入和前端一样的参数
④ 点 Execute
⑤ 如果返回200 → 前端传参可能有问题
   如果返回500 → 后端逻辑有问题，看 Response body 里的 message
```

### 场景2：想知道接口需要哪些参数

```
① 展开接口详情
② 查看 Request body 的 Schema
③ 必填字段带有 * 标记
④ 每个字段有类型说明（string / number / boolean）
```

### 场景3：前后端字段名不一致

```
前端传: { equipmentName: "电机A" }
后端期望: { name: "电机A" }
        ↓
Swagger 显示的字段名 = 后端期望的字段名
拿 Swagger 显示的 Schema 去对前端传的 JSON，不一致的就是问题所在
```

### 场景4：想快速造测试数据

```
① 找一个 POST/PUT 接口
② 点 "Try it out"
③ 填入测试数据
④ 点 Execute → 数据直接写入数据库
⑤ 回到前端页面刷新 → 数据已出现
```

---

## 六、调试技巧

### 同时使用 Swagger + DevTools Network

```
┌─────────────┐     ┌──────────────┐     ┌──────────────┐
│ Swagger UI  │     │ Network 面板  │     │  后端日志     │
│             │     │              │     │              │
│ 看接口定义   │ ──→ │ 看实际请求    │ ──→ │ 看执行过程    │
│ 参数/返回值  │     │ 状态码/耗时   │     │ SQL/异常      │
└─────────────┘     └──────────────┘     └──────────────┘
```

三者对照快速定位问题：
- **Swagger**：告诉我这个接口长什么样（定义）
- **Network**：告诉我请求实际传了什么、返回了什么（事实）
- **后端日志**：告诉我服务器怎么处理的（过程）

---

## 七、注意事项

1. **Swagger 端口是 8080**，前端开发端口是 3000（Vite 代理到 8080），直接访问 Swagger 时要确保用 8080 端口
2. **context-path 是 /api**，所以 Swagger 地址是 `http://localhost:8080/api/swagger-ui.html`
3. **Try it out 会真实操作数据库**，测试新增/删除接口时注意数据安全
4. 如果 Swagger 页面空白，检查后端是否启动成功，pom.xml 依赖是否下载完成
