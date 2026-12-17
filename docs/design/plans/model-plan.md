# 模型模块计划（model）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为模型（LLM）管理接口挂载认证与权限码，使模型列表/详情/创建/更新/删除受 `model:*` 权限控制，并与前端模型管理页面按钮显隐一致。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。模型模块位于 `src/modules/model/`，`LLMModel` 属于某个 `ModelProvider`，可被多个 `Agent` 引用；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（附录 A/B.6、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`model:list`、`model:create`、`model:update`、`model:delete`。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 超管放行；operator 仅 `model:list`；无表结构变更。
- 本阶段只编写文档，不编写源码。

## Review Focus

- operator 仅含 `model:list`：可查看模型列表/详情，创建/更新/删除返回 403。
- 删除被 Agent 引用的模型时按外键 `ON DELETE SET NULL` 将 `agents.model_id` 置空，不删除 Agent。
- `model:list` 不隐含 `provider:list`：模型详情中供应商信息由后端嵌套返回，但供应商管理页入口仍需 `provider:list`。
- `model_id` 全局唯一：重复创建返回业务错误而非 500。
- 默认模型 `is_default=true` 唯一性/切换不影响权限判定；operator 不可修改默认模型。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.6）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/models` | `model:create` | 无认证 | 加 `require_permission("model:create")` |
| GET | `/api/v1/models` | `model:list` | 无认证 | 加 `require_permission("model:list")` |
| GET | `/api/v1/models/{model_id}` | `model:list` | 无认证 | 加 `require_permission("model:list")` |
| PUT | `/api/v1/models/{model_id}` | `model:update` | 无认证 | 加 `require_permission("model:update")` |
| DELETE | `/api/v1/models/{model_id}` | `model:delete` | 无认证 | 加 `require_permission("model:delete")` |

### 1.2 前端服务与页面

| 文件 | 职责 | 操作权限 |
|------|------|----------|
| `app/src/pages/model/List.tsx` | 模型列表、新建、删除、跳转供应商/测试 | 列表 `model:list`；新建 `model:create`；删除 `model:delete` |
| `app/src/pages/model/Create.tsx` | 新建/编辑模型表单 | 新建 `model:create`；编辑 `model:update` |
| `app/src/pages/model/Test.tsx` | 模型对话测试（前端 Mock/会话演示；无独立后端权限码） | 进入需 `model:list` |
| `app/src/pages/model/Providers.tsx` | 供应商管理（见 `provider-plan.md`） | `provider:*` |
| `app/src/services/api/model.ts` | 模型与供应商接口封装 | — |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 菜单权限 | 原型文件 |
|------|------|----------|----------|
| 模型管理 | `/models` | `model:list` | `docs/ui/v3_models.html` |
| 新建模型 | `/models/create` | `model:create` | `docs/ui/v3_models.html`（表单弹窗/区块） |
| 编辑模型 | `/models/:id/edit` | `model:update` | 同上 |
| 模型测试 | `/models/:id/test` | `model:list` | `docs/ui/v3_models.html`（测试区块） |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「模型管理」 | `model:list` | 不渲染 |
| 「新建模型」/「添加模型」按钮 | `model:create` | 隐藏 |
| 行操作「编辑」 | `model:update` | 隐藏 |
| 行操作「删除」按钮/确认框 | `model:delete` | 隐藏 |
| 行操作「测试」 | `model:list`（只读查看入口） | 无 `model:list` 不可达 |
| 「供应商管理」入口 | `provider:list` | 隐藏（见 `provider-plan.md`） |

### 2.3 静态原型设计要点（`docs/ui/v3_models.html`）

- 标题「模型管理」+ 副标题「管理大语言模型和供应商配置」；右上角操作区：「供应商管理」次按钮 + 「新建模型」主按钮。
- 表格列：模型名称、Model ID（等宽）、供应商、能力标签（function_call/vision/streaming）、上下文长度、输入/输出价格、状态徽标、操作（测试/编辑/删除）。
- 新建/编辑表单：模型名称、Model ID、所属供应商下拉、能力多选、上下文长度、价格与货币、默认模型开关、描述。
- 删除确认对话框：「删除这个模型吗？此操作无法撤销。」
- 原型角色切换：`operator`（`model:list`）可见表格、「供应商管理」入口（因 operator 有 `provider:list`），隐藏「新建模型」「编辑」「删除」；`admin` 全部可见。
- 视觉沿用 `v3_models.html` 现有 CSS 变量与表格/徽标/分页样式；PC 桌面布局。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class LLMModel {
        +int id
        +str name
        +str model_id
        +int provider_id
        +str capabilities
        +int context_length
        +str status
        +decimal input_price
        +decimal output_price
        +str currency
        +bool is_default
        +str description
    }
    class ModelProvider {
        +int id
        +str name
        +str type
        +str endpoint
        +str status
    }
    class Agent {
        +int id
        +str name
        +int model_id
    }
    ModelProvider "1" -- "n" LLMModel : provides
    LLMModel "0..1" -- "n" Agent : binds
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    MODEL_PROVIDERS ||--o{ MODELS : provides
    MODELS |o--o{ AGENTS : binds
    MODELS {
        bigint id PK
        varchar name
        varchar model_id UK
        bigint provider_id FK
        varchar capabilities
        integer context_length
        varchar status
        decimal input_price
        decimal output_price
        varchar currency
        boolean is_default
        text description
        datetime created_at
        datetime updated_at
    }
    MODEL_PROVIDERS {
        bigint id PK
        varchar name
        varchar type
        varchar endpoint
        varchar status
    }
    AGENTS {
        bigint id PK
        varchar name
        bigint model_id FK
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移。
- 约束：`models.model_id` 唯一；`provider_id` 外键级联删除；`agents.model_id` 外键 `SET NULL`。
- 字段默认值沿用 ORM：`context_length=4096`、`status="available"`、`currency="USD"`、`is_default=false`、价格 `NUMERIC(10,6)` 默认 0。
- 种子模型 10 条由 `init_data.py` 提供。

---

## 4. 实施任务

### Task 1: 模型接口挂载权限码

**Files:**
- Modify: `src/modules/model/api.py`
- Test: `test/test_model_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.6 全部路由权限挂载。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 仅 `GET /models`、`GET /models/{id}` 200，`POST/PUT/DELETE` 返回 403；未登录全部 401。
- [ ] Step 2: 编写级联测试：创建模型并被 Agent 引用后删除模型，断言 Agent 仍存在且 `model_id` 为 `null`（前置：按 `database-plan.md` Task 2 启用 SQLite `PRAGMA foreign_keys=ON`）。
- [ ] Step 3: 运行 `pytest test/test_model_permissions.py -q`，预期失败。
- [ ] Step 4: 在 `model/api.py` 路由注入 `require_permission(...)`。
- [ ] Step 5: 运行测试，预期通过。
- [ ] Step 6: 提交：`git add src/modules/model/api.py test/test_model_permissions.py && git commit -m "feat: 模型接口挂载权限校验"`。

### Task 2: 模型管理页面权限显隐

**Files:**
- Modify: `app/src/pages/model/List.tsx`、`app/src/pages/model/Create.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 新建/编辑/删除按钮按 `model:*` 权限显隐；测试入口需 `model:list`。

- [ ] Step 1: 在 `List.tsx` 用 `Can` 包裹「新建模型」「编辑」「删除」；保留「供应商管理」入口由 `provider:list` 控制。
- [ ] Step 2: 在 `Create.tsx` 根据新建/编辑场景校验 `model:create`/`model:update`，无权限时不渲染表单并提示。
- [ ] Step 3: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 4: Mock/真实模式以 admin/operator 验收按钮显隐与 403 提示。
- [ ] Step 5: 提交：`git add app/src/pages/model && git commit -m "feat: 模型管理页面按权限显示操作按钮"`。

---

## 5. 验收标准

- 模型模块 5 个接口按附录 B.6 正确返回 401/403/200。
- operator 可查看模型列表/详情与测试页，创建/更新/删除返回 403。
- 删除模型不影响 Agent 存在性（`model_id` 置空）。
- 页面按钮按权限显隐；`model:list` 与 `provider:list` 互不越界。
