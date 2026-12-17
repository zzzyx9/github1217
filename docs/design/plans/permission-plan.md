# 权限模块计划（permission）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为权限项管理接口挂载认证与权限码，维护权限码清单的规范与唯一性，确保权限管理页面对 `permission:*` 操作按钮正确显隐。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。权限模块位于 `src/modules/permission/`，`Permission` 通过 `role_permissions` 与角色关联；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（§4.2.3、附录 A/B.4、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`permission:list`、`permission:create`、`permission:update`、`permission:delete`。
- 权限码格式 `{模块}:{操作}`，全小写，`permissions.code` 列唯一（已有约束）；`code` 创建后不可修改。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 权限码完整清单 58 个见 PRD 附录 A（另 9 个可选通配码见 `database-plan.md` §4.1）；本期仅管理数据，不改表结构。
- 本阶段只编写文档，不编写源码。

## Review Focus

- `GET /api/v1/permissions/search` 必须优先于 `GET /api/v1/permissions/{permission_id}` 匹配。
- 现有 `GET /api/v1/permissions/` 带尾斜杠，前端按此调用；本期不改变路径。
- 创建重复 `code` 时必须返回业务错误而非 500；更新时 `code` 不可被修改（`PermissionUpdate` 不含 `code`）。
- 删除已被角色引用的权限时，`role_permissions` 关联随外键级联清理，`/users/me` 权限立即失效。
- operator 仅含 `permission:list`：可读权限列表，创建/更新/删除均返回 403。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.4）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/permissions` | `permission:create` | 无认证 | 加 `require_permission("permission:create")` |
| GET | `/api/v1/permissions/search` | `permission:list` | 无认证 | 加 `require_permission("permission:list")` |
| GET | `/api/v1/permissions/`（PRD 简写 `/permissions`） | `permission:list` | 无认证 | 加 `require_permission("permission:list")`；保留现有路径与尾斜杠 |
| GET | `/api/v1/permissions/{permission_id}` | `permission:list` | 无认证 | 加 `require_permission("permission:list")` |
| PUT | `/api/v1/permissions/{permission_id}` | `permission:update` | 无认证 | 加 `require_permission("permission:update")` |
| DELETE | `/api/v1/permissions/{permission_id}` | `permission:delete` | 无认证 | 加 `require_permission("permission:delete")` |

### 1.2 权限码规范校验

- 格式：`{模块}:{操作}`，全小写；操作允许字母、数字、下划线（如 `assign_roles`、`test_retrieval`、`assign_permissions`）。
- 通配码：`{模块}:*`，仅用于授权匹配；本期作为种子数据可选写入（9 条），管理页可正常 CRUD。
- 唯一性：依赖 `permissions.code` 唯一约束；Service 层在创建前应友好校验重复，避免数据库异常直接冒泡。
- 前端展示：由 `code.split(':')[0]` 推断模块标签，现有 `Permissions.tsx` 已实现；实施时补充 `user/role/permission/provider` 模块标签与配色。

### 1.3 前端服务与页面

| 文件 | 职责 |
|------|------|
| `app/src/services/api/system.ts` | 已有 `getPermissions/searchPermissions/createPermission/updatePermission/deletePermission` |
| `app/src/pages/system/Permissions.tsx` | 权限列表、创建/编辑弹窗、删除确认；模块徽标 |
| `app/src/services/mock/system.ts`、`mock/data/system.ts` | Mock 权限码应与新清单同步（由 `frontend-plan.md` 统一） |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 菜单权限 | 原型文件 |
|------|------|----------|----------|
| 权限管理 | `/system/permissions` | `permission:list` | `docs/ui/v9_system.html`（权限管理区块） |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「系统管理 → 权限管理」 | `permission:list` | 不渲染 |
| 搜索/筛选/分页 | `permission:list`（进入页面） | 无权限路由展示无权限页 |
| 「创建权限」按钮 | `permission:create` | 隐藏 |
| 行操作「编辑」按钮/弹窗 | `permission:update` | 隐藏 |
| 行操作「删除」按钮/确认框 | `permission:delete` | 隐藏 |

### 2.3 静态原型设计要点（`docs/ui/v9_system.html` 权限管理区块）

- 标题「权限管理」+ 副标题「管理系统权限项，分配给角色使用」；右上角「创建权限」主按钮。
- 表格列：权限编码（等宽字体）、权限名称、所属模块徽标（按模块着色）、描述、操作（编辑/删除）。
- 创建/编辑弹窗：权限编码（编辑只读，placeholder 如 `agent:create`）、权限名称、描述；底部提示「格式建议：模块:操作」。
- 删除确认对话框：提示「确定要删除权限「名称（code）」吗？删除后已分配该权限的角色将失去对应访问能力，此操作无法撤销。」
- 原型角色切换：`operator` 仅见权限列表与搜索；创建/编辑/删除不可见；`admin` 全部可见。
- 权限码表格筛选项：按模块筛选（user/role/permission/provider/model/prompt/knowledge/tool/agent/conversation/analytics/system）；原型静态数据至少展示每模块 1~2 条代表权限码并包含通配码示例。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class Permission {
        +int id
        +str code
        +str name
        +str description
        +datetime created_at
        +datetime updated_at
    }
    class Role {
        +int id
        +str code
        +str name
        +list~Permission~ permissions
    }
    Permission "n" -- "n" Role : role_permissions
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : granted_via
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS {
        bigint id PK
        varchar code UK
        varchar name
        varchar description
        datetime created_at
        datetime updated_at
    }
    ROLE_PERMISSIONS {
        bigint role_id PK,FK
        bigint permission_id PK,FK
    }
    ROLES {
        bigint id PK
        varchar code UK
        varchar name
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移。
- 种子数据：`permissions` 补齐 PRD 附录 A 的 58 个权限码 + 9 个通配码，按 `code` 幂等（`database-plan.md` §4）。
- 约束：`permissions.code` 唯一；`role_permissions` 复合主键防重复；外键 `ON DELETE CASCADE`。

---

## 4. 实施任务

### Task 1: 权限接口挂载权限码

**Files:**
- Modify: `src/modules/permission/api.py`
- Test: `test/test_permission_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.4 全部路由权限挂载。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 仅 `GET /permissions/search`、`GET /permissions/`、`GET /permissions/{id}` 200，`POST/PUT/DELETE` 返回 403；未登录全部 401。
- [ ] Step 2: 编写路由优先级测试：`/permissions/search` 命中搜索接口。
- [ ] Step 3: 运行 `pytest test/test_permission_permissions.py -q`，预期失败。
- [ ] Step 4: 在 `permission/api.py` 注入 `require_permission(...)`；确认 `/search` 在 `/{permission_id}` 之前定义。
- [ ] Step 5: 运行测试，预期通过。
- [ ] Step 6: 提交：`git add src/modules/permission/api.py test/test_permission_permissions.py && git commit -m "feat: 权限接口挂载权限校验"`。

### Task 2: 权限码规范与重复校验

**Files:**
- Modify: `src/modules/permission/service.py`（必要时 `schema.py`）
- Test: `test/test_permission_permissions.py`

**Interfaces:**
- Consumes: `PermissionCreate {code, name, description}`、`PermissionUpdate {name, description}`（现有可能为 `description` 可空）。
- Produces: 重复 code 返回业务错误（HTTP 200 + 业务码）；更新不改 code。

- [ ] Step 1: 编写失败测试：创建 `user:list`（已存在）断言返回业务错误且权限总数不变；更新时传入额外 `code` 字段被忽略（code 保持不变）。
- [ ] Step 2: 运行测试，预期失败（或暴露 500）。
- [ ] Step 3: 在 Service 层增加重复 code 校验与格式校验（`模块:操作` 或 `模块:*`）；保持异常风格为 `BizException`。
- [ ] Step 4: 运行测试，预期通过。
- [ ] Step 5: 提交：`git add src/modules/permission test/test_permission_permissions.py && git commit -m "fix: 权限码创建重复校验"`。

### Task 3: 权限管理页面权限显隐与模块标签补全

**Files:**
- Modify: `app/src/pages/system/Permissions.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 创建/编辑/删除按钮按权限码显隐；模块徽标支持 user/role/permission/provider。

- [ ] Step 1: 用 `Can`/`usePermission` 包裹「创建权限」「编辑」「删除」。
- [ ] Step 2: `getModuleTag` 与 `MODULE_COLORS` 补充 `user`、`role`、`permission`、`provider` 标签与配色。
- [ ] Step 3: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 4: Mock/真实模式以 admin/operator 验收按钮显隐。
- [ ] Step 5: 提交：`git add app/src/pages/system/Permissions.tsx && git commit -m "feat: 权限管理页面按权限显示操作按钮"`。

---

## 5. 验收标准

- 权限模块 6 个接口按附录 B.4 正确返回 401/403/200。
- operator 仅可查看权限列表/详情；创建、更新、删除返回 403「无权限」。
- 重名权限码创建返回业务错误且不产生脏数据；权限码更新后保持唯一且不可改 code。
- 权限管理页面按钮按 `permission:*` 显隐，模块徽标覆盖新增模块。
