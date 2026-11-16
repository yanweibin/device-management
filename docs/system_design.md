# 设备管理系统标签页分组功能 — 增量系统设计

> **Architect**: Bob (高见远)
> **Date**: 2026-07-13
> **Scope**: TabWorkbench.jsx / useTabWorkbench.js / routeConfig.js 增量增强
> **Excludes**: TabContent.jsx、页面组件、后端

---

## Part A: System Design

### 1. Implementation Approach

#### 1.1 核心思路

**一句话**：在现有 TabWorkbench 上叠加"分组派生层"，不改变 tabs 原子数据结构，通过 `deriveGroups()` 纯函数从 tabs + routeConfig 动态计算分组视图，上层渲染从单层 `<Tabs>` 切换为"组行 + 标签行"双层布局。

#### 1.2 核心技术挑战与方案

| 挑战 | 方案 |
|------|------|
| 参数化路由 `/equipment/:id` 的分组归属 | 利用现有 `findRoute()`（已支持参数化匹配），返回的 route 对象新增 `group` 字段；`deriveGroups()` 通过 `findRoute(tab.path).group` 确定归属 |
| 分组状态不改变 tabs 原子结构 | `groups` 为纯派生值（useMemo），`expandedGroupKey` 为独立 state；tabs 数组零改动 |
| sessionStorage 向下兼容 | 旧格式 `{tabs, activeKey}` 无 `expandedGroupKey`，恢复时默认 `null`（不展开任何组）；新格式增加该字段 |
| 手风琴模式 | `expandedGroupKey` 同一时间只存一个 group key（或 null），点击切换时先判断是否同组 |
| Tab 关闭后自动回退 | 若关闭后 expandedGroup 变空 → 自动折叠该组 → 展开最近有标签的组；全空回 `/dashboard` |
| 标签行高度 ≤ 2 行 | GroupTabBar 固定高度 36px，Tab 行固定高度 40px；组行在 ≤1 个有标签组时自动隐藏 |

#### 1.3 技术选型

| 技术点 | 选择 | 理由 |
|--------|------|------|
| 组行 UI | 纯 div + button 自研 GroupTabBar | Ant Design Tabs 不支持双层嵌套；自研可精确控制手风琴、颜色标识、徽标 |
| 标签行 UI | 保持 Ant Design `<Tabs type="card">` | 已有右键菜单、关闭图标等完整交互，改动最小 |
| 颜色标识 | 内联 style 绑定 GROUP_DEFINITIONS.color | 无需额外 CSS 变量，配置驱动 |
| 分组派生 | `useMemo` + 纯函数 | React 最佳实践，避免派生状态同步问题 |
| 持久化 | 沿用 sessionStorage + requestIdleCallback | 不改变现有持久化策略，仅扩展序列化字段 |

---

### 2. File List

```
frontend/src/
├── config/
│   └── groupDefinitions.js          # NEW  分组定义配置（独立模块）
├── routeConfig.js                   # MOD  增加 group 字段 + 导入 GROUP_DEFINITIONS
├── hooks/
│   └── useTabWorkbench.js           # MOD  增加分组状态管理与操作
├── components/
│   ├── TabWorkbench.jsx             # MOD  双层渲染 + 右键菜单升级
│   ├── GroupTabBar.jsx              # NEW  组行组件（手风琴、颜色、徽标）
│   ├── TabContent.jsx               # KEEP 不改动
│   └── Layout.jsx                   # KEEP 不改动
├── styles/
│   └── tabWorkbench.css             # NEW  分组布局专用样式
└── index.css                        # MOD  引入 tabWorkbench.css
```

总计：**3 个修改文件 + 3 个新增文件 = 6 个文件**

---

### 3. Data Structures and Interfaces

```mermaid
classDiagram
    class GROUP_DEFINITIONS {
        <<const>>
        +equipment-group: GroupDef
        +maintenance-group: GroupDef
        +system-group: GroupDef
    }

    class GroupDef {
        +string key
        +string name
        +string color
        +string icon
    }

    class RouteEntry {
        +string path
        +string title
        +React.ComponentType component
        +string? group
    }

    class Tab {
        +string key
        +string path
        +string pattern
        +string title
        +React.ComponentType component
    }

    class DerivedGroup {
        +string groupKey
        +GroupDef definition
        +Tab[] tabs
        +number tabCount
    }

    class TabWorkbenchState {
        +Tab[] tabs
        +string activeKey
        +string? expandedGroupKey
    }

    class UseTabWorkbenchReturn {
        +Tab[] tabs
        +string activeKey
        +string? expandedGroupKey
        +DerivedGroup[] groups
        +Tab[] visibleTabs
        +activateTab(key)
        +openTab(path)
        +closeTab(key)
        +closeOtherTabs(key)
        +closeAllTabs()
        +closeGroupTabs(groupKey)
        +closeOtherGroupTabs(tabKey)
        +toggleGroup(groupKey)
    }

    class GroupTabBarProps {
        +DerivedGroup[] groups
        +string? expandedGroupKey
        +onToggle(groupKey)
        +onCloseGroup(groupKey)
    }

    RouteEntry --> GroupDef : group 引用 GROUP_DEFINITIONS.key
    DerivedGroup --> GroupDef : definition
    DerivedGroup --> Tab : tabs[]
    TabWorkbenchState --> Tab : tabs[]
    UseTabWorkbenchReturn --> DerivedGroup : groups[]
    UseTabWorkbenchReturn --> Tab : visibleTabs[]
    GroupTabBarProps --> DerivedGroup : groups[]
```

---

### 4. Program Call Flow

#### 4.1 点击侧边栏菜单 → 打开标签页（含分组自动展开）

```mermaid
sequenceDiagram
    participant User
    participant Layout as Layout.jsx
    participant Router as React Router
    participant Hook as useTabWorkbench
    participant TW as TabWorkbench.jsx
    participant GB as GroupTabBar.jsx
    participant TC as TabContent.jsx

    User->>Layout: 点击侧边栏「设备清单」
    Layout->>Router: navigate('/equipment')
    Router->>Hook: location.pathname 变化
    Hook->>Hook: findRoute('/equipment') → route.group = 'equipment-group'
    Hook->>Hook: setTabs(追加新 tab)
    Hook->>Hook: deriveGroups(tabs) → groups
    Hook->>Hook: expandedGroupKey 为空 → 自动展开 'equipment-group'
    Hook->>Hook: persistTabs(tabs, activeKey, expandedGroupKey)
    Hook-->>TW: { tabs, groups, expandedGroupKey, visibleTabs, ... }
    TW->>GB: <GroupTabBar groups groups={groups} expandedGroupKey={expandedGroupKey} />
    GB-->>TW: 渲染组行 [设备台账(3)] [维护管理(5)]
    TW->>TW: 渲染标签行 <Tabs items={visibleTabs} />
    TW->>TC: <TabContent path pattern component />
    TC-->>User: 显示设备清单页面
```

#### 4.2 用户点击组标签切换（手风琴 toggle）

```mermaid
sequenceDiagram
    participant User
    participant GB as GroupTabBar.jsx
    participant TW as TabWorkbench.jsx
    participant Hook as useTabWorkbench

    User->>GB: 点击「维护管理」组标签
    GB->>TW: onToggle('maintenance-group')
    TW->>Hook: toggleGroup('maintenance-group')
    Hook->>Hook: expandedGroupKey === 'maintenance-group'? NO
    Hook->>Hook: setExpandedGroupKey('maintenance-group')
    Hook->>Hook: deriveGroups() → visibleTabs = independent + maintenance-group.tabs
    Hook->>Hook: 若 maintenance-group 有标签，激活第一个
    Hook->>Hook: persistTabs(...)
    Hook-->>TW: { expandedGroupKey, visibleTabs, ... }
    TW-->>User: 标签行切换为维护管理组标签
```

#### 4.3 右键菜单 — 关闭组内全部

```mermaid
sequenceDiagram
    participant User
    participant TW as TabWorkbench.jsx
    participant Hook as useTabWorkbench

    User->>TW: 右键标签 → 「关闭全组」
    TW->>Hook: closeGroupTabs('maintenance-group')
    Hook->>Hook: setTabs(过滤掉 group='maintenance-group' 的所有 tab)
    Hook->>Hook: expandedGroupKey === 'maintenance-group' → 找最近有标签的组
    Hook->>Hook: deriveGroups() → 新 visibleTabs
    Hook->>Hook: navigate(下一个 activeKey 的 path)
    Hook->>Hook: persistTabs(...)
    Hook-->>TW: { tabs, groups, expandedGroupKey, visibleTabs }
    TW-->>User: 维护管理组标签全部关闭，自动切换到下一个组
```

#### 4.4 页面刷新 → 恢复标签与分组状态

```mermaid
sequenceDiagram
    participant Browser
    participant Hook as useTabWorkbench

    Browser->>Hook: 页面刷新，useState 初始化
    Hook->>Hook: restoreTabs() 从 sessionStorage 读取
    Hook->>Hook: 旧格式? {tabs, activeKey} → expandedGroupKey = null
    Hook->>Hook: 新格式? {tabs, activeKey, expandedGroupKey} → 恢复 expandedGroupKey
    Hook->>Hook: 遍历 tabs，通过 findRoute() 重新绑定 component
    Hook->>Hook: group 字段不序列化，通过 findRoute 动态获取
    Hook->>Hook: deriveGroups(tabs) → 计算 groups
    Hook->>Hook: 若 expandedGroupKey 对应的组无标签 → 自动折叠
    Hook-->>Browser: TabWorkbench 渲染恢复完成
```

---

### 5. Anything UNCLEAR

| # | 问题 | 当前假设 |
|---|------|----------|
| Q1 | 独立标签（dashboard/supplier/contract）是否也参与"单标签简化"逻辑？ | **假设是**：当仅有独立标签时（如只开了 dashboard），不显示组行 |
| Q2 | `/supplier/:id` 属于独立页面，但它有对应的列表页 `/supplier`，两者是否应视为同一逻辑分组？ | **假设否**：遵循 PRD，独立页面不归组，始终在标签行最前面 |
| Q3 | 组行中的"关闭全组"操作是否需要二次确认？ | **假设否**：遵循现有关闭操作的无确认模式，保持一致性 |
| Q4 | 标签行中的独立标签与分组标签之间是否需要视觉分隔？ | **假设是**：使用 Ant Design Divider 或 CSS border 分隔 |
| Q5 | `expandedGroupKey` 初始值：首次访问时是否默认展开第一个有标签的组？ | **假设是**：首次进入时若 tabs 恢复后有多组，自动展开第一个含标签的组 |

---

## Part B: Task Decomposition

### 6. Required Packages

```
- react@^18.2.0: UI 框架（已有）
- react-router-dom@^6.x: 路由（已有）
- antd@^5.x: 组件库（已有，使用 Tabs / Dropdown / Badge / Button / Tag）
- @ant-design/icons: 图标库（已有）
```

**本次无需新增依赖**，完全基于现有技术栈。

---

### 7. Task List (ordered by dependency)

#### T01: 数据配置与样式基础设施

| 属性 | 值 |
|------|-----|
| **Task ID** | T01 |
| **Priority** | P0 |
| **Dependencies** | 无 |

**Source Files**:
- `frontend/src/config/groupDefinitions.js` — **NEW** 创建 GROUP_DEFINITIONS 配置对象
- `frontend/src/routeConfig.js` — **MODIFY** 每个 route 新增 `group` 字段，导入 GROUP_DEFINITIONS
- `frontend/src/styles/tabWorkbench.css` — **NEW** 创建分组布局基础样式（组行、标签行、颜色变量、响应式基础）
- `frontend/src/index.css` — **MODIFY** 末尾追加 `@import './styles/tabWorkbench.css';`

**内容**:
1. `groupDefinitions.js`：导出 `GROUP_DEFINITIONS` 常量对象，包含 equipment-group / maintenance-group / system-group 三个分组的 key、name、color、icon
2. `routeConfig.js`：18 条路由逐一添加 `group` 字段（参照片区菜单结构），同时导出 `getGroupByPath(path)` 辅助函数
3. `tabWorkbench.css`：定义 `.group-tab-bar`、`.group-tab-item`、`.group-tab-item--active`、`.group-tab-badge`、`.tab-workbench--grouped`、`.tab-workbench--simplified` 等核心 CSS 类
4. `index.css`：一行 `@import` 引入新样式文件

---

#### T02: Hook 层 — 分组状态管理

| 属性 | 值 |
|------|-----|
| **Task ID** | T02 |
| **Priority** | P0 |
| **Dependencies** | T01（需 GROUP_DEFINITIONS 和 route group 字段就位）|

**Source Files**:
- `frontend/src/hooks/useTabWorkbench.js` — **MODIFY** 核心改造
- `frontend/src/config/groupDefinitions.js` — **REFERENCE**（读取分组定义）
- `frontend/src/routeConfig.js` — **REFERENCE**（通过 findRoute 获取 group）

**内容**:
1. **新增 state**：`expandedGroupKey`（useState，初始从 sessionStorage 恢复或默认 null）
2. **新增派生值**：`deriveGroups(tabs)` 纯函数 — 返回 `{ independent, groups }`，groups 为 `[{ groupKey, groupDef, tabs }]`
3. **新增派生值**：`visibleTabs` — 根据 expandedGroupKey 计算当前显示哪些 tab（独立 + 展开组）
4. **新增操作**：
   - `toggleGroup(groupKey)` — 手风琴切换：同组折叠、异组展开
   - `closeGroupTabs(groupKey)` — 关闭指定组内全部标签，自动回退
   - `closeOtherGroupTabs(tabKey)` — 保留当前标签，关闭同组其他标签
5. **修改操作**：
   - `closeTab()` — 关闭后若当前展开组变空，自动折叠并切换到最近有标签的组
   - `closeAllTabs()` — 同时重置 expandedGroupKey
6. **修改持久化**：
   - `persistTabs()` — 序列化增加 `expandedGroupKey`
   - `restoreTabs()` — 反序列化兼容旧格式（无 expandedGroupKey 时默认 null）
7. **URL 监听增强**：新标签打开时若其所属组未展开，自动展开该组

---

#### T03: UI 组件 — 组行 + 双层渲染

| 属性 | 值 |
|------|-----|
| **Task ID** | T03 |
| **Priority** | P0 |
| **Dependencies** | T02（需 Hook 提供 groups / expandedGroupKey / visibleTabs / toggleGroup）|

**Source Files**:
- `frontend/src/components/GroupTabBar.jsx` — **NEW** 组行组件
- `frontend/src/components/TabWorkbench.jsx` — **MODIFY** 集成双层渲染
- `frontend/src/styles/tabWorkbench.css` — **MODIFY** 配合组件结构调整样式

**内容**:
1. **GroupTabBar.jsx**：
   - Props: `{ groups, expandedGroupKey, onToggle, onCloseGroup }`
   - 渲染横向组标签列表，每个标签显示：颜色底色 + 组名 + Badge 数量徽标
   - `expandedGroupKey === groupKey` 时高亮（active 样式）
   - 点击触发 `onToggle(groupKey)`
   - 支持右键菜单：关闭全组（调用 `onCloseGroup(groupKey)`）
   - 无分组（groups.length ≤ 1）时返回 null（自动隐藏）
2. **TabWorkbench.jsx**：
   - 从 Hook 解构新增 `groups / expandedGroupKey / visibleTabs / toggleGroup / closeGroupTabs / closeOtherGroupTabs`
   - 渲染结构：`<GroupTabBar />` + `<Tabs items={visibleTabs} />`
   - 单标签简化逻辑：`visibleTabs.length <= 2 && groups.length <= 1` 时隐藏组行
   - 右键菜单升级：增加「关闭组内其他」「关闭全组」选项
   - "新建标签"下拉菜单按分组组织显示
   - 独立标签与分组标签之间渲染 1px 分隔线
3. **CSS**：配合新的 DOM 结构调整选择器

---

#### T04: 边界处理 + 响应式 + 最终集成

| 属性 | 值 |
|------|-----|
| **Task ID** | T04 |
| **Priority** | P1 |
| **Dependencies** | T03（需完整 UI 就位）|

**Source Files**:
- `frontend/src/components/TabWorkbench.jsx` — **MODIFY** 边界情况处理
- `frontend/src/styles/tabWorkbench.css` — **MODIFY** 响应式与微调
- `frontend/src/index.css` — **MODIFY** 全局样式微调（如需要）

**内容**:
1. **边界情况**：
   - 空状态：`tabs.length === 0` 时的 Spin 显示（保持现有逻辑）
   - 单标签简化：仅 1 个 tab 时完全隐藏组行，退化为传统单行标签
   - 标签超宽：标签行 `overflow-x: auto` + 渐变遮罩指示可滚动
   - 分组全关：所有标签关闭后 `navigate('/dashboard')`
   - URL 直访：刷新/直访时自动展开对应标签所属组
2. **响应式**：
   - 组行标签超宽时横向滚动 + 左右渐变遮罩
   - 标签行小屏时 `tabBarGutter` 缩减
   - 确保标签栏总高度始终 ≤ 2 行（组行 36px + 标签行 40px）
3. **动画**：
   - 组行切换时标签行内容过渡（CSS transition opacity）
4. **最终测试检查**：
   - 确保 sessionStorage 读写正常
   - 确保刷新后分组展开状态正确恢复
   - 确保不影响 TabContent.jsx 和页面组件

---

### 8. Shared Knowledge

```
- 所有路由通过 findRoute(path) 获取 group 归属，不在 tab 对象上持久化 group 字段
- sessionStorage key 保持 'tab_workbench_state'，新增 expandedGroupKey 字段向下兼容
- 分组颜色直接使用 GROUP_DEFINITIONS[key].color 内联样式，不通过 CSS 变量
- 手风琴模式：同一时间 expandedGroupKey 最多一个值（string 或 null）
- 独立标签（无 group 的路由）始终在标签行最前面，不参与分组折叠
- TabContent.jsx 零改动 — 本次不涉及其接口或行为
- P2 需求（拖拽排序、固定标签、组顺序记忆、快捷键）本期不实现
- 徽标数字使用 Ant Design <Badge count={n} overflowCount={99} />
```

---

### 9. Task Dependency Graph

```mermaid
graph TD
    T01[T01: 数据配置与样式基础设施<br/>groupDefinitions.js + routeConfig.js<br/>+ tabWorkbench.css + index.css] --> T02[T02: Hook 层 — 分组状态管理<br/>useTabWorkbench.js]
    T02 --> T03[T03: UI 组件 — 组行 + 双层渲染<br/>GroupTabBar.jsx + TabWorkbench.jsx<br/>+ tabWorkbench.css]
    T03 --> T04[T04: 边界处理 + 响应式 + 最终集成<br/>TabWorkbench.jsx + CSS 完善]
```

---

## Appendix: Key Function Signatures

### routeConfig.js 新增导出

```js
// 新增：GROUP_DEFINITIONS 的路径映射辅助
export function getGroupByPath(path) {
  const route = findRoute(path);
  return route?.group ?? null;
}

// 18 条路由逐条增加 group 字段，例如：
// { path: '/equipment', title: '设备清单', component: lazy(...), group: 'equipment-group' }
```

### groupDefinitions.js

```js
export const GROUP_DEFINITIONS = {
  'equipment-group': { key: 'equipment-group', name: '设备台账', color: '#1677ff', icon: 'ApartmentOutlined' },
  'maintenance-group': { key: 'maintenance-group', name: '维护管理', color: '#52c41a', icon: 'ToolOutlined' },
  'system-group':      { key: 'system-group',      name: '系统管理', color: '#722ed1', icon: 'SettingOutlined' },
};

// 辅助：根据 group key 获取定义，独立 tab 返回 null
export function getGroupDef(groupKey) { return GROUP_DEFINITIONS[groupKey] ?? null; }
```

### useTabWorkbench.js 新增 Hook API

```js
// 新增导出
export default function useTabWorkbench(registry) {
  // ... 现有 state ...
  
  // 新增
  const [expandedGroupKey, setExpandedGroupKey] = useState(null);
  
  // 派生
  const { independent, groups } = useMemo(() => deriveGroups(tabs), [tabs]);
  const visibleTabs = useMemo(() => computeVisibleTabs(tabs, independent, groups, expandedGroupKey), 
    [tabs, independent, groups, expandedGroupKey]);
  
  // 新增操作
  const toggleGroup = useCallback((groupKey) => { ... }, [...]);
  const closeGroupTabs = useCallback((groupKey) => { ... }, [...]);
  const closeOtherGroupTabs = useCallback((tabKey) => { ... }, [...]);
  
  // 修改 closeTab 增加分组感知
  // 修改 closeAllTabs 重置 expandedGroupKey
  // 修改 persistTabs / restoreTabs 支持 expandedGroupKey
  
  return {
    // 现有
    tabs, activeKey, openTab, activateTab, closeTab, closeOtherTabs, closeAllTabs,
    // 新增
    expandedGroupKey, groups, visibleTabs, toggleGroup, closeGroupTabs, closeOtherGroupTabs,
  };
}

// 内部纯函数
function deriveGroups(tabs) { /* 返回 { independent: Tab[], groups: DerivedGroup[] } */ }
function computeVisibleTabs(tabs, independent, groups, expandedGroupKey) { /* 返回 Tab[] */ }
```

### GroupTabBar.jsx

```jsx
/**
 * @param {Object} props
 * @param {DerivedGroup[]} props.groups - 有标签的分组列表
 * @param {string|null} props.expandedGroupKey - 当前展开的组 key
 * @param {(groupKey: string) => void} props.onToggle - 切换展开/折叠
 * @param {(groupKey: string) => void} props.onCloseGroup - 关闭全组
 */
export default function GroupTabBar({ groups, expandedGroupKey, onToggle, onCloseGroup }) {
  if (groups.length <= 1) return null; // 自动隐藏
  // 渲染 group 标签行
}
```

---

## Technical Risk Assessment

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| sessionStorage 格式变更导致旧数据丢失 | 中 | 兼容读取：`expandedGroupKey` 缺失时默认 `null` |
| `deriveGroups()` 频繁重计算 | 低 | `useMemo` 缓存；tab 数量通常 < 30 |
| 参数化路由分组归属错误 | 中 | 复用已验证的 `findRoute()`；单元测试覆盖 `/equipment/123` 等 |
| TabContent `UNSAFE_RouteContext` 兼容 | 低 | TabContent 完全不改动，props 传递路径不变 |
| Ant Design Tabs 升级影响 | 低 | 锁定 antd@^5.x 大版本；标签行仍用标准 `<Tabs>` |
