# Agent 模块计划（agent）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 Agent 生命周期接口（CRUD、启停、发布、版本列表、回滚）挂载认证与权限码，确保 Agent 管理与版本发布受 `agent:*` 精确控制。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。Agent 模块位于 `src/modules/agent/`，`Agent` 关联 `LLMModel` 并拥有多个 `AgentVersion`；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（附录 A/B.10、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`agent:list`、`agent:create`、`agent:update`、`agent:delete`、`agent:toggle`、`agent:publish`、`agent:rollback`。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 超管放行；operator 仅 `agent:list`；无表结构变更。
- 本阶段只编写文档，不编写源码。

## Review Focus

- operator 仅含 `agent:list`：可查看列表/详情/版本，启动/停止、发布、回滚、创建、更新、删除全部返回 403。
- 启停共用 `agent:toggle`；发布 `agent:publish` 与回滚 `agent:rollback` 相互独立。
- `GET /agents/{id}/versions` 与 `GET /agents/{id}` 映射 `agent:list`，不要求 publish。
- 发布创建 `AgentVersion` 快照并更新 `Agent.version`/`is_current` 时事务一致；回滚后当前版本与 `Agent.status` 语义明确（不破坏已有逻辑）。
- 删除 Agent 级联删除 `agent_versions`；被删除 Agent 的版本列表查询返回业务 404 而非 500。
- 关联的 `model_id` 被 `ON DELETE SET NULL` 后，Agent 仍可读取但发布时需校验模型配置（沿用现有 Service 行为）。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.10）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/agents` | `agent:create` | 无认证 | 加 `require_permission("agent:create")` |
| GET | `/api/v1/agents` | `agent:list` | 无认证 | 加 `require_permission("agent:list")` |
| GET | `/api/v1/agents/{agent_id}` | `agent:list` | 无认证 | 加 `require_permission("agent:list")` |
| PUT | `/api/v1/agents/{agent_id}` | `agent:update` | 无认证 | 加 `require_permission("agent:update")` |
| DELETE | `/api/v1/agents/{agent_id}` | `agent:delete` | 无认证 | 加 `require_permission("agent:delete")` |
| POST | `/api/v1/agents/{agent_id}/start` | `agent:toggle` | 无认证 | 加 `require_permission("agent:toggle")` |
| POST | `/api/v1/agents/{agent_id}/stop` | `agent:toggle` | 无认证 | 加 `require_permission("agent:toggle")` |
| POST | `/api/v1/agents/{agent_id}/publish` | `agent:publish` | 无认证 | 加 `require_permission("agent:publish")` |
| GET | `/api/v1/agents/{agent_id}/versions` | `agent:list` | 无认证 | 加 `require_permission("agent:list")` |
| POST | `/api/v1/agents/{agent_id}/rollback` | `agent:rollback` | 无认证 | 加 `require_permission("agent:rollback")` |

### 1.2 前端服务与页面

| 文件 | 职责 | 操作权限 |
|------|------|----------|
| `app/src/pages/agent/List.tsx` | Agent 列表、新建、启停、编辑、删除 | `agent:list` / `agent:create` / `agent:toggle` / `agent:update` / `agent:delete` |
| `app/src/pages/agent/Create.tsx` | 创建/编辑 Agent | `agent:create` / `agent:update` |
| `app/src/pages/agent/Detail.tsx` | 详情、编辑 | `agent:list` / `agent:update` |
| `app/src/pages/agent/Test.tsx` | 对话测试（前端演示/调试） | `agent:list` |
| `app/src/pages/agent/Versions.tsx` | 版本历史、回滚 | `agent:list` / `agent:rollback` |
| `app/src/pages/agent/Monitor.tsx` | 监控（前端展示） | `agent:list` |
| `app/src/services/api/agent.ts` | Agent 接口封装 | — |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 必须权限 | 原型文件 |
|------|------|----------|----------|
| Agent 管理 | `/agents` | `agent:list` | `docs/ui/v2_agents.html` |
| 创建 Agent | `/agents/create` | `agent:create` | `docs/ui/v2_agents.html`（表单） |
| Agent 详情 | `/agents/:id` | `agent:list` | `docs/ui/v2_agents.html`（详情） |
| 编辑 Agent | `/agents/:id/edit` | `agent:update` | 同上 |
| 对话测试 | `/agents/:id/test` | `agent:list` | 同上 |
| 版本历史 | `/agents/:id/versions` | `agent:list`（回滚需 `agent:rollback`） | 同上 |
| 监控 | `/agents/:id/monitor` | `agent:list` | 同上 |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「Agent 管理」 | `agent:list` | 不渲染 |
| 「新建 Agent」按钮 | `agent:create` | 隐藏 |
| 行操作「编辑」/详情页编辑 | `agent:update` | 隐藏 |
| 行操作「删除」按钮/确认框 | `agent:delete` | 隐藏 |
| 「启动」/「停止」按钮 | `agent:toggle` | 隐藏或禁用 |
| 「发布」按钮/发布确认弹窗 | `agent:publish` | 隐藏 |
| 版本页「回滚」按钮/确认框 | `agent:rollback` | 隐藏 |
| 「测试」「版本」「监控」入口 | `agent:list` | 无 `agent:list` 不可达 |

### 2.3 静态原型设计要点（`docs/ui/v2_agents.html`）

- 标题「Agent 管理」+ 副标题「创建和管理智能Agent」；右上角「新建 Agent」主按钮。
- 统计卡片（可选）：Agent 总数、运行中、草稿、平均成功率。
- 表格列：名称、类型（conversation/tool/analysis/creative/workflow 徽标）、状态（active/inactive/error/draft 徽标）、成功率、近 7 天调用量、版本、操作（测试/启停/编辑/删除）。
- 创建/编辑表单：名称、类型、描述、绑定模型（下拉）、系统提示词/Prompt、知识库选择、工具选择、配置 JSON；底部保存/取消。
- 详情页展示基础信息、绑定模型、关联 Prompt/知识库/工具、版本号；版本表格列：版本号、变更说明、是否当前、发布人、发布时间、操作（回滚）。
- 测试页：对话输入区 + 响应区 + 调试信息（模型、耗时、Token）。
- 原型角色切换：`operator`（`agent:list`）可见列表/详情/测试/版本/监控入口，新建/编辑/删除/启停/发布/回滚全部隐藏；`admin` 全部可见。
- 视觉沿用 `v2_agents.html` 现有样式变量；PC 桌面布局。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class Agent {
        +int id
        +str name
        +text description
        +str type
        +str status
        +int model_id
        +json config
        +decimal success_rate
        +int call_count_7d
        +str version
        +str created_by
        +list~AgentVersion~ versions
    }
    class AgentVersion {
        +int id
        +int agent_id
        +str version
        +json config
        +str changelog
        +bool is_current
        +str published_by
        +datetime published_at
    }
    class LLMModel {
        +int id
        +str name
        +str model_id
    }
    Agent "1" -- "n" AgentVersion : versions
    LLMModel "0..1" -- "n" Agent : binds
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    AGENTS ||--o{ AGENT_VERSIONS : has_versions
    MODELS |o--o{ AGENTS : binds
    AGENTS {
        bigint id PK
        varchar name
        text description
        varchar type
        varchar status
        bigint model_id FK
        json config
        decimal success_rate
        integer call_count_7d
        varchar version
        varchar created_by
        datetime created_at
        datetime updated_at
    }
    AGENT_VERSIONS {
        bigint id PK
        bigint agent_id FK
        varchar version
        json config
        varchar changelog
        boolean is_current
        varchar published_by
        datetime published_at
        datetime created_at
        datetime updated_at
    }
    MODELS {
        bigint id PK
        varchar name
        varchar model_id UK
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移。
- 外键：`agents.model_id → models.id ON DELETE SET NULL`；`agent_versions.agent_id → agents.id ON DELETE CASCADE`。
- 版本语义：`Agent.version` 为当前版本字符串（如 `v1.0`）；`AgentVersion.is_current` 标记当前版本快照；`published_by`/`published_at` 记录发布信息。
- 种子 Agent 数据由 `init_data.py` 提供。

---

## 4. 实施任务

### Task 1: Agent 接口挂载权限码

**Files:**
- Modify: `src/modules/agent/api.py`
- Test: `test/test_agent_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.10 全部 10 个路由权限挂载。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 仅 `GET /agents`、`GET /agents/{id}`、`GET /agents/{id}/versions` 200，其余 7 类写操作返回 403；未登录全部 401。
- [ ] Step 2: 编写权限分离测试：拥有 `agent:publish` 的用户调用 rollback 返回 403；`agent:toggle` 用户调用 publish 返回 403。
- [ ] Step 3: 编写级联测试：删除 Agent 后其版本记录被清理（前置：按 `database-plan.md` Task 2 启用 SQLite `PRAGMA foreign_keys=ON`）。
- [ ] Step 4: 运行 `pytest test/test_agent_permissions.py -q`，预期失败。
- [ ] Step 5: 在 `agent/api.py` 路由注入 `require_permission(...)`。
- [ ] Step 6: 运行测试，预期通过；提交：`git add src/modules/agent/api.py test/test_agent_permissions.py && git commit -m "feat: Agent 接口挂载权限校验"`。

### Task 2: Agent 页面权限显隐

**Files:**
- Modify: `app/src/pages/agent/List.tsx`、`Create.tsx`、`Detail.tsx`、`Versions.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 新建/编辑/删除/启停/发布/回滚按 `agent:*` 权限显隐；创建/编辑页无权限时展示无权限状态。

- [ ] Step 1: 按 §2.2 映射表在 `List.tsx`、`Detail.tsx`、`Versions.tsx` 包裹操作按钮。
- [ ] Step 2: `Create.tsx` 按新建/编辑场景区分 `agent:create`/`agent:update`，无权限时不渲染可编辑表单。
- [ ] Step 3: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 4: Mock/真实模式以 admin/operator 验收。
- [ ] Step 5: 提交：`git add app/src/pages/agent && git commit -m "feat: Agent 页面按权限显示操作按钮"`。

---

## 5. 验收标准

- Agent 模块 10 个接口按附录 B.10 正确返回 401/403/200。
- operator 仅可查看与测试/版本/监控（只读入口），写操作与发布/回滚返回 403。
- `agent:toggle`、`agent:publish`、`agent:rollback` 权限互相独立。
- 页面按钮按权限显隐，版本发布/回滚确认交互正常。
