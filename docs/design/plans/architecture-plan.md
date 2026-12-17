# 辰光 Agent 平台总体架构设计计划（RBAC V2）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 基于 PRD V2（`docs/prd/PROJECT_SPEC_V2.md`），在既有前后端分离平台上规划认证落地、RBAC 授权、权限下发、前端权限显隐、UI 静态原型与数据库设计，形成可逐模块落地的计划体系。

**Architecture:** 前后端分离的 PC Web 应用。前端为 React 19 + TypeScript + Vite 单页应用（位于 `app/`），仅面向桌面浏览器，不做鸿蒙/Android/iOS/微信小程序；后端为 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2（位于 `src/`），以 `/api/v1` 提供 REST JSON 接口，通过 Bearer JWT 认证、权限码授权。

**Tech Stack:** React 19、TypeScript 5.9、Vite 7、React Router 7、Tailwind CSS 4、Radix UI；Python 3.13、FastAPI、SQLAlchemy 2.0（async）、Pydantic v2；SQLite（开发）/ MySQL（可选）；fakeredis（开发）/ Redis；MinIO；pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`

---

## 全局约束

- 架构固定为前后端分离，不是单体应用；前端仅为 React PC Web，不支持任何移动端（鸿蒙、Android、iOS）和微信小程序。
- 后端固定 Python + FastAPI + SQLAlchemy + Pydantic，沿用五件套结构（`model.py`/`schema.py`/`repository.py`/`service.py`/`api.py`）与 `Depends` 依赖注入。
- 本期仅实现 RBAC：不做 SSO/第三方登录、不做数据行级权限、不做多租户、不实现智能助手（仅占位）。
- 授权判定顺序：`is_superuser=true` 放行 → 权限码精确命中 → 模块通配码 `module:*` 命中 → 否则 403。
- 认证/授权失败返回真实 HTTP 401/403 且 body 保持 `{code, message, data}`；其余业务异常维持 HTTP 200 + `body.code`。
- 无表结构变更、无 Alembic 迁移；仅扩充 `init_data.py` 的权限/角色/用户种子数据。
- 前端显隐只是体验优化，后端 `require_permission` 才是安全边界；Mock 模式与真实后端权限行为必须一致。
- 本阶段**只编写文档**（计划书、设计图、静态原型规划），不编写或修改业务源码。

## Review Focus

- 前端直接输入无权限 URL 时不能空白或死循环，应停留在当前地址并展示无权限页面。
- 多角色权限叠加或重复赋权时，`/users/me` 返回去重后的权限码，后端判定取并集且不因重复失效。
- `is_superuser=true` 但未绑定任何角色时，所有受保护接口仍应放行。
- 公开接口白名单之外的接口（包括现有 `POST /api/v1/captcha`）不能被未登录请求访问。
- Mock 模式与真实后端切换后，同一用户（尤其 `operator`）的菜单/按钮显隐与 401/403 行为一致。

---

## 1. 范围与已确定决策

| 决策点 | 结论 | 依据 |
|--------|------|------|
| 部署形态 | 前后端分离，独立构建、独立部署 | 用户已确定 |
| 前端终端 | PC Web（React + TS + Vite），无移动端、无小程序 | 用户已确定 |
| 后端技术 | Python + FastAPI + SQLAlchemy + Pydantic | 用户已确定 |
| 认证方式 | 沿用验证码 + bcrypt + JWT（30 分钟），Bearer 头传递 | PRD 2.1 / 4.1 |
| 授权方式 | `require_permission(required)` 依赖工厂 + 权限码 `模块:操作` | PRD 4.2.5 / 9 |
| 权限下发 | 扩展 `GET /api/v1/users/me` | PRD 4.2.6 / 9 |
| 错误契约 | 认证/授权用真实 HTTP 401/403 + 统一 body；其他业务异常不变 | PRD 5.1 |
| 数据库 | 复用现有 `users/roles/permissions` 及业务表，不新增/修改表结构 | PRD 6.2 |
| 本期不做 | 智能助手、行级权限、多租户、SSO/第三方登录、未实现后端模块 | PRD 1.3 / 3.2 |

---

## 2. 系统总体架构

```mermaid
flowchart LR
    subgraph Client["前端 app/（React 19 + TS + Vite，PC Web）"]
        Pages["页面 pages/ 与组件"] --> AuthState["AuthContext / usePermission / Can"]
        AuthState --> Service["services/ 数据服务层"]
        Service -->|"VITE_USE_MOCK=false"| Http["services/api/*（apiClient）"]
        Service -->|"VITE_USE_MOCK=true"| Mock["services/mock/*"]
    end

    Http -->|"HTTP/JSON\nAuthorization: Bearer <JWT>"| GW["FastAPI /api/v1（src/main.py）"]
    subgraph Backend["后端 src/"]
        GW --> Deps["core/deps.py\nget_current_user / require_permission"]
        Deps --> Mods["modules/*\napi → service → repository → model"]
        Mods --> ORM["SQLAlchemy 2.0 async"]
    end

    ORM --> DB[("SQLite 开发 / MySQL 生产\nchenguang.db 或 docker 服务")]
    Mods --> Cache[("fakeredis / Redis\n验证码 captcha:{key}")]
    Mods --> MinIO[("MinIO\n知识库文档")]
    Auth["modules/auth + captcha"] --> Cache
    Auth --> ORM
```

### 2.1 模块边界

| 层 | 模块 | 职责 | 是否本期改造 |
|----|------|------|--------------|
| 横切 | `src/core/deps.py` | 解析 JWT、获取当前用户、权限校验依赖 | 是（核心） |
| 横切 | `src/core/exceptions.py` | 统一异常与 401/403 处理器 | 是 |
| 横切 | `src/core/permissions.py`（新增） | 权限码汇总、通配匹配等纯函数 | 是（新增） |
| 认证 | `auth` / `captcha` | 登录、验证码、JWT 签发 | 是（401 契约） |
| 系统管理 | `user` / `role` / `permission` | 用户、角色、权限 CRUD 与分配；`/users/me` 权限下发 | 是 |
| 业务 | `provider` / `model` / `prompt` / `knowledge` / `tool` / `agent` | 各业务接口挂载认证与权限码 | 是（仅 api 层声明 + 测试） |
| 预留 | `conversation` / `analytics` / `system(api_keys/audit/alerts/settings)` | 前端页面已存在、后端未实现，权限码仅定义 | 否（仅权限码/菜单） |
| 前端 | `app/src/` | 登录态权限存储、菜单/按钮/路由显隐、403 处理、Mock 同步 | 是 |
| 文档 | `docs/ui/`、`docs/design/plans/` | 静态 HTML 原型与模块计划书 | 规划 |

### 2.2 后端分层约定

- 路由层 `api.py`：声明路径与 `Depends(require_permission("..."))`，调用 Service，返回 `ResponseSchema[...]`。
- 服务层 `service.py`：业务规则、校验、事务；不感知 HTTP 状态码。
- 数据层 `repository.py`：继承 `BaseRepository[T]`，提供 `get_page` 等查询。
- 模型层 `model.py`：继承 `BaseModel`（`id`、`created_at`、`updated_at`）；`User.roles`、`Role.permissions` 使用 `lazy="selectin"`。
- 依赖注入：`get_db`、`get_current_user`、`require_permission`、`PageParams`。

---

## 3. 认证与授权调用链

```mermaid
sequenceDiagram
    autonumber
    participant U as 浏览器（React）
    participant API as FastAPI 路由
    participant Dep as core/deps.py
    participant DB as 数据库
    U->>API: 请求受保护接口 + Authorization: Bearer JWT
    API->>Dep: get_current_user / require_permission(required)
    Dep->>Dep: 解析 Bearer；缺失/非法/过期 → HTTP 401
    Dep->>DB: 按 sub 查询 User（selectin 加载 roles→permissions）
    alt 用户不存在或 is_active=false
        Dep-->>U: HTTP 401 {code:401, message:"未登录或 token 已过期"}
    else 已认证
        Dep->>Dep: is_superuser → 放行
        Dep->>Dep: 精确匹配 required 或 module:* 通配
        alt 无权
            Dep-->>U: HTTP 403 {code:403, message:"无权限"}
        else 有权
            Dep-->>API: 返回当前用户 User
            API->>DB: 执行业务查询/变更
            API-->>U: HTTP 200 {code:200, message:"success", data:...}
        end
    end
```

### 3.1 前端权限状态流

1. 登录成功：前端调用 `POST /api/v1/auth/login` 获取 token 并写入 `localStorage.access_token`。
2. 进入受保护布局：`AuthGuard` 确认有 token 后，`AuthProvider` 调用 `GET /api/v1/users/me` 获取 `is_superuser`、`roles`、`permissions`。
3. 权限计算：模块级/上下文 `hasPermission(code)` 规则为 `is_superuser || code ∈ permissions || 所属模块通配码 ∈ permissions`。
4. 渲染：侧边栏菜单、页面按钮、路由守卫统一使用该结果；403 由 `client.ts` 弹出「无权限」提示，不清理 token、不跳登录。
5. 退出登录或 token 失效：清 token 与用户上下文，回到 `/login`。

---

## 4. 接口契约与错误语义

| 场景 | HTTP 状态 | body | 前端行为 |
|------|-----------|------|----------|
| 未登录 / token 无效 / 过期 / 用户不存在或禁用 | 401 | `{code:401, message:"未登录或 token 已过期", data:null}` | 清 token，跳转 `/login` |
| 已登录但缺少权限码/通配 | 403 | `{code:403, message:"无权限", data:null}` | 提示「无权限」，停留当前页，不清 token |
| 其他业务异常（`BizException`） | 200 | `{code:<业务码>, message, data:null}` | 展示 message，保持现状 |
| 未捕获异常 | 500 | `{code:500, message:"服务器内部错误", data:null}` | 保持现状 |

公开接口仅限：`POST /api/v1/auth/login`、`GET /api/v1/captcha`、`GET /health`。其余接口（含现有 `POST /api/v1/captcha`）均不列入公开白名单。

---

## 5. 部署与环境拓扑

```mermaid
flowchart TB
    Browser["PC 浏览器（Chrome / Edge / Firefox）"] -->|"静态资源"| Web["前端静态站点\napp/dist（Vite build）"]
    Browser -->|"REST /api/v1 + Bearer JWT"| API["后端 Uvicorn\nuvicorn src.main:app --port 8080"]
    API --> SQLite[("SQLite 文件 chenguang.db\n本地开发默认")]
    API -.可选.-> MySQL[("MySQL 8\ndocker compose")]
    API --> RedisC[("fakeredis 内存\n或 Redis")]
    API --> MinIO[("MinIO\n知识库文档")]
```

- 开发：`cd app && npm run dev`（Vite 5173）+ `uvicorn src.main:app --port 8080 --reload`；CORS 允许 `localhost:3000`、`localhost:5173`。
- 生产：前端 `npm run build` 产物可由 Nginx/静态服务器托管，后端独立进程部署；两者只通过 HTTP API 交互。
- 缓存与存储：验证码使用 Redis/fakeredis；知识库文档使用 MinIO；数据库开发默认 SQLite。
- 适配范围：桌面浏览器；不提供移动端 App、鸿蒙/HarmonyOS、Android/iOS 原生包或微信小程序。

---

## 6. 文件结构映射

| 路径 | 动作 | 责任 |
|------|------|------|
| `src/core/deps.py` | 修改 | `get_current_user` 改为真实 401；新增 `require_permission(required)` |
| `src/core/exceptions.py` | 修改 | 新增带 HTTP 状态码的认证/授权异常及处理器 |
| `src/core/permissions.py` | 新增 | `collect_permission_codes(user)`、`has_permission(user, required)` |
| `src/modules/auth/*`、`captcha/*` | 核对/微调 | 公开接口白名单、登录与验证码流程保持不变 |
| `src/modules/user/api.py`、`schema.py`、`service.py` | 修改 | 接口挂载权限；`/users/me` 扩展响应 |
| `src/modules/role/api.py`、`permission/api.py` | 修改 | 接口挂载权限 |
| `src/modules/{provider,model,prompt,knowledge,tool,agent}/api.py` | 修改 | 按附录 B 挂载 `require_permission` |
| `init_data.py` | 修改 | 58 个权限码 + 通配码种子；admin/operator 角色与演示账号；幂等增量 |
| `test/` | 新增 | 认证 401、授权 403、通配、超管、`/users/me`、种子幂等测试 |
| `app/src/contexts/AuthContext.tsx` | 新增 | 登录用户与权限状态、`hasPermission` |
| `app/src/hooks/usePermission.ts`、`components/Can.tsx`、`components/PermissionGuard.tsx` | 新增 | 权限 Hook、条件渲染、路由守卫 |
| `app/src/services/api/client.ts`、`services/api/auth.ts`、`services/mock/*` | 修改 | 403 提示、401 跳转、`/users/me`、Mock 权限同步 |
| `app/src/layouts/DashboardLayout.tsx`、`pages/**` | 修改 | 菜单/按钮按权限显隐 |
| `docs/ui/v1..v9_*.html`、`docs/ui/v10_login.html`、`docs/ui/v11_forbidden.html` | 更新/新增 | 静态 HTML + CSS + JS 原型：角色切换、权限显隐、登录、403 |
| `docs/design/plans/*-plan.md` | 新增 | 本批次模块计划书 |

---

## 7. UI 原型设计总则

- 原型文件位于 `docs/ui/`，为纯静态 HTML + CSS + JavaScript，不依赖后端与构建工具，直接用浏览器打开即可演示。
- 视觉基线沿用 `docs/ui/v1_dashboard.html` 的样式体系：深色侧边栏 `#0F172A`、主背景 `#F1F5F9`、主色 `#2563EB`、卡片白底、8px 圆角；页面结构为「侧边栏 240px + 顶栏 56px + 内容区」。
- 新增原型：
  - `docs/ui/v10_login.html`：登录页（用户名、密码、验证码、错误提示、加载态）。
  - `docs/ui/v11_forbidden.html`：403 无权限页面（提示「无权限」、返回工作台）。
- 既有 `v1`~`v9` 原型统一改造：
  - 为导航项与按钮增加权限码声明（如 `data-permission="user:create"`），由原型内联 JS 根据当前角色权限集合决定显示/隐藏或禁用。
  - 顶部增加「原型角色切换」控件（仅原型演示用）：`admin`（超管，全部可见）与 `operator`（只读，仅见 `*:list` 菜单，操作按钮隐藏）。
  - 系统管理原型 `v9_system.html` 补充用户管理、角色管理、权限管理三张表格与对应操作按钮的权限态展示。
- 页面清单与各模块按钮权限映射详见 `frontend-plan.md` 及各模块计划书的「UI 设计」章节。

---

## 8. 数据库设计总则

- 详细概念模型（类图）、物理模型（ER 图）、表字典与权限种子设计见 `database-plan.md`。
- 本期**无表结构变更**，复用以下 15 张表（其中业务表 10 张）：
  - RBAC：`users`、`roles`、`permissions`、`user_roles`、`role_permissions`
  - 业务：`model_providers`、`models`、`prompts`、`prompt_versions`、`knowledge_bases`、`documents`、`segments`、`tools`、`agents`、`agent_versions`
- 仅数据变更：`permissions` 补齐 58 个权限码（可附加 9 个通配码）、`roles` 固定 `admin`/`operator`、关联表补授权、新增 `operator` 演示账号。

---

## 9. 分阶段实施任务

> 说明：当前交付仅为计划文档；以下任务供后续编码阶段按序执行，每完成一个阶段再做下一阶段。

### Task 1: 固化跨模块契约（实施前置）

**Files:**
- Modify: `docs/design/plans/*.md`（同步评审意见）
- Reference: `docs/prd/PROJECT_SPEC_V2.md`

**Interfaces:**
- Produces: 全模块统一的 401/403 契约、`require_permission(required: str)` 签名、`collect_permission_codes(user) -> list[str]`、`has_permission(user, required: str) -> bool`、`/users/me` 响应结构。

- [ ] Step 1: 评审 14 份计划书，确认权限码清单、接口映射与角色只读集合无歧义。
- [ ] Step 2: 记录评审结论并更新受影响计划书；确认无未决 TBD。
- [ ] Step 3: 提交文档：`git add docs/design/plans && git commit -m "docs: 新增 RBAC 各模块设计与实施计划"`。

### Task 2: 后端授权核心与认证落地

**Files:**
- Modify: `src/core/deps.py`、`src/core/exceptions.py`、`init_data.py`
- Create: `src/core/permissions.py`、`test/test_auth_rbac_core.py`

**Interfaces:**
- Consumes: 现有 `oauth2_scheme`、`verify_jwt`、`User`/`Role`/`Permission` 模型。
- Produces: 真实 401/403 异常与统一响应体；`require_permission(required: str)`；`collect_permission_codes`、`has_permission`；幂等种子数据。

- [ ] Step 1: 按 `rbac-plan.md`、`auth-plan.md`、`database-plan.md` 编写失败测试（401/403 契约、通配、超管、种子幂等）。
- [ ] Step 2: 运行 `pytest test/test_auth_rbac_core.py -q`，预期全部失败。
- [ ] Step 3: 实现异常、依赖、权限纯函数与种子脚本。
- [ ] Step 4: 运行 `pytest test/test_auth_rbac_core.py -q`，预期全部通过；重跑 `python init_data.py` 两次确认无重复数据。
- [ ] Step 5: 提交：`git add src/core init_data.py test/test_auth_rbac_core.py && git commit -m "feat: 落地认证与 RBAC 授权核心"`。

### Task 3: 业务与系统管理接口挂载权限

**Files:**
- Modify: `src/modules/user/api.py`、`role/api.py`、`permission/api.py`、`provider/api.py`、`model/api.py`、`prompt/api.py`、`knowledge/api.py`、`tool/api.py`、`agent/api.py`
- Modify: `src/modules/user/schema.py`、`service.py`（`/users/me` 响应）
- Test: `test/test_module_permissions.py`

**Interfaces:**
- Consumes: Task 2 的 `require_permission(required: str)` 与 `collect_permission_codes(user)`。
- Produces: 附录 B 全部接口的权限挂载；`/users/me` 返回 `is_superuser`、`roles`、`permissions`。

- [ ] Step 1: 为附录 B 每个接口编写「admin 200 / operator 按权限 200 或 403 / 未登录 401」参数化测试。
- [ ] Step 2: 运行 `pytest test/test_module_permissions.py -q`，预期失败（多数接口未挂载依赖）。
- [ ] Step 3: 逐模块挂载依赖并扩展 `/users/me`。
- [ ] Step 4: 运行 `pytest test/test_module_permissions.py -q`，预期全部通过。
- [ ] Step 5: 提交：`git add src/modules test/test_module_permissions.py && git commit -m "feat: 各模块接口挂载认证与权限校验"`。

### Task 4: 前端权限状态与页面显隐

**Files:**
- Create: `app/src/contexts/AuthContext.tsx`、`app/src/hooks/usePermission.ts`、`app/src/components/Can.tsx`、`app/src/components/PermissionGuard.tsx`、`app/src/components/ToastProvider.tsx`、`app/src/lib/toast.ts`
- Modify: `app/src/App.tsx`、`app/src/components/AuthGuard.tsx`、`app/src/layouts/DashboardLayout.tsx`、`app/src/services/api/client.ts`、`app/src/services/api/auth.ts`、`app/src/services/api/system.ts`、`app/src/services/auth.ts`、`app/src/services/mock/**`、`app/src/pages/**`

**Interfaces:**
- Consumes: `GET /api/v1/users/me` 响应；401/403 契约。
- Produces: 全局 `AuthContext`、`usePermission()`、`<Can code="...">`、`<PermissionGuard>`、403 Toast。

- [ ] Step 1: 按 `frontend-plan.md` 完成 AuthContext/Mock 权限数据与 403 处理改造。
- [ ] Step 2: 侧边栏与各页面按钮按权限显隐；无权限路由展示 403 页面。
- [ ] Step 3: 运行 `cd app && npm run build` 与 `npm run lint`，预期无错误。
- [ ] Step 4: 分别在 Mock（`VITE_USE_MOCK=true`）与真实后端模式用 admin/operator 手工验证 AC-5/AC-7/AC-9。
- [ ] Step 5: 提交：`git add app && git commit -m "feat: 前端按权限控制菜单按钮与 403 处理"`。

### Task 5: 静态 UI 原型与验收演练

**Files:**
- Update: `docs/ui/v1_dashboard.html` ~ `docs/ui/v9_system.html`
- Create: `docs/ui/v10_login.html`、`docs/ui/v11_forbidden.html`

**Interfaces:**
- Consumes: 各模块计划书「UI 设计」页面与按钮权限映射表。
- Produces: 可在浏览器离线演示 `admin`/`operator` 两种权限态的原型。

- [ ] Step 1: 按 `frontend-plan.md` 原型规范补充 `data-permission` 标记与角色切换 JS。
- [ ] Step 2: 用浏览器逐一打开 v1~v11，切换 admin/operator 验证菜单/按钮显隐与 403 页面。
- [ ] Step 3: 提交：`git add docs/ui && git commit -m "docs: 更新 RBAC 静态原型"`。

---

## 10. 验收标准追踪矩阵

| AC | 验收内容 | 责任计划 | 关键验证 |
|----|----------|----------|----------|
| AC-1 | 未登录访问受保护接口返回 HTTP 401 | `auth-plan.md`、各模块计划 | 无 token 调 `GET /api/v1/agents` → 401 |
| AC-2 | admin 超管可访问所有接口 | `rbac-plan.md`、`auth-plan.md` | admin 全接口冒烟 200 |
| AC-3 | operator 只读可访问 list，写操作 403 | `rbac-plan.md`、`database-plan.md`、各模块计划 | operator 创建用户/Agent → 403「无权限」 |
| AC-4 | `/users/me` 权限与实际一致、通配语义正确 | `user-plan.md`、`rbac-plan.md` | 角色带 `user:*` 时返回含 `user:*` 不展开 |
| AC-5 | 前端 operator 仅见只读菜单/无操作按钮，admin 全可见 | `frontend-plan.md` 及各模块计划 | Mock/真实双模式手工验收 |
| AC-6 | `init_data.py` 幂等、增量补齐 | `database-plan.md` | 连续执行两次，断言无重复且补齐新码 |
| AC-7 | 403 不跳登录、不清 token、有提示 | `frontend-plan.md` | operator 点击受限操作/直接调用 → Toast「无权限」 |
| AC-8 | 登录、验证码、健康检查公开可用 | `auth-plan.md` | 无 token 调三接口均正常 |
| AC-9 | Mock 与真实后端权限行为一致 | `frontend-plan.md` | 同一账号两模式对比菜单/按钮/403 |

---

## 11. 关键风险与应对

| 风险 | 影响 | 应对 |
|------|------|------|
| 遗漏接口挂载（含 `POST /captcha`、知识库上传） | 未授权访问 | 以附录 B 为清单逐条测试；新增路由默认挂 `get_current_user` 作为评审规则 |
| FastAPI 默认 403 / `{detail}` 响应破坏契约 | 前端 401 处理失效 | 自定义认证/授权异常 + 全局处理器统一 `{code,message,data}` |
| 既有权限码不兼容（如 `role:assign`） | 旧库角色权限漂移 | `init_data.py` 只增量补齐，不删除历史码；新增契约码 `role:assign_permissions` |
| 前端权限状态与刷新/多标签不一致 | 按钮闪现或越权假象 | 每次加载以 `/users/me` 为准，权限仅存内存，不落 localStorage |
| 原型与真实页面样式漂移 | 评审误解 | 原型统一沿用 v1 设计令牌，页面改动优先复用现有组件 |
| 登录用户多请求同时 401 | 重复跳转 | `client.ts` 401 处理保持幂等，仅在非 `/login` 时跳转 |
