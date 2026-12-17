# RBAC 授权核心模块计划（authorization）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `src/core` 与 `init_data.py` 中落地统一授权能力：`require_permission(required)` 依赖工厂、`is_superuser` 放行、角色权限并集与 `module:*` 通配匹配、真实 HTTP 403 统一响应体，以及完整权限码与角色种子数据。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。授权作为横切能力位于 `src/core/deps.py` + `src/core/permissions.py` + `src/core/exceptions.py`，各业务模块 `api.py` 通过 `Depends(require_permission("..."))` 声明式挂载，Service/Repository 不手工判断权限。

**Tech Stack:** FastAPI 依赖注入（`Depends`、`OAuth2PasswordBearer`）、SQLAlchemy `lazy="selectin"`、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（§4.2、§5、§8、附录 A/B）

---

## 全局约束

- 架构固定：前后端分离，非单体；前端仅 React PC；后端 Python + FastAPI + SQLAlchemy + Pydantic。
- 权限码格式 `{模块}:{操作}`，全小写；清单见 PRD 附录 A（58 个）+ 9 个可选通配码。
- 判定顺序固定：`is_superuser` 放行 → `required ∈ S` → `{module}:* ∈ S` → 403。
- 授权失败 HTTP 403，body `{code:403, message:"无权限", data:null}`；认证失败 HTTP 401；其他业务异常保持 HTTP 200 + `body.code`。
- 授权发生在服务端，不信任客户端权限信息；前端显隐仅为体验。
- 本期无表结构变更；权限码与角色/账号仅通过 `init_data.py` 幂等种子维护。
- 本阶段只编写文档，不编写源码；任务步骤供后续实施使用。

## Review Focus

- `is_superuser=true` 且无任何角色时访问受保护接口必须放行。
- 权限集合 `S` 含 `user:*` 时：`user:create` 放行，`role:create` 仍返回 403。
- 多角色权限重叠时权限码集合去重且取并集，不影响判定。
- 用户不存在或 `is_active=false` 时返回 HTTP 401（不是 403，也不是 200 + body.code）。
- 权限码大小写/前后缀严格匹配：`user` 与 `user:list:extra`、`USER:LIST` 不应误命中。

---

## 1. 架构设计

### 1.1 模块位置与文件结构

| 路径 | 动作 | 职责 |
|------|------|------|
| `src/core/exceptions.py` | 修改 | 新增带 HTTP 状态码的 `AuthException(status_code, code, message)`（或等价类）；注册处理器输出统一 body |
| `src/core/permissions.py` | 新增 | 纯函数：`collect_permission_codes(user)`、`has_permission(user, required)`、通配模块解析 |
| `src/core/deps.py` | 修改 | `get_current_user` 统一 401；新增 `require_permission(required: str)` 依赖工厂 |
| `init_data.py` | 修改 | 67 条权限、admin/operator 角色、admin/operator 演示账号、幂等增量补齐 |
| `src/modules/*/api.py` | 修改 | 各路由声明所需权限码（见附录 B / 各模块计划） |
| `test/test_auth_rbac_core.py`、`test/test_init_data.py` | 新增 | 授权判定、错误契约与种子幂等测试 |

### 1.2 授权判定流程

```mermaid
flowchart TD
    A["请求携带 Bearer JWT"] --> B{"token 有效且用户存在且 is_active?"}
    B -- 否 --> E401["HTTP 401\n{code:401, message:'未登录或 token 已过期'}"]
    B -- 是 --> C{"user.is_superuser?"}
    C -- 是 --> PASS["放行，返回当前 User"]
    C -- 否 --> D["收集角色权限码集合 S\nS = union(role.permissions.code)"]
    D --> F{"required ∈ S?"}
    F -- 是 --> PASS
    F -- 否 --> G{"module:* ∈ S?\nmodule = required.split(':')[0]"}
    G -- 是 --> PASS
    G -- 否 --> E403["HTTP 403\n{code:403, message:'无权限'}"]
```

### 1.3 对外接口约定（Interfaces）

| 名称 | 位置 | 签名/契约 | 调用方 |
|------|------|-----------|--------|
| `AuthException` | `src/core/exceptions.py` | 构造参数 `(status_code: int, code: int, message: str)`；处理器返回 `JSONResponse(status_code=status_code, content={"code": code, "message": message, "data": None})` | `get_current_user`（401）、`require_permission`（403） |
| `get_current_user` | `src/core/deps.py` | `async def get_current_user(token: str \| None = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)) -> User`；`oauth2_scheme` 使用 `auto_error=False`；任何认证失败抛 401 | 各模块 api、`require_permission`、`/users/me` |
| `collect_permission_codes` | `src/core/permissions.py` | `def collect_permission_codes(user: User) -> list[str]`；汇总用户全部角色权限码，去重并按字典序排序，不展开通配码 | `/users/me`、前端权限、测试 |
| `has_permission` | `src/core/permissions.py` | `def has_permission(user: User, required: str) -> bool`；超管直接 True；精确匹配或 `module:*` 匹配；`required` 须含 `:` | `require_permission`、测试 |
| `require_permission` | `src/core/deps.py` | `def require_permission(required: str) -> Callable[..., Awaitable[User]]`；返回依赖，内部 `Depends(get_current_user)`；无权抛 `AuthException(403, 403, "无权限")`；有权返回当前 `User` | 各模块 api.py |

> 权限匹配规则：设 `required = "user:create"`，模块为 `user`；仅检查 `required in S` 与 `"user:*" in S`。不跨模块、不做前缀模糊匹配、大小写敏感。`required` 不含 `:` 时视为配置错误，在模块导入/测试期即失败。

### 1.4 认证/授权错误契约

```json
// 401（HTTP 状态码 401）
{"code": 401, "message": "未登录或 token 已过期", "data": null}

// 403（HTTP 状态码 403）
{"code": 403, "message": "无权限", "data": null}
```

- `BizException` 处理器保持 HTTP 200 + `{code, message, data:null}` 不变，避免破坏现有业务异常。
- `get_current_user` 内不再直接抛 `BizException(401)`；统一改为真实 HTTP 401。
- 不向未认证调用方泄露「用户不存在」「账号已禁用」等细节，统一消息「未登录或 token 已过期」。
- 认证依赖解析 token 失败时不再打印完整 token（现有 `print(token)` 属敏感信息风险，改由日志记录 trace id 或脱敏）。

### 1.5 性能与加载策略

- 依赖链 `User.roles`（`lazy="selectin"`）→ `Role.permissions`（`lazy="selectin"`）一次加载角色与权限，避免逐条 N+1。
- 单请求可只解析一次当前用户；`require_permission` 内部复用 `get_current_user`。
- 不在本期内引入权限缓存；权限变更后下一次请求即生效（满足审计与管理实时性）。

---

## 2. UI 设计（静态原型）

授权核心不直接拥有业务页面，但影响所有原型的演示能力：

| 原型文件 | 设计内容 |
|----------|----------|
| `docs/ui/v1_dashboard.html` ~ `docs/ui/v9_system.html` | 顶部增加原型角色切换（admin/operator）；菜单与按钮按权限显隐；无权限直接访问时展示禁用/隐藏状态 |
| `docs/ui/v11_forbidden.html`（新增） | 403 页面：深色侧边栏保留、内容区展示「无权限」、说明「您没有访问该页面的权限」、按钮「返回工作台」；不提供重新登录引导（与 401 区分） |
| `docs/ui/v10_login.html`（新增） | 登录页；登录成功后前端才拉取 `/users/me` 并进入工作台 |

原型交互规则（纯静态 HTML+CSS+JS 实现）：

1. 通过 `data-permission="user:create"` 标注元素所需权限码；`data-permission-mode="hide"`（默认）或 `"disable"` 控制隐藏或禁用。
2. 原型内置演示权限集合：`admin` = `is_superuser: true`（全部可见）；`operator` = 12 个只读码（仅只读菜单可见、写操作按钮隐藏）。
3. 角色切换只影响原型展示，不代表服务端授权；页面角落标注「原型演示角色」。
4. 视觉沿用 `docs/ui/v1_dashboard.html` 样式令牌：侧边栏 `#0F172A`、主色 `#2563EB`、主背景 `#F1F5F9`、卡片 `#FFFFFF`、圆角 8px。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class User {
        +int id
        +str username
        +str email
        +bool is_active
        +bool is_superuser
        +list~Role~ roles
    }
    class Role {
        +int id
        +str code
        +str name
        +str description
        +list~Permission~ permissions
    }
    class Permission {
        +int id
        +str code
        +str name
        +str description
    }
    User "n" -- "n" Role : user_roles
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
        varchar description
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

### 3.3 数据变更说明

- 本期不新增/修改表结构、无 Alembic 迁移；复用 `users`、`roles`、`permissions`、`user_roles`、`role_permissions`。
- `permissions` 种子：PRD 附录 A 的 58 个权限码 + 9 个可选通配码（合计 67 条），按 `code` 幂等补齐，详见 `database-plan.md` §4。
- `roles` 种子：`admin`（全部 67 条权限）、`operator`（12 个只读权限码）。
- 演示账号：`admin`（`is_superuser=true`）与 `operator`（`is_superuser=false`），密码均为 `123456`；按 `username` 幂等创建。
- 历史权限码 `role:assign` 保留不删除；新契约使用 `role:assign_permissions`。

---

## 4. 实施任务

### Task 1: 统一认证/授权异常与 401/403 响应

**Files:**
- Modify: `src/core/exceptions.py`
- Modify: `src/core/deps.py`
- Test: `test/test_auth_rbac_core.py`

**Interfaces:**
- Consumes: 现有 `register_exception_handlers(app)`、`oauth2_scheme`、`verify_jwt`。
- Produces: `AuthException(status_code, code, message)`；401/403 统一 JSON body。

- [ ] Step 1: 编写失败测试：`test_auth_missing_header_returns_http_401`（无 `Authorization` 调受保护接口，断言 `status_code == 401` 且 `body == {"code": 401, "message": "未登录或 token 已过期", "data": None}`）。
- [ ] Step 2: 编写失败测试：`test_auth_invalid_expired_token_returns_http_401`、`test_auth_inactive_or_missing_user_returns_http_401`、`test_biz_exception_keeps_http_200`。
- [ ] Step 3: 运行 `pytest test/test_auth_rbac_core.py -q`，预期失败。
- [ ] Step 4: 在 `exceptions.py` 增加 `AuthException` 与处理器；`deps.py` 将 `get_current_user` 改为 `auto_error=False` 并统一抛 401；移除明文 token 打印。
- [ ] Step 5: 运行 `pytest test/test_auth_rbac_core.py -q`，预期通过。
- [ ] Step 6: 提交：`git add src/core/exceptions.py src/core/deps.py test/test_auth_rbac_core.py && git commit -m "feat: 统一认证与授权错误响应契约"`。

### Task 2: 权限汇总与通配匹配纯函数

**Files:**
- Create: `src/core/permissions.py`
- Test: `test/test_auth_rbac_core.py`

**Interfaces:**
- Consumes: `User`/`Role`/`Permission` ORM 模型。
- Produces: `collect_permission_codes(user: User) -> list[str]`、`has_permission(user: User, required: str) -> bool`。

- [ ] Step 1: 编写失败测试：`test_collect_permission_codes_dedups_and_sorts`（两个角色分别含 `user:list`、`user:list`/`role:list` → 返回 `["role:list", "user:list"]`）。
- [ ] Step 2: 编写失败测试：`test_has_permission_exact_and_wildcard`（`user:*` 放行 `user:create`、拒绝 `role:create`）、`test_has_permission_superuser_bypass`、`test_has_permission_invalid_required_code_raises`（无 `:` 的 `required` 抛 `ValueError`）。
- [ ] Step 3: 运行 `pytest test/test_auth_rbac_core.py -q`，预期失败（模块不存在）。
- [ ] Step 4: 实现 `src/core/permissions.py`，通配匹配仅检查 `f"{module}:*"`。
- [ ] Step 5: 运行测试，预期通过。
- [ ] Step 6: 提交：`git add src/core/permissions.py test/test_auth_rbac_core.py && git commit -m "feat: 新增权限汇总与通配匹配纯函数"`。

### Task 3: `require_permission` 依赖工厂

**Files:**
- Modify: `src/core/deps.py`
- Test: `test/test_auth_rbac_core.py`

**Interfaces:**
- Consumes: `get_current_user`、`has_permission`、`AuthException`。
- Produces: `require_permission(required: str)`；有权时返回当前 `User`，无权时 HTTP 403 `{code:403, message:"无权限", data:null}`。

- [ ] Step 1: 编写失败测试：用测试路由挂载 `require_permission("user:create")`，分别断言：超管 200；含 `user:create` 用户 200；含 `user:*` 用户 200；仅 `user:list` 用户 403 且 body 符合契约；未登录 401。
- [ ] Step 2: 运行测试，预期失败。
- [ ] Step 3: 实现依赖工厂，内部使用 `Depends(get_current_user)`，不重复解析 token。
- [ ] Step 4: 运行测试，预期通过；检查日志确认每次请求只解析一次 token（无 N+1 权限查询）。
- [ ] Step 5: 提交：`git add src/core/deps.py test/test_auth_rbac_core.py && git commit -m "feat: 新增 require_permission 权限校验依赖"`。

### Task 4: 权限码、角色与演示账号种子数据

**Files:**
- Modify: `init_data.py`
- Test: `test/test_init_data.py`

**Interfaces:**
- Consumes: `database-plan.md` §4 权限/角色/账号定义。
- Produces: 幂等的 `seed_auth(db)`；`permissions` 67 条、`roles` 2 条、admin 全量权限、operator 12 个只读权限、admin/operator 账号。

- [ ] Step 1: 编写失败测试：空库初始化后断言权限集合（含全部 58 个 + 9 个通配）、角色权限映射、账号属性（operator 的 `is_superuser == False`）。
- [ ] Step 2: 编写失败测试：连续运行两次无重复行；旧库预置 `role:assign` 与自定义角色权限后运行仍保留且补齐新码。
- [ ] Step 3: 运行 `pytest test/test_init_data.py -q`，预期失败。
- [ ] Step 4: 更新 `init_data.py` 的 `ROLE_DEFS`、`PERM_DEFS` 与 `seed_auth` 为幂等增量补齐逻辑。
- [ ] Step 5: 运行 `pytest test/test_init_data.py -q`，预期通过；执行 `python init_data.py` 两次核对计数。
- [ ] Step 6: 提交：`git add init_data.py test/test_init_data.py && git commit -m "feat: 补齐权限码与角色种子数据"`。

---

## 5. 验收标准

- AC-2：`admin`（`is_superuser=true`）访问任意受保护接口均放行，不依赖角色绑定。
- AC-3：`operator` 仅可访问只读接口；写接口返回 HTTP 403，body 为 `{code:403, message:"无权限", data:null}`。
- AC-4：`/users/me` 权限集合与 `collect_permission_codes` 一致；通配码原样返回不展开。
- AC-6：重跑 `init_data.py` 幂等，旧库可增量补齐。
- 通配匹配只命中同模块；无跨模块/模糊前缀误放行。
