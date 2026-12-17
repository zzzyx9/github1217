# 知识库模块计划（knowledge）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为知识库、文档、分段与检索测试接口全部挂载认证与权限码，替换现有仅对「上传文档」的临时认证依赖，使知识库管理完整受 `knowledge:*` 控制。

**Architecture:** 前后端分离；前端 React PC Web（无移动端/小程序）；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2。知识库模块位于 `src/modules/knowledge/`，`KnowledgeBase → Document → Segment` 三层级联，文档原文件存 MinIO；权限校验依赖来自 `src/core/deps.py`。

**Tech Stack:** FastAPI、SQLAlchemy 2.0 async、Pydantic v2、MinIO、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（附录 A/B.8、AC-1/2/3/5）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 权限码：`knowledge:list`、`knowledge:create`、`knowledge:update`、`knowledge:delete`、`knowledge:upload`、`knowledge:test_retrieval`。
- 认证/授权失败使用真实 HTTP 401/403 + 统一 body；其他业务异常保持 HTTP 200 + `body.code`。
- 超管放行；operator 仅 `knowledge:list`；无表结构变更。
- 知识库上传接口需同时取得当前用户（`uploaded_by`）与权限校验结果，使用 `require_permission("knowledge:upload")` 返回的 `User` 即可，不重复调用 `get_current_user`。
- 本阶段只编写文档，不编写源码。

## Review Focus

- `POST /knowledge-bases/{kb_id}/documents` 原实现仅注入 `get_current_user`（登录即可上传）；本期必须改为 `knowledge:upload`，operator 上传应返回 403。
- operator 仅 `knowledge:list`：列表、详情、文档列表、分段列表可读；创建/更新/删除/上传/重试/检索测试全部 403。
- 重试失败文档（`retry`）映射 `knowledge:upload`，不是 `knowledge:update`。
- 删除知识库级联删除文档与分段，并同步清理 MinIO 对象（若现有实现已清理则保持）；删除失败不产生半删状态。
- `PUT /knowledge-bases/{kb_id}/config` 使用 `knowledge:update`；分段编辑 `PUT /segments/{seg_id}` 使用 `knowledge:update`；分段删除 `knowledge:delete`。
- 检索测试 `POST /knowledge-bases/{kb_id}/retrieval-test` 使用 `knowledge:test_retrieval`，不得误用 `knowledge:list`。

---

## 1. 架构设计

### 1.1 接口与权限映射（PRD 附录 B.8）

| 方法 | 路径 | 权限码 | 现状 | 本期变更 |
|------|------|--------|------|----------|
| POST | `/api/v1/knowledge-bases` | `knowledge:create` | 无认证 | 加 `require_permission("knowledge:create")` |
| GET | `/api/v1/knowledge-bases` | `knowledge:list` | 无认证 | 加 `require_permission("knowledge:list")` |
| GET | `/api/v1/knowledge-bases/{kb_id}` | `knowledge:list` | 无认证 | 加 `require_permission("knowledge:list")` |
| PUT | `/api/v1/knowledge-bases/{kb_id}` | `knowledge:update` | 无认证 | 加 `require_permission("knowledge:update")` |
| PUT | `/api/v1/knowledge-bases/{kb_id}/config` | `knowledge:update` | 无认证 | 加 `require_permission("knowledge:update")` |
| DELETE | `/api/v1/knowledge-bases/{kb_id}` | `knowledge:delete` | 无认证 | 加 `require_permission("knowledge:delete")` |
| POST | `/api/v1/knowledge-bases/{kb_id}/documents` | `knowledge:upload` | 仅 `get_current_user` | 改为 `require_permission("knowledge:upload")` 并用其返回用户记录 `uploaded_by` |
| GET | `/api/v1/knowledge-bases/{kb_id}/documents` | `knowledge:list` | 无认证 | 加 `require_permission("knowledge:list")` |
| DELETE | `/api/v1/knowledge-bases/{kb_id}/documents/{doc_id}` | `knowledge:delete` | 无认证 | 加 `require_permission("knowledge:delete")` |
| POST | `/api/v1/knowledge-bases/{kb_id}/documents/{doc_id}/retry` | `knowledge:upload` | 无认证 | 加 `require_permission("knowledge:upload")` |
| GET | `/api/v1/knowledge-bases/{kb_id}/documents/{doc_id}/segments` | `knowledge:list` | 无认证 | 加 `require_permission("knowledge:list")` |
| GET | `/api/v1/knowledge-bases/{kb_id}/segments` | `knowledge:list` | 无认证 | 加 `require_permission("knowledge:list")` |
| PUT | `/api/v1/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:update` | 无认证 | 加 `require_permission("knowledge:update")` |
| DELETE | `/api/v1/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:delete` | 无认证 | 加 `require_permission("knowledge:delete")` |
| POST | `/api/v1/knowledge-bases/{kb_id}/retrieval-test` | `knowledge:test_retrieval` | 无认证 | 加 `require_permission("knowledge:test_retrieval")` |

### 1.2 前端服务与页面

| 文件 | 职责 | 操作权限 |
|------|------|----------|
| `app/src/pages/knowledge/List.tsx` | 知识库列表、创建、删除 | `knowledge:list` / `knowledge:create` / `knowledge:delete` |
| `app/src/pages/knowledge/Create.tsx` | 创建知识库 | `knowledge:create` |
| `app/src/pages/knowledge/Detail.tsx` | 详情、配置保存、上传、重试、删除文档、检索测试 | `knowledge:list` / `knowledge:update` / `knowledge:upload` / `knowledge:delete` / `knowledge:test_retrieval` |
| `app/src/pages/knowledge/Documents.tsx` | 文档列表、上传、重试、删除 | `knowledge:list` / `knowledge:upload` / `knowledge:delete` |
| `app/src/pages/knowledge/Segments.tsx` | 分段列表、编辑、删除 | `knowledge:list` / `knowledge:update` / `knowledge:delete` |
| `app/src/pages/knowledge/Test.tsx` | 检索测试 | `knowledge:test_retrieval`（进入需 `knowledge:list`） |
| `app/src/services/api/knowledge.ts` | 知识库接口封装（含文件上传 multipart） | — |

---

## 2. UI 设计（静态原型）

### 2.1 页面清单

| 页面 | 路由 | 必须权限 | 原型文件 |
|------|------|----------|----------|
| 知识库列表 | `/knowledge` | `knowledge:list` | `docs/ui/v5_kb.html` |
| 创建知识库 | `/knowledge/create` | `knowledge:create` | `docs/ui/v5_kb.html`（表单） |
| 知识库详情 | `/knowledge/:id` | `knowledge:list` | `docs/ui/v5_kb.html`（详情） |
| 文档管理 | `/knowledge/:id/documents` | `knowledge:list` | 同上 |
| 分段管理 | `/knowledge/:id/segments` | `knowledge:list` | 同上 |
| 检索测试 | `/knowledge/:id/test` | `knowledge:list`（执行需 `knowledge:test_retrieval`） | 同上 |

### 2.2 按钮/操作权限映射

| 页面元素 | 所需权限码 | 无权限表现 |
|----------|-----------|------------|
| 侧边栏「知识库」 | `knowledge:list` | 不渲染 |
| 「创建知识库」/「新建」按钮 | `knowledge:create` | 隐藏 |
| 行操作「编辑」/「保存配置」/分段「编辑」 | `knowledge:update` | 隐藏/禁用 |
| 行操作「删除」/删除文档/删除分段 | `knowledge:delete` | 隐藏 |
| 「上传文档」/「重试」按钮 | `knowledge:upload` | 隐藏 |
| 「检索测试」按钮/执行 | `knowledge:test_retrieval` | 隐藏；无权限直达测试页展示无权限状态 |

### 2.3 静态原型设计要点（`docs/ui/v5_kb.html`）

- 列表页：标题「知识库管理」+ 副标题；右上角「创建知识库」；表格列：名称、描述、向量模型、文档数/分段数、状态（ready/indexing/error/empty 徽标）、操作（编辑/删除）。
- 详情页：基础信息卡片 + 分段策略与检索策略配置表单（分段方式、分段大小、重叠、检索策略、top_k、相似度阈值）+「保存配置」按钮。
- 文档表格：文件名、类型、大小、状态（pending/processing/completed/failed）、分段数、字数、上传时间、操作（重试/删除）；顶部「上传文档」按钮。
- 分段表格：序号、内容摘要、字数、Token 数、命中次数、操作（编辑/删除）。
- 检索测试区：查询输入框、策略选择、top_k、相似度阈值、「测试」按钮、结果列表（分数 + 内容）。
- 原型角色切换：`operator`（`knowledge:list`）可见所有只读列表与详情，但创建/编辑/删除/上传/重试/测试/保存配置按钮全部隐藏；`admin` 全部可见。
- 视觉沿用 `v5_kb.html` 现有样式；PC 桌面布局。

---

## 3. 数据库设计（概念模型 + 物理模型）

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class KnowledgeBase {
        +int id
        +str name
        +str description
        +str status
        +int document_count
        +int segment_count
        +str embedding_model
        +str chunk_method
        +int chunk_size
        +int chunk_overlap
        +str retrieval_strategy
        +int top_k
        +float similarity_threshold
        +str created_by
        +list~Document~ documents
    }
    class Document {
        +int id
        +int knowledge_base_id
        +str file_name
        +str file_type
        +str file_size
        +str minio_path
        +str status
        +int segment_count
        +int word_count
        +str uploaded_by
        +datetime processed_at
        +list~Segment~ segments
    }
    class Segment {
        +int id
        +int knowledge_base_id
        +int document_id
        +int position
        +text content
        +int word_count
        +int token_count
        +int hit_count
    }
    KnowledgeBase "1" -- "n" Document : documents
    Document "1" -- "n" Segment : segments
    KnowledgeBase "1" -- "n" Segment : owns
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
    KNOWLEDGE_BASES ||--o{ DOCUMENTS : contains
    DOCUMENTS ||--o{ SEGMENTS : splits_to
    KNOWLEDGE_BASES ||--o{ SEGMENTS : owns
    KNOWLEDGE_BASES {
        bigint id PK
        varchar name
        varchar description
        varchar status
        integer document_count
        integer segment_count
        varchar embedding_model
        varchar chunk_method
        integer chunk_size
        integer chunk_overlap
        varchar retrieval_strategy
        integer top_k
        float similarity_threshold
        varchar created_by
        datetime created_at
        datetime updated_at
    }
    DOCUMENTS {
        bigint id PK
        bigint knowledge_base_id FK
        varchar file_name
        varchar file_type
        varchar file_size
        varchar minio_path
        varchar status
        integer segment_count
        integer word_count
        text error_message
        varchar uploaded_by
        datetime processed_at
        datetime created_at
        datetime updated_at
    }
    SEGMENTS {
        bigint id PK
        bigint knowledge_base_id FK
        bigint document_id FK
        integer position
        text content
        integer word_count
        integer token_count
        integer hit_count
        datetime created_at
        datetime updated_at
    }
```

### 3.3 变更说明

- 无表结构变更、无 Alembic 迁移。
- 外键均 `ON DELETE CASCADE`；`segments.knowledge_base_id` 冗余外键便于按知识库查询。
- 文档原文件存 MinIO（`minio_path`），向量/分段存 `segments`；知识库 `document_count`、`segment_count` 由服务层维护。
- 级联删除依赖外键约束：SQLite 下须先按 `database-plan.md` Task 2 启用 `PRAGMA foreign_keys=ON`。
- 种子知识库（3 个）与文档/分段数据由 `init_data.py` 提供。

---

## 4. 实施任务

### Task 1: 知识库接口挂载权限码

**Files:**
- Modify: `src/modules/knowledge/api.py`
- Test: `test/test_knowledge_permissions.py`

**Interfaces:**
- Consumes: `require_permission(required: str)`（`rbac-plan.md`），返回当前 `User`。
- Produces: 附录 B.8 全部 15 个路由权限挂载；上传接口用 `require_permission("knowledge:upload")` 的返回值记录 `uploaded_by`。

- [ ] Step 1: 编写参数化测试：admin 全部 200；operator 对 5 个只读接口（列表/详情/文档列表/文档分段/分段列表）200，其余写/上传/重试/检索测试接口 403；未登录全部 401。
- [ ] Step 2: 专项测试上传文档：operator 上传返回 403；具备 `knowledge:upload` 的用户上传成功且 `uploaded_by` 为当前用户标识。
- [ ] Step 3: 运行 `pytest test/test_knowledge_permissions.py -q`，预期失败。
- [ ] Step 4: 在 `knowledge/api.py` 按映射表逐个路由注入 `require_permission(...)`，移除上传接口单独的 `get_current_user` 依赖（改用权限依赖返回值）。
- [ ] Step 5: 运行测试，预期通过；提交：`git add src/modules/knowledge/api.py test/test_knowledge_permissions.py && git commit -m "feat: 知识库接口挂载权限校验"`。

### Task 2: 知识库页面权限显隐

**Files:**
- Modify: `app/src/pages/knowledge/List.tsx`、`Create.tsx`、`Detail.tsx`、`Documents.tsx`、`Segments.tsx`、`Test.tsx`
- Test: 手工验收（无前端测试运行器）

**Interfaces:**
- Consumes: `usePermission()` / `<Can code="...">`（`frontend-plan.md`）。
- Produces: 上传/重试/检索测试/编辑/删除/创建按钮按 `knowledge:*` 权限显隐；无权限进入测试页展示无权限状态。

- [ ] Step 1: 按 §2.2 映射表在各页面包裹按钮与操作入口。
- [ ] Step 2: 无 `knowledge:create` 隐藏列表页创建按钮与 `/knowledge/create` 路由守卫。
- [ ] Step 3: 无 `knowledge:test_retrieval` 时测试页禁用执行按钮并提示。
- [ ] Step 4: 运行 `cd app && npm run build && npm run lint`，预期无错误。
- [ ] Step 5: Mock/真实模式以 admin/operator 验收；提交：`git add app/src/pages/knowledge && git commit -m "feat: 知识库页面按权限显示操作按钮"`。

---

## 5. 验收标准

- 知识库模块 15 个接口按附录 B.8 正确返回 401/403/200。
- operator 仅可查看知识库/文档/分段列表与详情；创建/更新/删除/上传/重试/检索测试返回 403。
- 上传文档可正确记录 `uploaded_by`，无重复 token 解析。
- 页面按钮按权限显隐；上传、重试、检索测试等关键操作对 operator 不可见。
