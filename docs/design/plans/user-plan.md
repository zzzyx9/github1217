# 用户模块计划（user）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为用户管理接口挂载认证与权限码，并扩展 `GET /api/v1/users/me` 返回当前用户、角色码列表与扁平化权限码列表，作为前端权限显隐与服务端判定的一致数据源。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。用户模块位于 `src/modules/user/`（api/service/repository/model/schema），认证与权限依赖来自 `src/core/deps.py` 与 `src/core/permissions.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（§4.1 AUTH-4、§4.2.6、附录 B.2、AC-1/2/3/4）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 所有受保护接口返回真实 HTTP 401/403 + `{code, message, data}`；业务异常保持 HTTP 200 + `body.code`。
- 权限码：`user:list`、`user:create`、`user:update`、`user:delete`、`user:assign_roles`（`user:update` 暂无对应接口，属前瞻预留）。
- `GET /api/v1/users/me` 登录即可访问，不要求任何权限码；`permissions` 为去重后权限码数组，不含通配码展开；`roles` 为角色 `code` 数组。
- 本期无表结构变更；前端显隐不是安全边界。
- 本阶段只编写文档，不编写源码。

## Review Focus

- `/users/me` 与 `/{user_id}` 路由顺序：`/me`、`/search` 必须在 `/{user_id}` 之前匹配，避免 `me` 被当作路径参数解析。
- 用户绑定多个角色且权限重叠时，`permissions` 去重且顺序稳定（字典序），`roles` 返回角色编码而非角色对象。
- `is_superuser=true` 用户无角色时，`/users/me` 仍应正常返回 `is_superuser: true`、`roles: []`、`permissions: []`。
- 普通用户访问 `GET /api/v1/users/{id}` 需要 `user:list`；未登录访问 `/users/me` 返回 401 而非 403。
- 删除用户后残留 `user_roles` 关联应随外键级联清理，不产生孤儿记录。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.2）

| 方法 | 路径 | 平台权限码 | 现状 | 本期变更 |
|------|------|-----------|------|----------|
| POST | `/api/v1/users` | `user:create` | 无认证 | 加 `get_current_user` + `require_permission("user:create")` |
| GET | `/api/v1/users/search` | `user:list` | 无认证 | 加 `require_permission("user:list")` |
| GET | `/api/v1/users` | `user:list` | 无认证 | 加 `require_permission("user:list")` |
| GET | `/api/v1/users/me` | 登录即可 | 已加 `get_current_user` | 仅认证；扩展响应体（`is_superuser`、`roles`、`permissions`） |
| GET | `/api/v1/users/{user_id}` | `user:list` | 无认证 | 加 `require_permission("user:list")` |
| GET | `/api/v1/users/{user_id}/roles` | `user:list` | 无认证 | 加 `require_permission("user:list")` |
| PUT | `/api/v1/users/{user_id}/roles` | `user:assign_roles` | 无认证 | 加 `require_permission("user:assign_roles")` |
| DELETE | `/api/v1/users/{user_id}` | `user:delete` | 无认证 | 加 `require_permission("user:delete")` |

> 路由函数命名注意：`src/modules/user/api.py` 中 `/me` 的处理函数当前命名为 `get_current_user`，与导入的依赖同名；实施时重命名为 `get_me`，避免遮蔽与误用。

### 1.2 `GET /api/v1/users/me` 响应契约（AUTHZ-5/AUTHZ-6）

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": 1,
    "username": "admin",
    "email": "admin@example.com",
    "is_active": true,
    "is_superuser": true,
    "roles": ["admin"],
    "permissions": ["agent:*", "agent:create", "role:list", "user:list", "..."]
  }
}
```

| 字段 | 类型 | 来源 | 说明 |
|------|------|------|------|
| `id` | int | `User.id` | 用户 ID |
| `username` | str | `User.username` | 用户名 |
| `email` | str | `User.email` | 邮箱 |
| `is_active` | bool | `User.is_active` | 是否启用 |
| `is_superuser` | bool | `User.is_superuser` | 超管标识；前端据此渲染全部菜单/按钮 |
| `roles` | list[str] | `[r.code for r in user.roles]` | 角色编码列表，去重、排序 |
| `permissions` | list[str] | `collect_permission_codes(user)` | 角色权限并集，去重、字典序；含通配码本身，不展开 |

- 新增 `UserMeRead`（或等价 Pydantic Schema）承载以上字段；其他接口 `UserRead` 保持兼容。
- `User.roles` 与 `Role.permissions` 均 `lazy="selectin"`，查询 `/me` 时一次加载，避免 N+1。

### 1.3 前端页面与数据服务

| 文件 | 职责 |
|------|------|
| `app/src/services/api/system.ts` | 现有 `getCurrentUser()` 类型从 `BackendUser` 扩展为 `BackendUserMe`（含 `is_superuser`、`roles: string[]`、`permissions: string[]`） |
| `app/src/services/api/auth.ts` 或 `system.ts` | 提供 `getMe()` 供 `AuthContext` 调用 |
| `app/src/services/mock/auth.ts` | Mock `getMe()`：admin 返回 `is_superuser: true` 与全量权限；operator 返回只读权限集合 |
| `app/src/pages/system/Users.tsx` | 按 `user:create`、`user:assign_roles`、`user:delete` 控制按钮显隐 |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 菜单权限 | 原型文件 |
|------|------|----------|----------|
| 用户管理 | `/system/users` | `user:list` | `docs/ui/v9_system.html`（用户管理区块） |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「系统管理 → 用户管理」 | `user:list` | 不渲染该子菜单项；若「系统管理」下全部子项不可见则不渲染父菜单 |
| 用户列表查询/分页/搜索 | 进入页面即依赖 `user:list` | 无权限路由展示无权限页面 |
| 「新建用户」按钮 | `user:create` | 隐藏（原型默认 `hide`） |
| 行操作「分配角色」按钮/弹窗 | `user:assign_roles`（弹窗加载角色列表另需 `role:list`） | 隐藏或禁用 |
| 行操作「删除」按钮 | `user:delete` | 隐藏 |
| 「编辑用户」 | `user:update`（预留，暂无接口） | 预留不渲染 |

### 2.3 静态原型设计要点（`docs/ui/v9_system.html` 用户管理区块）

- 顶部标题「用户管理」+ 说明「管理系统用户账号、角色分配和权限设置」；右上角「新建用户」主按钮。
- 筛选区：搜索框（用户名/邮箱）+ 重置；表格列：用户名、邮箱、状态（启用/禁用徽标）、最后登录、创建时间、操作（分配角色/删除）。
- 分页条沿用现有样式；表格与卡片沿用 `v9_system.html` 既有 CSS 变量。
- 原型角色切换：`admin` 可见「新建用户」「分配角色」「删除」；`operator`（含 `user:list`）仅可见列表与搜索，所有操作按钮隐藏。
- 无权限直达演示：点击原型中的无权限链接或切换为无 `user:list` 的演示角色时，跳转/展示 `v11_forbidden.html` 的无权限状态。
- 交互：新建用户弹窗含用户名/邮箱/密码三字段；删除带确认对话框；原型内联 JS 模拟提交成功并刷新本地表格数据。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class User {
        +int id
        +str username
        +str email
        +str hashed_password
        +bool is_active
        +bool is_superuser
        +datetime last_login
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
        varchar email UK
        varchar hashed_password
        boolean is_active
        boolean is_superuser
        datetime last_login
        datetime created_at
        datetime updated_at
    }
    ROLES {
        bigint id PK
        varchar code UK
        varchar name
        varchar description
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

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移；复用现有 `users`/`roles`/`permissions`/`user_roles`/`role_permissions`。
- 演示数据：`admin`（超管，admin 角色）与 `operator`（普通用户，operator 角色）由 `init_data.py` 幂等创建（见 `database-plan.md` §4）。
- 约束与索引：`username`、`email` 唯一索引；`user_roles` 复合主键 `(user_id, role_id)` 防重复；外键 `ON DELETE CASCADE`。

---

## 4. 实施任务

### Task 1: 用户接口挂载权限码

**Files:**
- Modify: `src/modules/user/api.py`
- Test: `test/test_user_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.2 各接口权限挂载；`/users/me` 仍仅认证。

- [ ] Step 1: 编写参数化测试：admin 访问全部接口 200；operator 访问 `GET /users`、`/users/search`、`/users/{id}`、`/users/{id}/roles` 200，访问 `POST /users`、`DELETE /users/{id}`、`PUT /users/{id}/roles` 返回 403；未登录访问任一接口返回 401。
- [ ] Step 2: 编写路由优先级测试：`GET /api/v1/users/me` 不被 `/{user_id}` 捕获。
- [ ] Step 3: 运行 `pytest test/test_user_permissions.py -q`，预期失败。
- [ ] Step 4: 在 `user/api.py` 对应路由注入 `require_permission(...)`，并将 `/me` 处理函数重命名为 `get_me`。
- [ ] Step 5: 运行测试，预期通过。
- [ ] Step 6: 提交：`git add src/modules/user/api.py test/test_user_permissions.py && git commit -m "feat: 用户接口挂载权限校验"`。

### Task 2: `/users/me` 扩展用户信息

**Files:**
- Modify: `src/modules/user/schema.py`、`src/modules/user/api.py`
- Test: `test/test_user_permissions.py`

**Interfaces:**
- Consumes: `collect_permission_codes(user: User) -> list[str]`（`rbac-plan.md`）。
- Produces: `UserMeRead {id, username, email, is_active, is_superuser, roles: list[str], permissions: list[str]}`。

- [ ] Step 1: 编写失败测试：admin 调用 `/users/me` 断言 `is_superuser == true`、`roles == ["admin"]`、权限集合含 `user:list` 与通配码；operator 断言 `is_superuser == false`、`roles == ["operator"]`、权限恰好为只读集合；无角色的超管断言 `roles == []`、`permissions == []`。
- [ ] Step 2: 编写去重测试：给 operator 额外绑定一个共享权限的角色，断言 `permissions` 无重复且按字典序。
- [ ] Step 3: 运行测试，预期失败。
- [ ] Step 4: 新增 `UserMeRead`，在 `/users/me` 中组装 `roles` 与 `permissions`。
- [ ] Step 5: 运行测试，预期通过。
- [ ] Step 6: 提交：`git add src/modules/user/schema.py src/modules/user/api.py test/test_user_permissions.py && git commit -m "feat: /users/me 返回角色与权限列表"`。

### Task 3: 前端用户管理页面权限显隐

**Files:**
- Modify: `app/src/pages/system/Users.tsx`
- Modify: `app/src/services/api/system.ts`、`app/src/services/mock/auth.ts`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）、`/users/me` 新响应。
- Produces: 用户管理页按钮按 `user:create`、`user:assign_roles`、`user:delete` 显隐。

- [ ] Step 1: 将 `apiSystemService.getCurrentUser` 返回类型扩展为 `BackendUserMe`（新增 `is_superuser`、`roles: string[]`、`permissions: string[]`）。
- [ ] Step 2: 用 `Can`/`usePermission` 包裹「新建用户」「分配角色」「删除」按钮。
- [ ] Step 3: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 4: Mock 模式以 admin/operator 登录验证按钮显隐；真实后端模式验证 403 不跳登录。
- [ ] Step 5: 提交：`git add app/src/pages/system/Users.tsx app/src/services && git commit -m "feat: 用户管理页面按权限显示操作按钮"`。

---

## 5. 验收标准

- AC-1/AC-2/AC-3：用户模块各接口 401/200/403 行为符合附录 B.2 与权限矩阵。
- AC-4：`/users/me` 的 `permissions` 与角色权限一致、去重、通配码不展开；`roles` 为角色编码数组。
- AC-5：operator 登录后「用户管理」列表可见（`user:list`），新建/分配角色/删除按钮不可见；admin 全部可见。
- 现有用户管理 CRUD 与分页搜索功能不回归。
