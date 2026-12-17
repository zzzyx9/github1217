# 角色模块计划（role）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为角色管理与权限分配接口挂载认证与权限码，保证「角色 → 权限」授权链路只允许具备对应权限码的用户操作，并与前端角色管理页面权限显隐一致。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。角色模块位于 `src/modules/role/`，与 `permission` 模块通过 `role_permissions` 多对多关联；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（§4.2、附录 B.3、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`role:list`、`role:create`、`role:update`、`role:delete`、`role:assign_permissions`。
- 旧权限码 `role:assign` 不属于本期契约；新授权使用 `role:assign_permissions`，历史数据不删除（见 `database-plan.md` §4.3）。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 无表结构变更；超管 `is_superuser=true` 绕过一切权限校验。
- 本阶段只编写文档，不编写源码。

## Review Focus

- 路由 `GET /api/v1/roles/search` 必须优先于 `GET /api/v1/roles/{role_id}` 匹配；`search` 不得被当作 `role_id` 解析。
- 现有 `GET /api/v1/roles/` 与 `GET /api/v1/permissions/` 带尾斜杠，前端按此调用；本期不改变路径，避免破坏现有前端。
- 分配权限接口 `PUT /roles/{id}/permissions` 需要 `role:assign_permissions`，但页面弹窗加载权限列表依赖 `permission:list`；仅授前者时 UI 应给出明确无权限提示而非空白列表。
- 删除角色后 `role_permissions`、`user_roles` 关联级联清理，不影响其他角色。
- operator 仅含 `role:list`：可读角色列表/详情，不能创建、编辑、分配权限、删除。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.3）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/roles` | `role:create` | 无认证 | 加 `require_permission("role:create")` |
| GET | `/api/v1/roles/search` | `role:list` | 无认证 | 加 `require_permission("role:list")` |
| GET | `/api/v1/roles/`（PRD 简写 `/roles`） | `role:list` | 无认证 | 加 `require_permission("role:list")`；保留现有路径与尾斜杠 |
| GET | `/api/v1/roles/{role_id}` | `role:list` | 无认证 | 加 `require_permission("role:list")` |
| PUT | `/api/v1/roles/{role_id}` | `role:update` | 无认证 | 加 `require_permission("role:update")` |
| PUT | `/api/v1/roles/{role_id}/permissions` | `role:assign_permissions` | 无认证 | 加 `require_permission("role:assign_permissions")` |
| DELETE | `/api/v1/roles/{role_id}` | `role:delete` | 无认证 | 加 `require_permission("role:delete")` |

### 1.2 角色权限下发与判定

- 角色实体持有 `permissions: list[Permission]`（`lazy="selectin"`）。
- `require_permission` 的判定集合 `S` 来自当前用户所有角色的权限码并集；角色本身不携带额外隐式权限。
- `/users/me` 中的 `roles` 为角色 `code` 列表（如 `["admin"]`），不是权限对象。
- 禁止修改 `code`：`RoleUpdate` 仅包含 `name`、`description`；创建时 `code` 唯一。

### 1.3 前端服务与页面

| 文件 | 职责 |
|------|------|
| `app/src/services/api/system.ts` | 已有 `getRoles/searchRoles/getRole/createRole/updateRole/deleteRole/assignRolePermissions` |
| `app/src/pages/system/Roles.tsx` | 角色列表/创建编辑/分配权限/删除页面 |
| `app/src/services/mock/system.ts`、`mock/data/system.ts` | Mock 角色数据与权限码需与 58 个权限码对齐（由 `frontend-plan.md` 统一） |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 菜单权限 | 原型文件 |
|------|------|----------|----------|
| 角色管理 | `/system/roles` | `role:list` | `docs/ui/v9_system.html`（角色管理区块） |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「系统管理 → 角色管理」 | `role:list` | 不渲染 |
| 「创建角色」按钮 | `role:create` | 隐藏 |
| 行操作「编辑」按钮/弹窗 | `role:update` | 隐藏 |
| 行操作「分配权限」按钮/弹窗 | `role:assign_permissions`（弹窗内权限列表另需 `permission:list`） | 隐藏；若仅有分配权限无 `permission:list`，弹窗提示无权限 |
| 行操作「删除」按钮 | `role:delete` | 隐藏 |

### 2.3 静态原型设计要点（`docs/ui/v9_system.html` 角色管理区块）

- 标题「角色管理」+ 副标题「管理系统角色和权限分配」；右上角「创建角色」主按钮。
- 表格列：角色编码、角色名称、描述、权限数量、操作（编辑/分配权限/删除）。
- 创建/编辑弹窗：角色编码（编辑时只读）、角色名称、描述；分配权限弹窗：按模块分组的权限 checkbox 列表（展示权限码 + 名称），底部取消/保存。
- 删除确认对话框：提示「确定要删除角色「X」吗？此操作无法撤销。」
- 原型角色切换：
  - `admin`：所有按钮可见。
  - `operator`：进入角色管理仅见表格与搜索，创建/编辑/分配权限/删除按钮隐藏；若原型提供「仅角色管理员」演示态（含 `role:*` 无 `permission:list`），分配权限弹窗展示无权限提示。
- 交互沿用 v9 现有卡片/表格/徽标/分页样式；分配权限保存后更新表格权限数量。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class Role {
        +int id
        +str code
        +str name
        +str description
        +list~Permission~ permissions
        +list~User~ users
    }
    class Permission {
        +int id
        +str code
        +str name
        +str description
    }
    class User {
        +int id
        +str username
        +bool is_superuser
    }
    Role "n" -- "n" Permission : role_permissions
    User "n" -- "n" Role : user_roles
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : granted_via
    ROLES ||--o{ USER_ROLES : assigned_to
    USERS ||--o{ USER_ROLES : has
    ROLES {
        bigint id PK
        varchar code UK
        varchar name
        varchar description
        datetime created_at
        datetime updated_at
    }
    PERMISSIONS {
        bigint id PK
        varchar code UK
        varchar name
        varchar description
    }
    ROLE_PERMISSIONS {
        bigint role_id PK,FK
        bigint permission_id PK,FK
    }
    USER_ROLES {
        bigint user_id PK,FK
        bigint role_id PK,FK
    }
    USERS {
        bigint id PK
        varchar username UK
        boolean is_superuser
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移。
- 种子角色：`admin`（全部 67 条权限）、`operator`（12 个只读权限码）；重跑 `init_data.py` 幂等补齐，不删除自定义角色（详见 `database-plan.md` §4）。
- `roles.code` 唯一；`role_permissions` 复合主键 `(role_id, permission_id)`；外键级联删除。

---

## 4. 实施任务

### Task 1: 角色接口挂载权限码

**Files:**
- Modify: `src/modules/role/api.py`
- Test: `test/test_role_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.3 全部路由权限挂载；原有路径与响应结构不变。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 仅 `GET /roles/search`、`GET /roles/`、`GET /roles/{id}` 200，其余 403；未登录全部 401。
- [ ] Step 2: 编写路由优先级测试：`GET /api/v1/roles/search` 命中搜索接口而非详情接口。
- [ ] Step 3: 运行 `pytest test/test_role_permissions.py -q`，预期失败。
- [ ] Step 4: 在 `role/api.py` 对应路由注入 `require_permission(...)`；确认 `/search` 定义在 `/{role_id}` 之前。
- [ ] Step 5: 运行测试，预期通过。
- [ ] Step 6: 提交：`git add src/modules/role/api.py test/test_role_permissions.py && git commit -m "feat: 角色接口挂载权限校验"`。

### Task 2: 分配权限接口行为加固（仅权限与错误契约）

**Files:**
- Modify: `src/modules/role/api.py`（权限依赖）
- Verify: `src/modules/role/service.py`
- Test: `test/test_role_permissions.py`

**Interfaces:**
- Consumes: `RoleAssignPermissions {permission_ids: list[int]}`（现有 Schema）。
- Produces: `PUT /roles/{id}/permissions` 仅 `role:assign_permissions` 可调用；缺少角色/权限返回现有业务异常。

- [ ] Step 1: 编写测试：operator 调 `PUT /roles/{id}/permissions` 返回 403；拥有 `role:assign_permissions` 的非超管用户调用成功并更新关联；传不存在的权限/角色 ID 返回既有业务错误码且不产生部分授权。
- [ ] Step 2: 运行测试，预期失败。
- [ ] Step 3: 完成权限依赖挂载；确认整体替换语义（`role.permissions = permission_list`）保持事务一致。
- [ ] Step 4: 运行测试，预期通过。
- [ ] Step 5: 提交：`git add src/modules/role src/modules/role/service.py test/test_role_permissions.py && git commit -m "test: 加固角色权限分配接口校验"`。

### Task 3: 角色管理页面权限显隐

**Files:**
- Modify: `app/src/pages/system/Roles.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 创建/编辑/分配权限/删除按钮按权限码显隐；分配权限弹窗在缺少 `permission:list` 时提示无权限。

- [ ] Step 1: 用 `Can`/`usePermission` 包裹「创建角色」「编辑」「分配权限」「删除」。
- [ ] Step 2: 分配权限弹窗打开前检查 `permission:list`；无权限时不发起 `GET /permissions/` 请求并展示提示。
- [ ] Step 3: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 4: Mock/真实模式分别以 admin、operator 验收按钮显隐与 403 提示。
- [ ] Step 5: 提交：`git add app/src/pages/system/Roles.tsx && git commit -m "feat: 角色管理页面按权限显示操作按钮"`。

---

## 5. 验收标准

- 角色模块 7 个接口按附录 B.3 正确返回 401/403/200。
- operator 仅可查看角色列表/详情；创建、编辑、分配权限、删除均返回 403「无权限」。
- 超管及拥有对应权限码/通配码（如 `role:*`）的用户可正常操作。
- 分配权限保存后角色权限与 `/users/me` 权限列表在下一次请求即生效。
