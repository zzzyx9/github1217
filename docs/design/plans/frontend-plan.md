# 前端权限控制与 UI 原型计划（frontend）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 React PC Web 前端落地「登录 → 拉取 `/users/me` → 权限状态 → 菜单/按钮/路由显隐 → 403 提示」的完整体验链路，并规划静态 HTML+CSS+JS 原型（含登录页、403 页与既有页面权限态），保证 Mock 与真实后端行为一致。

**Architecture:** 前后端分离；前端为 React 19 + TypeScript + Vite 单页应用（`app/`），仅面向 PC 桌面浏览器，不做鸿蒙/Android/iOS/微信小程序；后端为 Python 3.13 + FastAPI + SQLAlchemy + Pydantic，通过 `/api/v1` REST JSON 与 Bearer JWT 交互。前端权限状态存于内存 Context，不持久化权限码；页面显隐为体验层，后端 `require_permission` 为安全边界。

**Tech Stack:** React 19、TypeScript 5.9（strict）、Vite 7、React Router 7、Tailwind CSS 4、Radix UI/shadcn、lucide-react；静态原型为纯 HTML + CSS + JavaScript。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（§4.2.6、§4.3 UI-1~UI-5、§7.1、§7.3、AC-5/AC-7/AC-9）

---

## 全局约束

- 架构固定：前后端分离；仅 PC Web（React 生态），无移动端与微信小程序。
- 权限来源唯一：`GET /api/v1/users/me` 返回的 `is_superuser`、`roles`、`permissions`；不得从 token 解析或 localStorage 伪造权限。
- 权限判定规则：`is_superuser === true` → 全部放行；否则 `required ∈ permissions` 或 `模块:* ∈ permissions`。
- 401：清除 token 跳转 `/login`；403：提示「无权限」，不跳登录、不清 token。
- Mock 模式（`VITE_USE_MOCK=true`）与真实后端模式（`VITE_USE_MOCK=false`）权限行为一致。
- 本期不引入前端测试框架（项目尚未配置 Vitest/Jest），以 `npm run build`、`npm run lint` 与手工验收清单验证。
- 本阶段只编写文档与静态原型规划，不编写应用源码。

## Review Focus

- 刷新页面后：token 存在时必须先拉取 `/users/me`，加载期间不能闪现无权限页面或全部菜单；`/users/me` 返回 401 时回登录页。
- 用户直接输入无权限 URL（如 operator 打开 `/agents/create`）：停留在原 URL 展示无权限页，不跳登录、不空白、不循环重定向。
- 权限请求失败（网络错误/500）：应显示错误与重试入口，不得把用户误判为「无权限」或「未登录」。
- `is_superuser=true` 但 `permissions=[]` 时全部菜单与按钮可见；非超管仅有 `user:*` 时仅 `user` 模块放行，其他模块菜单不渲染。
- Mock 模式：`operator` 登录后与真实后端一样看不到写操作按钮、调用受限接口模拟 403；`admin` 登录全部可见。

---

## 1. 架构设计

### 1.1 前端模块结构

```mermaid
flowchart TD
    Login["pages/Login.tsx"] -->|login 成功写入 token| AuthGuard["components/AuthGuard.tsx"]
    AuthGuard -->|有 token| Provider["contexts/AuthContext.tsx"]
    Provider -->|调用 GET /users/me| API["services/api/*"]
    Provider -->|暴露 user / isSuperuser / hasPermission / refreshProfile / logout| Layout["layouts/DashboardLayout.tsx"]
    Layout -->|菜单过滤| Sidebar["侧边栏菜单"]
    Layout -->|路由元素包裹| Guard["components/PermissionGuard.tsx"]
    Guard -->|有权限| Page["pages/**"]
    Guard -->|无权限| Forbidden["components/Forbidden.tsx（无权限页）"]
    Page --> Hook["hooks/usePermission.ts + <Can code>"]
    Hook -->|按钮显隐/禁用| UI["按钮/操作入口"]
    Page --> Client["services/api/client.ts"]
    Client -->|401| Login
    Client -->|403| Toast["lib/toast.ts + ToastProvider：提示「无权限」"]
```

### 1.2 新增/修改文件清单

| 路径 | 动作 | 职责 |
|------|------|------|
| `app/src/contexts/AuthContext.tsx` | 新增 | 管理当前用户资料、权限集合、加载/错误状态；`hasPermission(code)`、`refreshProfile()`、`logout()` |
| `app/src/hooks/usePermission.ts` | 新增 | 返回 `{ can, isSuperuser, user, loading }` |
| `app/src/components/Can.tsx` | 新增 | `<Can code="user:create" fallback={...} mode="hide|disable">` 条件渲染 |
| `app/src/components/PermissionGuard.tsx` | 新增 | 路由级权限守卫；无权限渲染 `Forbidden`，不重定向 |
| `app/src/components/Forbidden.tsx` | 新增 | 无权限提示页（标题「无权限」、说明、返回工作台按钮） |
| `app/src/components/ToastProvider.tsx`、`app/src/lib/toast.ts` | 新增 | 全局轻量提示，供 403 使用 |
| `app/src/App.tsx` | 修改 | 包裹 `AuthProvider`、`ToastProvider`；为敏感路由添加 `PermissionGuard` |
| `app/src/components/AuthGuard.tsx` | 修改 | 有 token 时确保 AuthContext 已加载资料；加载中显示骨架屏；资料 401 跳登录 |
| `app/src/layouts/DashboardLayout.tsx` | 修改 | 菜单项声明权限码并过滤；系统管理父菜单按子项可见性渲染；用户区显示真实 `username`/`email` |
| `app/src/services/api/client.ts` | 修改 | 保留 401 行为；新增 403 分支：toast「无权限」，抛带 status 的错误，不跳登录 |
| `app/src/services/api/system.ts` | 修改 | `BackendUser` 扩展 `BackendUserMe`（`is_superuser`、`roles: string[]`、`permissions: string[]`）；`getCurrentUser()` 返回新类型 |
| `app/src/services/api/auth.ts`、`services/auth.ts` | 修改 | 导出统一的 `getMe()`；`logout()` 清理 token 与用户 |
| `app/src/services/mock/auth.ts`、`mock/data/system.ts`、`mock/system.ts` | 修改 | Mock `getMe()` 返回 admin/operator 权限资料；权限码清单与新契约同步 |
| `app/src/pages/**`（system/agent/model/prompt/knowledge/tool） | 修改 | 按钮按模块映射表用 `Can`/`usePermission` 控制 |
| `app/src/services/mock/agent.ts` 等业务 mock | 核对 | 受限操作在 Mock 模式可按权限返回 403 模拟（至少 operator 按钮已隐藏） |
| `docs/ui/v1_*.html` ~ `v9_*.html` | 修改 | 增加权限标注、角色切换与权限态演示 |
| `docs/ui/v10_login.html`、`v11_forbidden.html` | 新增 | 登录页与无权限页静态原型 |

### 1.3 权限状态设计（AuthContext）

| 字段/方法 | 类型 | 说明 |
|-----------|------|------|
| `user` | `UserMe \| null` | `{id, username, email, is_active, is_superuser, roles, permissions}` |
| `status` | `'idle' \| 'loading' \| 'ready' \| 'error'` | 资料加载状态；`ready` 前不渲染权限相关 UI |
| `isSuperuser` | `boolean` | `user?.is_superuser === true` |
| `hasPermission(code: string)` | `(code: string) => boolean` | 超管 true；否则精确匹配或取 `code.split(':')[0] + ':*'` 匹配 |
| `refreshProfile()` | `() => Promise<void>` | 调 `GET /users/me`，成功后写入内存状态 |
| `logout()` | `() => void` | 清除 token 与用户状态，跳转 `/login` |

- 初始化：`AuthProvider` 挂载时若存在 token → 调用 `refreshProfile()`；无 token → `idle`，由 `AuthGuard` 跳转登录。
- 不把权限码写入 localStorage；token 仍使用现有 `tokenStorage`。
- 登录成功：写入 token 后调用 `refreshProfile()`，成功后再跳转目标路由。
- 失效刷新：每次页面刷新重新拉取 `/users/me`，管理员修改角色权限后刷新即生效。

### 1.4 HTTP 响应处理（`client.ts`）

| 响应 | 处理 | 用户可见结果 |
|------|------|--------------|
| HTTP 401 | 清 token；若当前路径非 `/login` 则跳转 `/login`；抛 `UnauthorizedError` | 回到登录页 |
| HTTP 403 | 不跳转、不清 token；`toast.error('无权限')`；抛 `ForbiddenError`（携带 status=403） | 右上角 Toast「无权限」，停留当前页 |
| HTTP 200 + `body.code === 403` | 防御性处理：同 403 分支（正常后端应返回真实 403） | 同上 |
| HTTP 200 + 其他业务码 | 保持现有：抛出 `Error(json.message)` | 页面展示错误文案 |
| HTTP 5xx/网络错误 | 抛出错误，页面展示加载失败与重试 | 错误提示，不误判登录态 |

### 1.5 权限判定纯函数

- 新增 `app/src/lib/permission.ts`：`hasPermission(profile, required): boolean`，规则与后端 `has_permission` 一致（`is_superuser` → 精确 → `module:*`）。
- `AuthContext` 与静态原型内联 JS 均实现同一规则，避免前端各页面自行拼字符串判断。

### 1.6 路由与菜单权限映射（UI-2/UI-5）

| 路由 | 页面 | 路由守卫权限 | 菜单权限 |
|------|------|-------------|----------|
| `/login` | 登录 | 公开 | — |
| `/` | 工作台 | 登录即可 | 登录即可 |
| `/profile`、`/settings` | 个人资料/账户设置 | 登录即可 | 用户下拉菜单 |
| `/agents` | Agent 管理 | `agent:list` | `agent:list` |
| `/agents/create` | 创建 Agent | `agent:create` | — |
| `/agents/:id` / `test` / `versions` / `monitor` | Agent 详情/测试/版本/监控 | `agent:list` | — |
| `/agents/:id/edit` | 编辑 Agent | `agent:update` | — |
| `/models` | 模型管理 | `model:list` | `model:list` |
| `/models/create` | 新建模型 | `model:create` | — |
| `/models/:id/edit` | 编辑模型 | `model:update` | — |
| `/models/:id/test` | 模型测试 | `model:list` | — |
| `/models/providers` | 供应商管理 | `provider:list` | —（模型页入口） |
| `/prompts` | Prompt 管理 | `prompt:list` | `prompt:list` |
| `/prompts/create` | 创建 Prompt | `prompt:create` | — |
| `/prompts/:id/edit` | 编辑 Prompt | `prompt:update` | — |
| `/prompts/:id/versions` | 版本历史 | `prompt:list` | — |
| `/knowledge` | 知识库 | `knowledge:list` | `knowledge:list` |
| `/knowledge/create` | 创建知识库 | `knowledge:create` | — |
| `/knowledge/:id` / `documents` / `segments` / `test` | 知识库详情/文档/分段/检索测试 | `knowledge:list`（操作按钮另需对应权限） | — |
| `/tools` | 工具管理 | `tool:list` | `tool:list` |
| `/tools/create` | 注册工具 | `tool:create` | — |
| `/tools/:id` | 工具详情 | `tool:list` | — |
| `/conversations` | 对话日志 | `conversation:list` | `conversation:list` |
| `/conversations/:id` | 对话详情 | `conversation:detail` | — |
| `/analytics` | 数据统计 | `analytics:view` | `analytics:view` |
| `/analytics/costs`、`/analytics/evaluation` | 统计子页 | `analytics:view` | — |
| `/system/users` | 用户管理 | `user:list` | 系统管理子菜单 `user:list` |
| `/system/roles` | 角色管理 | `role:list` | 系统管理子菜单 `role:list` |
| `/system/permissions` | 权限管理 | `permission:list` | 系统管理子菜单 `permission:list` |
| `/system/api-keys` | API 密钥 | `system:api_keys` | 系统管理子菜单 `system:api_keys` |
| `/system/audit` | 审计日志 | `system:audit` | 系统管理子菜单 `system:audit` |
| `/system/alerts` | 告警规则 | `system:alerts` | 系统管理子菜单 `system:alerts` |
| `/system/settings` | 系统配置 | `system:settings` | 系统管理子菜单 `system:settings` |

- 侧边栏「系统管理」父菜单：仅当至少一个子菜单项有权限时渲染；当前路由属于 `/system/*` 时自动展开。
- 对话日志、数据统计、API 密钥、审计日志、告警规则、系统配置为**预留模块**：后端暂未实现，前端仅按权限码控制菜单渲染，页面功能维持现状（Mock 数据/占位）。

### 1.7 页面按钮权限总表（UI-3）

| 模块 | 页面 | 操作元素 | 权限码 | 详细映射 |
|------|------|----------|--------|----------|
| 用户 | 用户管理 | 新建用户 | `user:create` | `user-plan.md` §2.2 |
| | | 分配角色 | `user:assign_roles`（弹窗加载角色列表另需 `role:list`） | 同上 |
| | | 删除用户 | `user:delete` | 同上 |
| 角色 | 角色管理 | 创建角色 | `role:create` | `role-plan.md` §2.2 |
| | | 编辑 / 分配权限 / 删除 | `role:update` / `role:assign_permissions` / `role:delete` | 同上 |
| 权限 | 权限管理 | 创建 / 编辑 / 删除 | `permission:create` / `permission:update` / `permission:delete` | `permission-plan.md` §2.2 |
| 供应商 | 供应商管理 | 添加入口 / 新增 / 编辑 / 测试连接 / 删除 | `provider:list` / `provider:create` / `provider:update` / `provider:test_connection` / `provider:delete` | `provider-plan.md` §2.2 |
| 模型 | 模型管理 | 新建 / 编辑 / 删除 | `model:create` / `model:update` / `model:delete` | `model-plan.md` §2.2 |
| Prompt | Prompt 管理 | 创建 / 编辑 / 发布 / 删除 / 回滚 | `prompt:create` / `prompt:update` / `prompt:publish` / `prompt:delete` / `prompt:rollback` | `prompt-plan.md` §2.2 |
| 知识库 | 知识库管理 | 创建 / 编辑与配置保存 / 删除 / 上传与重试 / 检索测试 | `knowledge:create` / `knowledge:update` / `knowledge:delete` / `knowledge:upload` / `knowledge:test_retrieval` | `knowledge-plan.md` §2.2 |
| 工具 | 工具管理 | 注册 / 编辑 / 删除 / 启停 / 测试 | `tool:create` / `tool:update` / `tool:delete` / `tool:toggle` / `tool:test` | `tool-plan.md` §2.2 |
| Agent | Agent 管理 | 新建 / 编辑 / 删除 / 启停 / 发布 / 回滚 | `agent:create` / `agent:update` / `agent:delete` / `agent:toggle` / `agent:publish` / `agent:rollback` | `agent-plan.md` §2.2 |
| 系统 | 用户/角色/权限管理 | 见各自模块 | 见各自模块 | — |
| | API 密钥/审计/告警/系统配置 | 页面内写操作 | `system:api_keys` / `system:audit` / `system:alerts` / `system:settings`（预留，当前模块级控制） | 本节 |

### 1.8 Mock 模式一致性（AC-9）

| 场景 | Mock 实现 |
|------|-----------|
| Mock 登录 | 保留现有任意非空用户名/密码可登录；`localStorage.user` 不再作为权限来源 |
| Mock `getMe` | 根据登录用户名返回资料：`operator` → `{is_superuser:false, roles:["operator"], permissions:[12 个只读码]}`；其余（含 `admin`）→ `{is_superuser:true, roles:["admin"], permissions:[67 个权限码]}` |
| 权限判定 | 与真实后端共用前端 `hasPermission` 逻辑（超管/精确/通配） |
| 403 模拟 | `mock` 服务对被隐藏的操作不提供入口；若通过手工调用触发，可在对应 mock 方法检查当前 mock 资料权限并抛出带 `status=403` 的错误，走统一 Toast 分支 |
| Mock 权限数据 | `mock/data/system.ts` 及 `mock/auth.ts` 内的权限码从 `agent:read` 等旧格式同步为 `模块:操作` 新规范（至少覆盖 operator 只读 12 码与 admin 全量） |
| 环境切换 | `app/.env.local` 设 `VITE_USE_MOCK=false` 走真实后端；`true` 走 Mock；两模式下菜单/按钮/403 表现一致 |

---

## 2. UI 设计（静态原型）

### 2.1 原型文件组织

| 文件 | 页面 | 本期调整 |
|------|------|----------|
| `docs/ui/v1_dashboard.html` | 工作台 | 菜单权限标注 + 角色切换；工作台登录即可见 |
| `docs/ui/v2_agents.html` | Agent 管理 | 新建/编辑/删除/启停/发布/回滚按钮权限态 |
| `docs/ui/v3_models.html` | 模型管理 | 新建/编辑/删除 + 供应商切换视图与权限态 |
| `docs/ui/v4_prompts.html` | Prompt 管理 | 创建/编辑/删除/发布/回滚权限态 |
| `docs/ui/v5_kb.html` | 知识库管理 | 创建/编辑/删除/上传/重试/检索测试权限态 |
| `docs/ui/v6_tools.html` | 工具管理 | 注册/编辑/删除/启停/测试权限态 |
| `docs/ui/v7_conversations.html` | 对话日志（预留） | 菜单 `conversation:list` 显隐；导出等按钮 `conversation:export` 预留标注 |
| `docs/ui/v8_analytics.html` | 数据统计（预留） | 菜单 `analytics:view` 显隐；导出按钮 `analytics:export` 预留标注 |
| `docs/ui/v9_system.html` | 系统管理 | 补全用户/角色/权限管理表格与按钮权限态；预留子菜单权限码 |
| `docs/ui/v10_login.html` | 登录页（新增） | 用户名/密码/验证码/错误提示/加载态 |
| `docs/ui/v11_forbidden.html` | 无权限页（新增） | 403 提示与返回工作台 |

### 2.2 视觉规范（PC 桌面）

| 项 | 取值 |
|----|------|
| 设计基线 | 沿用 `docs/ui/v1_dashboard.html` 当前样式体系（`docs/design/ui/ChenguangAgentDesign.md` 的旧配色作为历史参考，不再作为实现依据；如需统一，后续单独更新设计文档） |
| 主色 / 侧边栏 / 背景 / 卡片 | `#2563EB` / `#0F172A` / `#F1F5F9` / `#FFFFFF` |
| 成功 / 警告 / 危险 | `#10B981` / `#F59E0B` / `#EF4444` |
| 圆角 / 间距 | `8px / 6px / 4px`；卡片内边距 20px；内容区最大宽度 1200px |
| 字体 | `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`；正文 14px，标题 24px |
| 布局 | 左侧栏 240px + 顶栏 56px + 内容区；PC 优先，最小推荐宽度 1280px；窄窗口沿用现有 768px 媒体查询折叠侧边栏（不作为移动端适配承诺） |
| 可访问性 | 对比度 ≥ 4.5:1；交互元素 `title`/`aria-label`；权限隐藏元素不占位、不可 Tab 聚焦 |

### 2.3 原型权限演示机制（纯静态 JS）

1. 每个受控元素声明 `data-permission="user:create"` 与可选 `data-permission-mode="hide|disable"`（默认 `hide`）。
2. 顶部栏右侧增加「原型角色」下拉：`管理员(admin)` / `运营人员(operator)`；选择值存 `sessionStorage.prototype_role`，默认 `admin`。
3. 内联 JS 定义两个演示权限集合：
   - `admin`：`isSuperuser: true`，全部可见。
   - `operator`：仅 12 个只读权限码（`*:list` 等，见 `database-plan.md` §4.2），写操作元素隐藏；无 `system:*`、`user:create` 等。
4. 页面加载/切换角色时遍历带 `data-permission` 的元素，按同一判定规则（超管 → 精确 → `模块:*`）显示/隐藏或禁用；菜单项带 `data-menu-permission` 同理。
5. 菜单「系统管理」按子项可见性决定是否显示；工作台菜单始终可见。
6. 原型内提供「模拟无权限访问」演示链接（如 operator 角色下展示一个指向受限页的占位链接），点击跳转 `v11_forbidden.html`；`v11_forbidden.html` 保留侧边栏与顶栏，内容区展示无权限说明与「返回工作台」按钮。
7. 原型不发起真实网络请求；403 Toast 可用按钮触发演示（右上角滑入、3 秒自动消失、文案「无权限」）。

### 2.4 登录页原型（`v10_login.html`）

- 居中卡片布局；品牌区 + 表单区；字段：用户名、密码、验证码（输入框 + 可点击刷新的验证码图片占位）。
- 登录按钮加载态；空值/验证码错误/凭据错误提示；成功跳 `v1_dashboard.html` 并写入 `sessionStorage.prototype_role='admin'`。
- 页脚展示演示账号提示：`admin / 123456`（管理员）、`operator / 123456`（运营人员只读）。
- 表单交互与 `app/src/pages/Login.tsx` 保持一致，便于评审对照。

### 2.5 无权限页原型（`v11_forbidden.html`）

- 侧边栏与顶栏保留（当前用户仍处于登录态）；内容区居中盾牌/锁图标 + 「无权限」标题 + 说明「您没有访问该页面的权限，请联系管理员分配权限」+ 次按钮「返回工作台」。
- 不出现「重新登录」主按钮（与 401 区分）；不自动跳转。
- 路由守卫/无权限状态在真实应用中由 `PermissionGuard` 渲染 `Forbidden`，保留原始 URL。

---

## 3. 数据库设计（概念模型 + 物理模型）

前端不直接拥有数据库表，仅消费 `/users/me` 的权限数据模型。

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class UserMe {
        +int id
        +str username
        +str email
        +bool is_active
        +bool is_superuser
        +list~str~ roles
        +list~str~ permissions
    }
    class Role {
        +int id
        +str code
        +str name
    }
    class Permission {
        +int id
        +str code
        +str name
    }
    UserMe ..> Role : roles 为角色 code 列表
    Role "n" -- "n" Permission : role_permissions
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned_to
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : granted_via
    USERS {
        bigint id PK
        varchar username UK
        varchar email UK
        boolean is_active
        boolean is_superuser
    }
    ROLES {
        bigint id PK
        varchar code UK
        varchar name
    }
    PERMISSIONS {
        bigint id PK
        varchar code UK
        varchar name
    }
    USER_ROLES {
        bigint user_id PK,FK
        bigint role_id PK,FK
    }
    ROLE_PERMISSIONS {
        bigint role_id PK,FK
        bigint permission_id PK,FK
    }
```

### 3.3 前端本地存储

| 键 | 位置 | 内容 | 说明 |
|----|------|------|------|
| `access_token` | localStorage | JWT | 现有 `tokenStorage`；401/退出时清除 |
| `user` | localStorage | 现有登录残留用户信息 | Mock 旧逻辑使用；权限改造后**不作为权限来源**，可保留兼容或移除 |
| `prototype_role` | sessionStorage | `admin` / `operator` | 仅静态原型使用，不进真实应用 |

- 本期无数据库结构变更；权限模型详见 `database-plan.md` §3~§4。

---

## 4. 实施任务

### Task 1: 权限纯函数、AuthContext 与类型扩展

**Files:**
- Create: `app/src/lib/permission.ts`、`app/src/contexts/AuthContext.tsx`
- Modify: `app/src/services/api/system.ts`、`app/src/services/api/auth.ts`、`app/src/services/auth.ts`、`app/src/services/mock/auth.ts`
- Verify: `cd app && npm run build && npm run lint`

**Interfaces:**
- Consumes: `GET /api/v1/users/me` 新响应 `UserMe {id, username, email, is_active, is_superuser, roles: string[], permissions: string[]}`。
- Produces: `hasPermission(profile, required): boolean`；`AuthProvider` 与 `useAuth()` 暴露 `user/status/isSuperuser/hasPermission/refreshProfile/logout`；`authService.getMe()` 在 Mock/真实模式均可用。

- [ ] Step 1: 在 `system.ts` 新增 `BackendUserMe` 类型并使 `getCurrentUser()` 返回该类型；`authService` 暴露 `getMe()`。
- [ ] Step 2: 实现 `hasPermission(profile, required)`，覆盖超管、精确、`module:*` 与非法 code。
- [ ] Step 3: 实现 `AuthProvider`：挂载时若有 token 调 `refreshProfile()`；暴露 `status` 与加载失败重试；`logout()` 清 token 与状态。
- [ ] Step 4: Mock `getMe()` 按 §1.8 规则返回 admin/operator 资料；同步 Mock 权限码到新规范。
- [ ] Step 5: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 6: 提交：`git add app/src/lib/permission.ts app/src/contexts/AuthContext.tsx app/src/services && git commit -m "feat: 新增前端权限状态与用户资料加载"`。

### Task 2: 403 提示与 401 行为统一

**Files:**
- Create: `app/src/components/ToastProvider.tsx`、`app/src/lib/toast.ts`
- Modify: `app/src/services/api/client.ts`、`app/src/App.tsx`
- Verify: `cd app && npm run build && npm run lint`

**Interfaces:**
- Consumes: 后端 401/403 响应契约。
- Produces: `toast.error('无权限')`；`apiClient` 对 401/403 分别处理，异常对象携带 `status`。

- [ ] Step 1: 实现 `ToastProvider`/`toast`（右上角提示、自动消失、可关闭）；在 `App.tsx` 根部挂载。
- [ ] Step 2: 修改 `client.ts`：401 保持清 token 并跳 `/login`（避免在 `/login` 重复跳转）；403（或 `json.code===403`）调用 `toast.error('无权限')` 并抛 `status=403` 错误，不清 token、不跳转。
- [ ] Step 3: 处理 401 并发请求：确保多个同时 401 只触发一次跳转（如幂等判断当前路径）。
- [ ] Step 4: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 5: 手工验收：token 失效访问任意页 → 跳登录；operator 触发受限请求 → 停留当前页且出现「无权限」Toast。
- [ ] Step 6: 提交：`git add app/src/components/ToastProvider.tsx app/src/lib/toast.ts app/src/services/api/client.ts app/src/App.tsx && git commit -m "feat: 前端区分 401 与 403 处理"`。

### Task 3: 路由守卫、菜单与页面按钮权限显隐

**Files:**
- Create: `app/src/hooks/usePermission.ts`、`app/src/components/Can.tsx`、`app/src/components/PermissionGuard.tsx`、`app/src/components/Forbidden.tsx`
- Modify: `app/src/components/AuthGuard.tsx`、`app/src/layouts/DashboardLayout.tsx`、`app/src/App.tsx`、`app/src/pages/**`
- Verify: `cd app && npm run build && npm run lint`

**Interfaces:**
- Consumes: `useAuth()` / `hasPermission`。
- Produces: 菜单与按钮显隐；路由无权限渲染 `Forbidden` 且保留 URL。

- [ ] Step 1: 实现 `usePermission()`、`<Can>`（支持 `fallback`、`mode="hide|disable"`）、`<PermissionGuard required="...">`、`<Forbidden />`。
- [ ] Step 2: `AuthGuard` 配合 `AuthContext`：加载中显示骨架屏；无 token 跳 `/login`；资料加载 401 跳 `/login`；错误状态显示重试。
- [ ] Step 3: `DashboardLayout` 按 §1.6 菜单权限过滤；系统管理父菜单按子项可见性渲染并自动展开；用户区展示 `/users/me` 的 `username`/`email`。
- [ ] Step 4: `App.tsx` 为路由元素添加 `PermissionGuard`（创建/编辑/详情/预留页按 §1.6 表）。
- [ ] Step 5: 按 §1.7 与各模块计划在页面中包裹按钮与操作入口（system/agent/model/prompt/knowledge/tool）。
- [ ] Step 6: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 7: 手工验收：admin 全菜单全按钮；operator 仅见 `/`、`/agents`、`/models`、`/prompts`、`/knowledge`、`/tools`、`/conversations`、`/analytics`、`/system/users`、`/system/roles`、`/system/permissions` 中具只读权限的菜单项，页面无写操作按钮；直接输入 `/agents/create` 或 `/system/api-keys` 展示无权限页。
- [ ] Step 8: 提交：`git add app/src && git commit -m "feat: 前端菜单按钮与路由按权限控制"`。

### Task 4: Mock/真实模式一致性验证

**Files:**
- Verify: `app/.env.local`、`app/src/services/mock/**`、`app/src/services/api/**`
- Verify: `docs/design/plans/frontend-plan.md` §1.8

**Interfaces:**
- Consumes: Task 1~3 实现。
- Produces: AC-9 验证记录（Mock vs 真实后端行为一致的对照表）。

- [ ] Step 1: Mock 模式（`VITE_USE_MOCK=true`）分别以 `admin`/`operator` 登录，记录菜单集合、按钮显隐、403 表现。
- [ ] Step 2: 真实后端模式（`VITE_USE_MOCK=false`）以同样账号登录，逐项对比 `admin`/`operator` 可见菜单与按钮，确认一致。
- [ ] Step 3: 验证刷新页面后权限恢复、退出登录后回到登录页、token 过期后跳登录。
- [ ] Step 4: 将对照结果记录到验收报告/PR 描述；提交（如有 Mock 数据修正）：`git add app/src/services/mock && git commit -m "fix: 同步 Mock 权限数据"`。

### Task 5: 静态 UI 原型更新与新增

**Files:**
- Create: `docs/ui/v10_login.html`、`docs/ui/v11_forbidden.html`
- Modify: `docs/ui/v1_dashboard.html` ~ `docs/ui/v9_system.html`
- Verify: 浏览器离线打开每个原型文件

**Interfaces:**
- Consumes: 本节 §2 设计规范与各模块计划 UI 映射。
- Produces: 可在 admin/operator 间切换的静态原型，覆盖菜单/按钮显隐、登录、无权限页与 Toast。

- [ ] Step 1: 为 v1~v9 导航项与按钮添加 `data-permission`/`data-menu-permission` 标记，补充顶部角色切换控件与统一权限判定内联 JS。
- [ ] Step 2: 按各模块计划 §2.3 更新对应原型的按钮、表格、弹窗与权限态；`v9_system.html` 补齐用户/角色/权限管理表格。
- [ ] Step 3: 新建 `v10_login.html`、`v11_forbidden.html`，统一引用 v1 样式变量。
- [ ] Step 4: 浏览器逐一验证 v1~v11：admin 全部可见；operator 仅只读菜单与无写操作按钮；v10 登录跳转 v1；v11 可返回工作台。
- [ ] Step 5: 提交：`git add docs/ui && git commit -m "docs: 更新 RBAC 静态原型并新增登录与无权限页"`。

---

## 5. 验收标准

- UI-1：登录成功后调用 `/users/me` 并存入内存 Context，全局可读取 `roles/permissions/is_superuser`。
- UI-2：侧边栏菜单按 §1.6 权限过滤；operator 仅见只读菜单；admin 全可见。
- UI-3：各页面操作按钮按 §1.7 与各模块映射显隐/禁用；提供 `usePermission()` 与 `<Can>`。
- UI-4：HTTP 403 弹出「无权限」提示，不跳登录、不清 token；401 仍清 token 跳登录。
- UI-5：手动输入无权限路由展示无权限页而非空白/循环跳转。
- AC-5：operator 与 admin 登录后的菜单/按钮表现符合预期。
- AC-7：403 行为符合 UI-4。
- AC-9：Mock 模式与真实后端模式权限行为一致。
- 静态原型 v1~v11 可离线打开并演示 admin/operator 两种权限态。
