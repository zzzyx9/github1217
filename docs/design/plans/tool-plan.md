# 工具模块计划（tool）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为工具注册、管理、启停与测试接口挂载认证与权限码，确保工具生命周期操作受 `tool:*` 权限控制并与前端工具管理页面一致。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。工具模块位于 `src/modules/tool/`；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（附录 A/B.9、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`tool:list`、`tool:create`、`tool:update`、`tool:delete`、`tool:toggle`、`tool:test`。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 超管放行；operator 仅 `tool:list`；无表结构变更。
- 本阶段只编写文档，不编写源码。

## Review Focus

- operator 仅含 `tool:list`：启用/禁用（`tool:toggle`）和测试（`tool:test`）必须返回 403，而不是因「状态切换」被当作只读操作放行。
- 启用与禁用共用 `tool:toggle`，两者权限一致；`tool:test` 独立于 `tool:update`。
- 工具名称 `name` 唯一：重复创建返回业务错误而非 500。
- 删除工具后不影响历史统计字段展示；工具列表分页/搜索在无 `tool:list` 时返回 403。
- `tool:test` 执行结果（`success/output/error/latency_ms`）不泄露内部配置密钥。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.9）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/tools` | `tool:create` | 无认证 | 加 `require_permission("tool:create")` |
| GET | `/api/v1/tools` | `tool:list` | 无认证 | 加 `require_permission("tool:list")` |
| GET | `/api/v1/tools/{tool_id}` | `tool:list` | 无认证 | 加 `require_permission("tool:list")` |
| PUT | `/api/v1/tools/{tool_id}` | `tool:update` | 无认证 | 加 `require_permission("tool:update")` |
| DELETE | `/api/v1/tools/{tool_id}` | `tool:delete` | 无认证 | 加 `require_permission("tool:delete")` |
| POST | `/api/v1/tools/{tool_id}/enable` | `tool:toggle` | 无认证 | 加 `require_permission("tool:toggle")` |
| POST | `/api/v1/tools/{tool_id}/disable` | `tool:toggle` | 无认证 | 加 `require_permission("tool:toggle")` |
| POST | `/api/v1/tools/{tool_id}/test` | `tool:test` | 无认证 | 加 `require_permission("tool:test")` |

### 1.2 前端服务与页面

| 文件 | 职责 | 操作权限 |
|------|------|----------|
| `app/src/pages/tool/List.tsx` | 工具列表、创建、启停、测试入口、删除 | `tool:list` / `tool:create` / `tool:toggle` / `tool:test` / `tool:delete` |
| `app/src/pages/tool/Create.tsx` | 注册工具 | `tool:create` |
| `app/src/pages/tool/Detail.tsx` | 工具详情、编辑、启停、测试 | `tool:list` / `tool:update` / `tool:toggle` / `tool:test` |
| `app/src/services/api/tool.ts` | 工具接口封装 | — |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 必须权限 | 原型文件 |
|------|------|----------|----------|
| 工具管理 | `/tools` | `tool:list` | `docs/ui/v6_tools.html` |
| 注册工具 | `/tools/create` | `tool:create` | `docs/ui/v6_tools.html`（表单） |
| 工具详情 | `/tools/:id` | `tool:list` | `docs/ui/v6_tools.html`（详情） |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「工具管理」 | `tool:list` | 不渲染 |
| 「创建工具」/「注册工具」按钮 | `tool:create` | 隐藏 |
| 行操作/详情「编辑」+ 保存 | `tool:update` | 隐藏/禁用 |
| 行操作「删除」按钮/确认框 | `tool:delete` | 隐藏 |
| 「启用」/「禁用」开关/按钮 | `tool:toggle` | 隐藏或禁用 |
| 「测试」按钮/执行 | `tool:test` | 隐藏；无权限时不展示测试弹窗/结果 |

### 2.3 静态原型设计要点（`docs/ui/v6_tools.html`）

- 标题「工具管理」+ 副标题「管理内置工具、HTTP API 工具与自定义函数工具」；右上角「注册工具」主按钮。
- 统计卡片：工具总数、已启用、近 7 天调用次数、平均成功率（只读）。
- 表格列：工具名称、类型（builtin/http_api/custom_function 徽标）、调用次数（7d）、成功率、平均延迟、状态（enabled/disabled/error 徽标）、操作（测试/启用或禁用/编辑/删除）。
- 注册/编辑表单：名称、类型、描述、配置（JSON 文本域，按类型切换 placeholder）、Function Calling 定义（JSON 文本域）。
- 测试交互：点击「测试」打开测试输入区（JSON 输入 + 执行按钮），展示 `success/output/error/latency_ms`。
- 启用/禁用：行内按钮或开关；请求中禁用，成功后刷新状态徽标。
- 原型角色切换：`operator` 仅见列表与详情，注册/编辑/删除/启停/测试全部隐藏；`admin` 全部可见。
- 视觉沿用 `v6_tools.html` 现有样式变量。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class Tool {
        +int id
        +str name
        +text description
        +str type
        +str status
        +json config
        +json function_definition
        +int call_count_7d
        +decimal success_rate
        +int avg_latency
        +str created_by
        +datetime created_at
        +datetime updated_at
    }
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    TOOLS {
        bigint id PK
        varchar name UK
        text description
        varchar type
        varchar status
        json config
        json function_definition
        integer call_count_7d
        decimal success_rate
        integer avg_latency
        varchar created_by
        datetime created_at
        datetime updated_at
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移；单表实体，无外键关联。
- 约束：`tools.name` 唯一；`type` 取值 `builtin/http_api/custom_function`；`status` 默认 `disabled`，取值 `enabled/disabled/error`。
- 种子工具数据由 `init_data.py` 提供。

---

## 4. 实施任务

### Task 1: 工具接口挂载权限码

**Files:**
- Modify: `src/modules/tool/api.py`
- Test: `test/test_tool_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.9 全部路由权限挂载。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 仅 `GET /tools`、`GET /tools/{id}` 200，创建/更新/删除/启用/禁用/测试返回 403；未登录全部 401。
- [ ] Step 2: 编写权限分离测试：仅有 `tool:toggle` 的用户不可调用 `POST /tools/{id}/test`（403），反之亦然。
- [ ] Step 3: 运行 `pytest test/test_tool_permissions.py -q`，预期失败。
- [ ] Step 4: 在 `tool/api.py` 路由注入 `require_permission(...)`。
- [ ] Step 5: 运行测试，预期通过；提交：`git add src/modules/tool/api.py test/test_tool_permissions.py && git commit -m "feat: 工具接口挂载权限校验"`。

### Task 2: 工具页面权限显隐

**Files:**
- Modify: `app/src/pages/tool/List.tsx`、`Create.tsx`、`Detail.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 注册/编辑/删除/启停/测试按 `tool:*` 权限显隐。

- [ ] Step 1: `List.tsx`：创建/启停/测试入口/删除按权限控制；`Detail.tsx`：编辑/启停/测试按权限控制；`Create.tsx`：无 `tool:create` 不可进入。
- [ ] Step 2: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 3: Mock/真实模式以 admin/operator 验收按钮显隐与 403 提示。
- [ ] Step 4: 提交：`git add app/src/pages/tool && git commit -m "feat: 工具页面按权限显示操作按钮"`。

---

## 5. 验收标准

- 工具模块 8 个接口按附录 B.9 正确返回 401/403/200。
- operator 可查看列表/详情，创建/更新/删除/启停/测试均返回 403。
- `tool:toggle` 与 `tool:test` 权限互不越界。
- 页面按钮按权限显隐；测试弹窗仅对有 `tool:test` 的用户可用。
