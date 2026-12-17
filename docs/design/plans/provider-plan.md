# 供应商模块计划（provider）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为模型供应商管理接口挂载认证与权限码（含测试连接），并与前端「模型管理 → 供应商」页面的操作按钮权限显隐保持一致。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。供应商模块位于 `src/modules/provider/`，`ModelProvider` 与 `models` 为一对多；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（附录 A/B.5、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`provider:list`、`provider:create`、`provider:update`、`provider:delete`、`provider:test_connection`。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 超管放行；operator 仅 `provider:list`；无表结构变更。
- 本阶段只编写文档，不编写源码。

## Review Focus

- operator 仅含 `provider:list`：可查看供应商列表/详情，但测试连接（`provider:test_connection`）必须返回 403，而非误放行。
- 删除供应商时其下模型级联删除（`ON DELETE CASCADE`）；前端页面已提示「相关模型也将被删除」，后端行为需一致。
- `provider:list` 与 `model:list` 相互独立：仅有 `model:list` 的用户访问供应商列表应被拒绝；仅有 `provider:list` 的用户可看供应商但看不到模型。
- 测试连接接口超时/上游失败时返回业务错误而非 500 未处理异常，且不泄露 `api_key`。
- 列表响应不返回明文 `api_key`（如需展示仅返回掩码或空值）。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.5）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/providers` | `provider:create` | 无认证 | 加 `require_permission("provider:create")` |
| GET | `/api/v1/providers` | `provider:list` | 无认证 | 加 `require_permission("provider:list")` |
| GET | `/api/v1/providers/{provider_id}` | `provider:list` | 无认证 | 加 `require_permission("provider:list")` |
| PUT | `/api/v1/providers/{provider_id}` | `provider:update` | 无认证 | 加 `require_permission("provider:update")` |
| DELETE | `/api/v1/providers/{provider_id}` | `provider:delete` | 无认证 | 加 `require_permission("provider:delete")` |
| POST | `/api/v1/providers/{provider_id}/test` | `provider:test_connection` | 无认证 | 加 `require_permission("provider:test_connection")` |

### 1.2 前端服务与页面

| 文件 | 职责 |
|------|------|
| `app/src/pages/model/Providers.tsx` | 供应商列表、新增/编辑弹窗、测试连接、删除 |
| `app/src/pages/model/List.tsx` | 「供应商管理」入口按钮（依赖 `provider:list`，否则隐藏/禁用） |
| `app/src/services/api/model.ts` | 已有 `getProviders/createProvider/updateProvider/deleteProvider/testProviderConnection` |
| `app/src/services/mock/model.ts` | Mock 供应商数据 |

### 1.3 安全约定

- 列表中 `api_key` 不应回显完整明文；若现有 Schema 返回明文，实施时改为掩码（如 `sk-****`）或 `null`（不属本期强阻断，但需在测试中约束）。
- 测试连接返回 `{success, latency_ms, message}` 等非敏感信息。

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 菜单/入口权限 | 原型文件 |
|------|------|--------------|----------|
| 供应商管理 | `/models/providers` | 从「模型管理」页进入；入口需 `provider:list`，侧边栏「模型管理」为 `model:list` | `docs/ui/v3_models.html`（供应商区块/页签） |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 「供应商管理」入口按钮 | `provider:list`（同时入口位于模型管理页需 `model:list`） | 隐藏 |
| 供应商列表/搜索/分页 | `provider:list` | 无权限时展示无权限状态 |
| 「添加供应商」按钮 | `provider:create` | 隐藏 |
| 行操作「编辑」按钮/弹窗 | `provider:update` | 隐藏 |
| 行操作「测试连接」按钮 | `provider:test_connection` | 隐藏或禁用 |
| 行操作「删除」按钮/确认框 | `provider:delete` | 隐藏 |

### 2.3 静态原型设计要点（`docs/ui/v3_models.html` 供应商视图）

- 顶部提供「模型列表 / 供应商管理」切换 Tab（对应 `List` 与 `Providers` 两个页面）。
- 供应商表格列：名称、类型（openai/anthropic/aliyun/azure/local/custom 徽标）、端点、连接状态（connected/disconnected/error 徽标）、描述、操作（测试连接/编辑/删除）。
- 新增/编辑弹窗字段：名称、类型下拉、API 端点、API Key（密码输入）、描述。
- 测试连接交互：按钮显示加载态；成功后状态徽标变 `connected` 并提示「测试成功」，失败显示「测试失败」与原因。
- 原型角色切换：`operator` 仅可查看供应商列表（若拥有 `provider:list`），测试连接/新增/编辑/删除按钮隐藏；`admin` 全部可见。
- 视觉沿用 `v3_models.html` 现有表格、卡片、徽标、分页样式。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class ModelProvider {
        +int id
        +str name
        +str type
        +str status
        +str endpoint
        +str api_key
        +str description
    }
    class LLMModel {
        +int id
        +str name
        +str model_id
        +int provider_id
        +str status
        +bool is_default
    }
    ModelProvider "1" -- "n" LLMModel : provides
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    MODEL_PROVIDERS ||--o{ MODELS : provides
    MODEL_PROVIDERS {
        bigint id PK
        varchar name
        varchar type
        varchar status
        varchar endpoint
        text api_key
        varchar description
        datetime created_at
        datetime updated_at
    }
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
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移。
- `model_providers.type` 取值：`openai/anthropic/aliyun/azure/local/custom`；`status` 默认 `disconnected`，取值 `connected/disconnected/error`。
- 外键 `models.provider_id → model_providers.id ON DELETE CASCADE`（SQLite 下须先按 `database-plan.md` Task 2 启用 `PRAGMA foreign_keys=ON`）。
- 种子供应商由 `init_data.py` 提供（OpenAI、Anthropic、阿里云通义千问、智谱 AI、DeepSeek）。

---

## 4. 实施任务

### Task 1: 供应商接口挂载权限码

**Files:**
- Modify: `src/modules/provider/api.py`
- Test: `test/test_provider_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.5 全部路由权限挂载。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 仅 `GET /providers`、`GET /providers/{id}` 200，`POST/PUT/DELETE` 与 `POST /providers/{id}/test` 返回 403；未登录全部 401。
- [ ] Step 2: 编写权限独立性测试：仅 `model:list` 的用户访问 `GET /providers` 返回 403；仅 `provider:list` 的用户访问 `GET /models` 返回 403。
- [ ] Step 3: 运行 `pytest test/test_provider_permissions.py -q`，预期失败。
- [ ] Step 4: 在 `provider/api.py` 各路由注入 `require_permission(...)`。
- [ ] Step 5: 运行测试，预期通过。
- [ ] Step 6: 提交：`git add src/modules/provider/api.py test/test_provider_permissions.py && git commit -m "feat: 供应商接口挂载权限校验"`。

### Task 2: 供应商页面权限显隐

**Files:**
- Modify: `app/src/pages/model/Providers.tsx`、`app/src/pages/model/List.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 供应商入口/新增/编辑/测试连接/删除按钮按 `provider:*` 权限显隐。

- [ ] Step 1: 在 `List.tsx` 用 `<Can code="provider:list">` 包裹「供应商管理」入口。
- [ ] Step 2: 在 `Providers.tsx` 按映射表控制新增/编辑/测试连接/删除按钮。
- [ ] Step 3: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 4: Mock/真实模式以 admin/operator 验收。
- [ ] Step 5: 提交：`git add app/src/pages/model && git commit -m "feat: 供应商页面按权限显示操作按钮"`。

---

## 5. 验收标准

- 供应商模块 6 个接口按附录 B.5 正确返回 401/403/200。
- operator 可查看供应商列表与详情，测试连接/新增/编辑/删除返回 403。
- `provider:*` 与 `model:*` 权限互不越界。
- 页面按钮按权限显隐，删除确认提示与级联行为一致。
