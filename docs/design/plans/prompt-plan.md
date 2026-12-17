# Prompt 模块计划（prompt）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 Prompt 管理与版本发布/回滚接口挂载认证与权限码，确保列表、编辑、发布、版本查看、回滚均按 `prompt:*` 权限控制。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。Prompt 模块位于 `src/modules/prompt/`，`Prompt` 与 `PromptVersion` 一对多；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（附录 A/B.7、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`prompt:list`、`prompt:create`、`prompt:update`、`prompt:delete`、`prompt:publish`、`prompt:rollback`。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 超管放行；operator 仅 `prompt:list`；无表结构变更。
- 本阶段只编写文档，不编写源码。

## Review Focus

- operator 仅含 `prompt:list`：可查看列表/详情/版本列表，更新、删除、发布、回滚均返回 403。
- `GET /prompts/{id}/versions` 属于只读能力，映射 `prompt:list`，不得误挂 `prompt:publish`。
- `prompt:publish` 与 `prompt:rollback` 分离：仅有发布权限不可回滚，反之亦然。
- 发布创建新版本快照并更新 `is_current` / `Prompt.version` 时事务一致；失败不产生半成品版本。
- 删除 Prompt 级联删除其 `prompt_versions`，不影响其他 Prompt 的版本数据。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.7）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/prompts` | `prompt:create` | 无认证 | 加 `require_permission("prompt:create")` |
| GET | `/api/v1/prompts` | `prompt:list` | 无认证 | 加 `require_permission("prompt:list")` |
| GET | `/api/v1/prompts/{prompt_id}` | `prompt:list` | 无认证 | 加 `require_permission("prompt:list")` |
| PUT | `/api/v1/prompts/{prompt_id}` | `prompt:update` | 无认证 | 加 `require_permission("prompt:update")` |
| DELETE | `/api/v1/prompts/{prompt_id}` | `prompt:delete` | 无认证 | 加 `require_permission("prompt:delete")` |
| POST | `/api/v1/prompts/{prompt_id}/publish` | `prompt:publish` | 无认证 | 加 `require_permission("prompt:publish")` |
| GET | `/api/v1/prompts/{prompt_id}/versions` | `prompt:list` | 无认证 | 加 `require_permission("prompt:list")` |
| POST | `/api/v1/prompts/{prompt_id}/rollback` | `prompt:rollback` | 无认证 | 加 `require_permission("prompt:rollback")` |

### 1.2 前端服务与页面

| 文件 | 职责 | 操作权限 |
|------|------|----------|
| `app/src/pages/prompt/List.tsx` | Prompt 列表、新建、发布、编辑、删除 | 列表 `prompt:list`；新建 `prompt:create`；发布 `prompt:publish`；编辑 `prompt:update`；删除 `prompt:delete` |
| `app/src/pages/prompt/Create.tsx` | 新建/编辑 Prompt、发布草稿 | 新建 `prompt:create`；编辑/保存 `prompt:update`；发布 `prompt:publish` |
| `app/src/pages/prompt/Versions.tsx` | 版本历史、回滚 | 查看 `prompt:list`；回滚 `prompt:rollback` |
| `app/src/services/api/prompt.ts` | Prompt 接口封装 | — |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 必须权限 | 原型文件 |
|------|------|----------|----------|
| Prompt 管理 | `/prompts` | `prompt:list` | `docs/ui/v4_prompts.html` |
| 创建 Prompt | `/prompts/create` | `prompt:create` | `docs/ui/v4_prompts.html`（表单视图） |
| 编辑 Prompt | `/prompts/:id/edit` | `prompt:update` | 同上 |
| 版本历史 | `/prompts/:id/versions` | `prompt:list`（回滚按钮需 `prompt:rollback`） | `docs/ui/v4_prompts.html`（版本区块） |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「Prompt 管理」 | `prompt:list` | 不渲染 |
| 「创建 Prompt」/「新建」按钮 | `prompt:create` | 隐藏 |
| 行操作「编辑」 | `prompt:update` | 隐藏 |
| 行操作「发布」按钮/确认弹窗 | `prompt:publish` | 隐藏 |
| 行操作「删除」按钮/确认框 | `prompt:delete` | 隐藏 |
| 行操作「版本历史」 | `prompt:list` | 无 `prompt:list` 不可达 |
| 版本页「回滚」按钮/确认框 | `prompt:rollback` | 隐藏 |
| 编辑页「保存草稿」/「保存修改」 | `prompt:update` | 禁用/不渲染表单 |

### 2.3 静态原型设计要点（`docs/ui/v4_prompts.html`）

- 标题「Prompt 管理」+ 副标题「管理 Prompt 模板、变量和版本」；右上角「创建 Prompt」主按钮。
- 表格列：名称、分类、版本（`v0.1`）、变量数、标签、状态（草稿/已发布徽标）、操作（版本历史/发布/编辑/删除）。
- 创建/编辑页：名称、分类、标签、描述、正文（多行文本）、变量定义列表、右侧变量预览/测试值；底部「保存草稿」「发布」（发布需 `prompt:publish`）。
- 发布确认弹窗：「发布后将生成新版本，已关联此 Prompt 的 Agent 将使用新版本内容。」
- 版本历史表格列：版本号、内容摘要、变更说明、是否当前版本、发布人、发布时间、操作（回滚）。
- 原型角色切换：
  - `admin`：全部可见。
  - `operator`（仅 `prompt:list`）：可见列表与版本历史，创建/发布/编辑/删除/回滚按钮隐藏。
  - 可选演示态「发布员」（含 `prompt:list` + `prompt:publish`，无 `prompt:rollback`）：版本页回滚按钮隐藏。
- 视觉沿用 `v4_prompts.html` 现有样式变量。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class Prompt {
        +int id
        +str name
        +str description
        +str category
        +json tags
        +text content
        +json variables
        +str version
        +str status
        +str created_by
        +list~PromptVersion~ versions
    }
    class PromptVersion {
        +int id
        +int prompt_id
        +str version
        +text content
        +str changelog
        +bool is_current
        +str published_by
        +datetime published_at
    }
    Prompt "1" -- "n" PromptVersion : versions
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    PROMPTS ||--o{ PROMPT_VERSIONS : has_versions
    PROMPTS {
        bigint id PK
        varchar name
        varchar description
        varchar category
        json tags
        text content
        json variables
        varchar version
        varchar status
        varchar created_by
        datetime created_at
        datetime updated_at
    }
    PROMPT_VERSIONS {
        bigint id PK
        bigint prompt_id FK
        varchar version
        text content
        varchar changelog
        boolean is_current
        varchar published_by
        datetime published_at
        datetime created_at
        datetime updated_at
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移。
- `prompts.status` 取值 `draft/published`；`prompt_versions.is_current` 标记当前生效版本；`prompt_id` 外键级联删除。
- 种子 Prompt 4 条（含版本记录）由 `init_data.py` 提供。

---

## 4. 实施任务

### Task 1: Prompt 接口挂载权限码

**Files:**
- Modify: `src/modules/prompt/api.py`
- Test: `test/test_prompt_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`）。
- Produces: 附录 B.7 全部路由权限挂载。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 仅 `GET /prompts`、`GET /prompts/{id}`、`GET /prompts/{id}/versions` 200，`POST/PUT/DELETE`、`publish`、`rollback` 返回 403；未登录全部 401。
- [ ] Step 2: 编写权限分离测试：仅有 `prompt:publish` 的用户调用 rollback 返回 403，反之亦然。
- [ ] Step 3: 编写级联测试：删除 Prompt 后其版本记录被级联删除，其他 Prompt 版本不受影响（前置：按 `database-plan.md` Task 2 启用 SQLite `PRAGMA foreign_keys=ON`）。
- [ ] Step 4: 运行 `pytest test/test_prompt_permissions.py -q`，预期失败。
- [ ] Step 5: 在 `prompt/api.py` 路由注入 `require_permission(...)`。
- [ ] Step 6: 运行测试，预期通过；提交：`git add src/modules/prompt/api.py test/test_prompt_permissions.py && git commit -m "feat: Prompt 接口挂载权限校验"`。

### Task 2: Prompt 页面权限显隐

**Files:**
- Modify: `app/src/pages/prompt/List.tsx`、`app/src/pages/prompt/Create.tsx`、`app/src/pages/prompt/Versions.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 各操作按钮按 `prompt:*` 权限显隐；无 `prompt:create` 时不可进入创建页。

- [ ] Step 1: `List.tsx`：用 `Can` 包裹创建/发布/编辑/删除；版本历史入口按 `prompt:list` 显示。
- [ ] Step 2: `Create.tsx`：新建与编辑按 `prompt:create`/`prompt:update` 控制保存与发布按钮（发布需 `prompt:publish`）。
- [ ] Step 3: `Versions.tsx`：回滚按钮按 `prompt:rollback` 显隐。
- [ ] Step 4: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 5: Mock/真实模式以 admin/operator 验收；提交：`git add app/src/pages/prompt && git commit -m "feat: Prompt 页面按权限显示操作按钮"`。

---

## 5. 验收标准

- Prompt 模块 8 个接口按附录 B.7 正确返回 401/403/200。
- operator 可查看列表/详情/版本，不能编辑、删除、发布、回滚。
- 发布/回滚权限互相独立；版本查看随 `prompt:list` 放行。
- 页面按钮按权限显隐，发布/回滚确认交互正常。
