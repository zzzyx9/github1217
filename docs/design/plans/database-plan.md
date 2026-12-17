# 数据库设计计划（概念模型 + 物理模型）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 基于现有 ORM 模型与 PRD V2（RBAC）要求，给出完整的数据库概念模型（类图）、物理模型（ER 图）、表字典与权限种子数据设计，明确本期“无结构变更、仅数据扩充”的边界。

**Architecture:** 前后端分离；后端 Python + FastAPI + SQLAlchemy 2.0 async + Pydantic，数据库开发默认 SQLite（`sqlite+aiosqlite:///./chenguang.db`），可选 MySQL（`docker/docker-compose.yaml`），缓存 Redis/fakeredis，对象存储 MinIO；前端 React PC 不直接访问数据库。

**Tech Stack:** SQLAlchemy 2.0 ORM（`Mapped`/`mapped_column`）、SQLite/MySQL、Alembic（本期不新增迁移）、Pydantic v2。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`

---

## 全局约束

- 本期**不新增表、不修改表结构、不新增 Alembic 迁移**（PRD 6.1/6.2）。
- 所有实体继承 `BaseModel`，统一含 `id`（BIGINT，SQLite 变体 INTEGER 自增）、`created_at`、`updated_at`。
- SQLite 连接默认 `PRAGMA foreign_keys=OFF`：实施时必须在 `src/infra/database.py` 为 SQLite 引擎注册连接事件执行 `PRAGMA foreign_keys=ON`，或在 Service 层使用显式 ORM 级联处理；否则计划中的 `ON DELETE CASCADE/SET NULL` 在本地 SQLite 下不生效。
- `users` 的 `is_superuser` 沿用现有字段；`permissions.code` 唯一约束沿用现有定义。
- 权限码格式 `{模块}:{操作}`；完整清单 58 个（PRD 附录 A），通配码 9 个为可选补充。
- 前端为 React PC Web，无移动端/小程序；数据库设计不涉及多租户或行级权限字段。
- 文档阶段不编写 SQL/迁移脚本/源码。

## Review Focus

- 旧库已存在历史权限码（如 `role:assign`）时重跑 `init_data.py`：不得产生重复行、不得删除自定义数据，并能补齐新权限码。
- 同一用户绑定多个角色且角色间权限重叠时，`/users/me` 权限码必须去重、顺序稳定。
- 删除供应商（`model_providers`）时其下模型级联删除；删除模型时引用它的 Agent 的 `model_id` 置空而非删除 Agent。
- 删除 Agent / Prompt / 知识库时版本、文档、分段随级联删除，不产生孤儿数据。
- SQLite 与 MySQL 下 `BIGINT` 自增主键兼容（SQLite 使用 `Integer` 变体）。
- SQLite 下外键级联/置空是否生效：连接必须启用 `PRAGMA foreign_keys=ON`，并有测试覆盖删除供应商/模型/Prompt/Agent/知识库后的级联结果。

---

## 1. 概念模型（类图）

```mermaid
classDiagram
    class BaseEntity {
        <<abstract>>
        +int id
        +datetime created_at
        +datetime updated_at
    }

    class User {
        +str username
        +str email
        +str hashed_password
        +bool is_active
        +bool is_superuser
        +datetime last_login
        +list~Role~ roles
    }

    class Role {
        +str code
        +str name
        +str description
        +list~Permission~ permissions
    }

    class Permission {
        +str code
        +str name
        +str description
    }

    class ModelProvider {
        +str name
        +str type
        +str status
        +str endpoint
        +str api_key
        +str description
    }

    class LLMModel {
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

    class Prompt {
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
        +int prompt_id
        +str version
        +text content
        +str changelog
        +bool is_current
        +str published_by
        +datetime published_at
    }

    class KnowledgeBase {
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
        +int knowledge_base_id
        +str file_name
        +str file_type
        +str file_size
        +str minio_path
        +str status
        +int segment_count
        +int word_count
        +text error_message
        +str uploaded_by
        +datetime processed_at
        +list~Segment~ segments
    }

    class Segment {
        +int knowledge_base_id
        +int document_id
        +int position
        +text content
        +int word_count
        +int token_count
        +int hit_count
    }

    class Tool {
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
    }

    class Agent {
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
        +int agent_id
        +str version
        +json config
        +str changelog
        +bool is_current
        +str published_by
        +datetime published_at
    }

    BaseEntity <|-- User
    BaseEntity <|-- Role
    BaseEntity <|-- Permission
    BaseEntity <|-- ModelProvider
    BaseEntity <|-- LLMModel
    BaseEntity <|-- Prompt
    BaseEntity <|-- PromptVersion
    BaseEntity <|-- KnowledgeBase
    BaseEntity <|-- Document
    BaseEntity <|-- Segment
    BaseEntity <|-- Tool
    BaseEntity <|-- Agent
    BaseEntity <|-- AgentVersion

    User "n" -- "n" Role : user_roles
    Role "n" -- "n" Permission : role_permissions
    ModelProvider "1" -- "n" LLMModel : provides
    Prompt "1" -- "n" PromptVersion : versions
    KnowledgeBase "1" -- "n" Document : contains
    Document "1" -- "n" Segment : split_into
    KnowledgeBase "1" -- "n" Segment : indexes
    LLMModel "0..1" -- "n" Agent : binds
    Agent "1" -- "n" AgentVersion : versions
```

### 1.1 领域关系说明

| 关系 | 基数 | 说明 |
|------|------|------|
| User ↔ Role | M:N（`user_roles` 复合主键） | 一个用户可有多个角色；删除用户/角色时关联级联删除 |
| Role ↔ Permission | M:N（`role_permissions` 复合主键） | 角色是权限集合；删除任一方时关联级联删除 |
| ModelProvider → LLMModel | 1:N | `models.provider_id` 外键 `ON DELETE CASCADE` |
| LLMModel → Agent | 1:N（可空） | `agents.model_id` 外键 `ON DELETE SET NULL` |
| Prompt → PromptVersion | 1:N | 版本快照，`is_current` 标记当前版本，删除 Prompt 级联删除版本 |
| Agent → AgentVersion | 1:N | 发布快照，`is_current` 标记当前版本，删除 Agent 级联删除版本 |
| KnowledgeBase → Document | 1:N | 删除知识库级联删除文档 |
| Document → Segment | 1:N | 删除文档级联删除分段 |
| KnowledgeBase → Segment | 1:N | 冗余外键便于按知识库查询，删除知识库级联删除分段 |

---

## 2. 物理模型（ER 图）

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned_to
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : granted_via
    MODEL_PROVIDERS ||--o{ MODELS : provides
    PROMPTS ||--o{ PROMPT_VERSIONS : has_versions
    KNOWLEDGE_BASES ||--o{ DOCUMENTS : contains
    DOCUMENTS ||--o{ SEGMENTS : splits_to
    KNOWLEDGE_BASES ||--o{ SEGMENTS : owns
    MODELS |o--o{ AGENTS : binds
    AGENTS ||--o{ AGENT_VERSIONS : has_versions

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
        datetime created_at
        datetime updated_at
    }
    PERMISSIONS {
        bigint id PK
        varchar code UK
        varchar name
        varchar description
        datetime created_at
        datetime updated_at
    }
    USER_ROLES {
        bigint user_id PK,FK
        bigint role_id PK,FK
    }
    ROLE_PERMISSIONS {
        bigint role_id PK,FK
        bigint permission_id PK,FK
    }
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
        datetime created_at
        datetime updated_at
    }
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
```

---

## 3. 物理表字典

> 公共列：所有表均包含 `id BIGINT PK AUTO_INCREMENT`、`created_at DATETIME DEFAULT now()`、`updated_at DATETIME DEFAULT now() ON UPDATE now()`（SQLite 下主键类型使用 `INTEGER` 以支持自增；`updated_at` 由 ORM `onupdate=func.now()` 维护）。下表只列业务列与约束。

> 外键生效前提：SQLite 默认禁用外键约束。实施阶段需在 `src/infra/database.py` 为 SQLite 异步引擎注册 `connect` 事件并执行 `PRAGMA foreign_keys=ON`（MySQL 默认启用），并在数据库集成测试中先断言 `PRAGMA foreign_keys` 返回 1；未启用时所有 `ON DELETE CASCADE/SET NULL` 均不会触发。

### 3.1 RBAC 表

| 表 | 字段 | 类型/长度 | 可空 | 约束/默认 | 说明 |
|----|------|-----------|------|-----------|------|
| `users` | `username` | VARCHAR(50) | 否 | UNIQUE, INDEX | 用户名 |
| | `email` | VARCHAR(100) | 否 | UNIQUE, INDEX | 邮箱 |
| | `hashed_password` | VARCHAR(255) | 否 | — | bcrypt 哈希 |
| | `is_active` | BOOLEAN | 否 | 默认 true | 是否启用 |
| | `is_superuser` | BOOLEAN | 否 | 默认 false | 超管，绕过权限校验 |
| | `last_login` | DATETIME | 是 | — | 最后登录时间 |
| `roles` | `code` | VARCHAR(100) | 否 | UNIQUE | 角色编码（如 `admin`、`operator`） |
| | `name` | VARCHAR(100) | 否 | — | 角色名称 |
| | `description` | VARCHAR(200) | 是 | — | 角色描述 |
| `permissions` | `code` | VARCHAR(100) | 否 | UNIQUE | 权限码 `模块:操作` |
| | `name` | VARCHAR(100) | 否 | — | 权限名称 |
| | `description` | VARCHAR(200) | 是 | — | 权限描述 |
| `user_roles` | `user_id` | BIGINT | 否 | PK, FK → `users.id` ON DELETE CASCADE | 用户 ID |
| | `role_id` | BIGINT | 否 | PK, FK → `roles.id` ON DELETE CASCADE | 角色 ID |
| `role_permissions` | `role_id` | BIGINT | 否 | PK, FK → `roles.id` ON DELETE CASCADE | 角色 ID |
| | `permission_id` | BIGINT | 否 | PK, FK → `permissions.id` ON DELETE CASCADE | 权限 ID |

### 3.2 业务表

| 表 | 关键字段 | 类型/长度 | 约束/默认 | 说明 |
|----|----------|-----------|-----------|------|
| `model_providers` | `name` / `type` / `status` / `endpoint` | VARCHAR(100)/(50)/(50)/(500) | `status` 默认 `disconnected` | 供应商名称、类型、连接状态、端点 |
| | `api_key` | TEXT | 可空 | 密钥（注释要求加密存储） |
| | `description` | VARCHAR(500) | 可空 | 描述 |
| `models` | `name` | VARCHAR(100) | 非空 | 显示名称 |
| | `model_id` | VARCHAR(100) | UNIQUE | 模型标识符 |
| | `provider_id` | BIGINT | FK → `model_providers.id` ON DELETE CASCADE | 所属供应商 |
| | `capabilities` | VARCHAR(500) | 可空 | 逗号分隔能力标签 |
| | `context_length` | INTEGER | 默认 4096 | 上下文窗口 |
| | `status` | VARCHAR(50) | 默认 `available` | available/unavailable/rate_limited |
| | `input_price` / `output_price` | NUMERIC(10,6) | 默认 0 | 每 1K tokens 价格 |
| | `currency` | VARCHAR(10) | 默认 `USD` | 货币 |
| | `is_default` | BOOLEAN | 默认 false | 默认模型 |
| | `description` | TEXT | 可空 | 描述 |
| `prompts` | `name` / `description` | VARCHAR(200)/(500) | 描述可空 | 名称/描述 |
| | `category` | VARCHAR(50) | 默认 `general` | 分类 |
| | `tags` / `variables` | JSON | 可空 | 标签数组/变量定义数组 |
| | `content` | TEXT | 非空 | Prompt 正文 |
| | `version` | VARCHAR(50) | 默认 `v0.1` | 当前版本 |
| | `status` | VARCHAR(50) | 默认 `draft` | draft/published |
| | `created_by` | VARCHAR(100) | 可空 | 创建者 |
| `prompt_versions` | `prompt_id` | BIGINT | FK → `prompts.id` ON DELETE CASCADE | 所属 Prompt |
| | `version` | VARCHAR(50) | 非空 | 版本号 |
| | `content` | TEXT | 非空 | 内容快照 |
| | `changelog` | VARCHAR(500) | 可空 | 变更说明 |
| | `is_current` | BOOLEAN | 默认 false | 当前版本标记 |
| | `published_by` / `published_at` | VARCHAR(100)/DATETIME | 可空 | 发布人/发布时间 |
| `knowledge_bases` | `name` / `description` | VARCHAR(200)/(500) | 描述可空 | 名称/描述 |
| | `status` | VARCHAR(50) | 默认 `empty` | ready/indexing/error/empty |
| | `document_count` / `segment_count` | INTEGER | 默认 0 | 统计计数 |
| | `embedding_model` | VARCHAR(100) | 默认 `text-embedding-ada-002` | 向量模型 |
| | `chunk_method` / `chunk_size` / `chunk_overlap` | VARCHAR(20)/INT/INT | 默认 fixed/500/50 | 分段策略 |
| | `retrieval_strategy` / `top_k` / `similarity_threshold` | VARCHAR(20)/INT/FLOAT | 默认 hybrid/5/0.7 | 检索策略 |
| | `created_by` | VARCHAR(100) | 可空 | 创建者 |
| `documents` | `knowledge_base_id` | BIGINT | FK → `knowledge_bases.id` ON DELETE CASCADE | 所属知识库 |
| | `file_name` / `file_type` / `file_size` | VARCHAR(500)/(50)/(50) | file_size 可空 | 文件信息 |
| | `minio_path` | VARCHAR(1000) | 可空 | MinIO 路径 |
| | `status` | VARCHAR(50) | 默认 `pending` | pending/processing/completed/failed |
| | `segment_count` / `word_count` | INTEGER | 默认 0 | 统计 |
| | `error_message` | TEXT | 可空 | 处理失败信息 |
| | `uploaded_by` / `processed_at` | VARCHAR(100)/DATETIME | 可空 | 上传者/处理时间 |
| `segments` | `knowledge_base_id` | BIGINT | FK → `knowledge_bases.id` ON DELETE CASCADE | 所属知识库 |
| | `document_id` | BIGINT | FK → `documents.id` ON DELETE CASCADE | 所属文档 |
| | `position` | INTEGER | 非空 | 文档内序号 |
| | `content` | TEXT | 非空 | 分段内容 |
| | `word_count` / `token_count` / `hit_count` | INTEGER | 默认 0 | 字数/Token/命中次数 |
| `tools` | `name` | VARCHAR(200) | UNIQUE | 工具名称 |
| | `description` | TEXT | 可空 | 描述 |
| | `type` / `status` | VARCHAR(50) | status 默认 `disabled` | builtin/http_api/custom_function；enabled/disabled/error |
| | `config` / `function_definition` | JSON | 可空 | 配置 / OpenAI Function Calling 定义 |
| | `call_count_7d` / `success_rate` / `avg_latency` | INTEGER/NUMERIC(5,2)/INTEGER | 默认 0 | 统计指标 |
| | `created_by` | VARCHAR(100) | 可空 | 创建者 |
| `agents` | `name` / `description` | VARCHAR(200)/TEXT | 描述可空 | 名称/描述 |
| | `type` | VARCHAR(50) | 非空 | conversation/tool/analysis/creative/workflow |
| | `status` | VARCHAR(50) | 默认 `draft` | active/inactive/error/draft |
| | `model_id` | BIGINT | FK → `models.id` ON DELETE SET NULL，可空 | 关联模型 |
| | `config` | JSON | 可空 | 完整配置 |
| | `success_rate` / `call_count_7d` | NUMERIC(5,2)/INTEGER | 默认 0 | 统计 |
| | `version` | VARCHAR(50) | 默认 `v0.1` | 当前版本 |
| | `created_by` | VARCHAR(100) | 可空 | 创建者 |
| `agent_versions` | `agent_id` | BIGINT | FK → `agents.id` ON DELETE CASCADE | 所属 Agent |
| | `version` | VARCHAR(50) | 非空 | 版本号 |
| | `config` | JSON | 可空 | 配置快照 |
| | `changelog` | VARCHAR(500) | 可空 | 变更说明 |
| | `is_current` | BOOLEAN | 默认 false | 当前版本标记 |
| | `published_by` / `published_at` | VARCHAR(100)/DATETIME | 可空 | 发布人/发布时间 |

### 3.3 非关系型存储键设计

| 存储 | 键格式 | 值 | TTL | 说明 |
|------|--------|----|-----|------|
| Redis/fakeredis | `captcha:{captcha_id}` | 4 位验证码字符串 | 300 秒 | `GET /api/v1/captcha` 生成，登录时校验后删除 |
| MinIO | `{bucket}/{kb_id}/{file_name}`（当前 `minio_path` 存路径） | 文档二进制 | 持久 | 知识库文档原文件 |
| 客户端 | `localStorage.access_token` | JWT 字符串 | 服务端 30 分钟过期 | 前端注入 `Authorization: Bearer` |

---

## 4. 权限码与种子数据设计

### 4.1 权限码清单（58 个 + 9 个可选通配码）

| 模块 | 数量 | 权限码 |
|------|------|--------|
| user | 5 | `user:list`、`user:create`、`user:update`、`user:delete`、`user:assign_roles` |
| role | 5 | `role:list`、`role:create`、`role:update`、`role:delete`、`role:assign_permissions` |
| permission | 4 | `permission:list`、`permission:create`、`permission:update`、`permission:delete` |
| provider | 5 | `provider:list`、`provider:create`、`provider:update`、`provider:delete`、`provider:test_connection` |
| model | 4 | `model:list`、`model:create`、`model:update`、`model:delete` |
| prompt | 6 | `prompt:list`、`prompt:create`、`prompt:update`、`prompt:delete`、`prompt:publish`、`prompt:rollback` |
| knowledge | 6 | `knowledge:list`、`knowledge:create`、`knowledge:update`、`knowledge:delete`、`knowledge:upload`、`knowledge:test_retrieval` |
| tool | 6 | `tool:list`、`tool:create`、`tool:update`、`tool:delete`、`tool:toggle`、`tool:test` |
| agent | 7 | `agent:list`、`agent:create`、`agent:update`、`agent:delete`、`agent:toggle`、`agent:publish`、`agent:rollback` |
| conversation（预留） | 4 | `conversation:list`、`conversation:detail`、`conversation:export`、`conversation:annotate` |
| analytics（预留） | 2 | `analytics:view`、`analytics:export` |
| system（预留） | 4 | `system:api_keys`、`system:audit`、`system:alerts`、`system:settings` |

**可选通配码（9 个，本期一并写入 `PERM_DEFS`，便于管理员一键授模块全量权限）：**

`user:*`、`role:*`、`permission:*`、`provider:*`、`model:*`、`prompt:*`、`knowledge:*`、`tool:*`、`agent:*`

> 说明：PRD 附录 A 的 58 个为必选清单；9 个通配码为附录 A 补充说明中的可选补充。种子合计 67 条权限定义，权限判定时 `module:*` 命中任意 `module:xxx`，但 `/users/me` 原样返回、不展开。

### 4.2 角色与账号种子

| 角色编码 | 名称 | 授权规则 |
|----------|------|----------|
| `admin` | 管理员 | 关联全部 67 条种子权限；演示账号 `admin` / `123456`，`is_superuser=true`，`is_active=true` |
| `operator` | 运营人员 | 仅只读集合 12 个：`user:list`、`role:list`、`permission:list`、`provider:list`、`model:list`、`prompt:list`、`knowledge:list`、`tool:list`、`agent:list`、`conversation:list`、`conversation:detail`、`analytics:view`；演示账号 `operator` / `123456`，`is_superuser=false` |

### 4.3 幂等与增量补齐规则

1. `roles` 按 `code` 查询，不存在则插入；存在则保留其自定义权限关联，仅确保种子角色存在。
2. `permissions` 按 `code` 查询，不存在则插入；存在则保持已有 `name`/`description` 不变（仅补缺，不覆盖管理员自定义文案）。
3. `admin` 角色确保关联全部 67 条权限（按 code 求差集补齐）；`operator` 角色确保关联 12 个只读权限（只做并集补齐，不移除管理员额外授权）。
4. 用户按 `username` 幂等：`admin` 已存在则不要重复创建，不重置密码；新增 `operator` 演示账号，若存在则跳过。
5. 历史权限码（如旧种子中的 `role:assign`）不在新清单内：不删除、不改名；新契约使用 `role:assign_permissions`。可选在种子日志中提示历史码存在。
6. 重跑两次后 `roles`（2 条种子角色）、`permissions`（67 条）、`user_roles`/`role_permissions` 关联数量不应增长；自定义数据不受影响。

---

## 5. 数据模型与接口/前端对应关系

| 数据表 | 主要使用模块 | 权限码前缀 | 前端页面/原型 |
|--------|--------------|-----------|---------------|
| `users`、`user_roles` | user、auth | `user` | 系统管理-用户管理（`v9_system.html`） |
| `roles`、`role_permissions` | role | `role` | 系统管理-角色管理（`v9_system.html`） |
| `permissions` | permission、role | `permission` | 系统管理-权限管理（`v9_system.html`） |
| `model_providers` | provider | `provider` | 模型管理-供应商（`v3_models.html`） |
| `models` | model、agent | `model` | 模型管理（`v3_models.html`） |
| `prompts`、`prompt_versions` | prompt | `prompt` | Prompt 管理（`v4_prompts.html`） |
| `knowledge_bases`、`documents`、`segments` | knowledge | `knowledge` | 知识库（`v5_kb.html`） |
| `tools` | tool | `tool` | 工具管理（`v6_tools.html`） |
| `agents`、`agent_versions` | agent | `agent` | Agent 管理（`v2_agents.html`） |

> 预留模块（conversation、analytics、system 下的 api_keys/audit/alerts/settings）暂无后端表与接口，权限码仅作为前端菜单与权限管理页的元数据存在。

---

## 6. 实施任务

### Task 1: 数据模型文档与评审

**Files:**
- Create: `docs/design/plans/database-plan.md`
- Reference: `src/core/base_model.py`、`src/modules/*/model.py`

**Interfaces:**
- Produces: 概念模型类图、物理 ER 图、表字典、权限与角色种子设计，供各模块计划引用。

- [ ] Step 1: 对照 `src/modules/*/model.py` 核对 15 张表的字段、类型、约束与级联策略，确认文档与代码一致。
- [ ] Step 2: 核对 PRD 附录 A 的 58 个权限码逐项落入 §4.1，确认无遗漏、无拼写差异（尤其 `role:assign_permissions`、`prompt:*`、`knowledge:*`）。
- [ ] Step 3: 确认本期无 DDL 变更结论，检查是否需要更新 `docs/PROJECT_SPEC.md` 的数据模型章节（仅当评审要求时）。
- [ ] Step 4: 提交：`git add docs/design/plans/database-plan.md && git commit -m "docs: 新增数据库设计计划（类图+ER图）"`。

### Task 2: SQLite 外键约束启用验证（后续编码阶段，先于种子任务）

**Files:**
- Modify: `src/infra/database.py`
- Test: `test/test_foreign_keys.py`

**Interfaces:**
- Consumes: SQLAlchemy async engine（`src/infra/database.py`）与各模块模型的外键定义（`ondelete="CASCADE"/"SET NULL"`）。
- Produces: SQLite 连接 `PRAGMA foreign_keys=ON` 生效；MySQL 保持默认开启；级联行为可测试。

- [ ] Step 1: 编写失败测试：连接 SQLite 测试库查询 `PRAGMA foreign_keys` 断言值为 1；删除带子记录的父记录后断言子记录被级联删除/置空。
- [ ] Step 2: 运行 `pytest test/test_foreign_keys.py -q`，预期失败（当前 PRAGMA 返回 0）。
- [ ] Step 3: 在 `src/infra/database.py` 为 SQLite 引擎注册连接事件执行 `PRAGMA foreign_keys=ON`（仅 SQLite 方言生效）；确认现有 SQLite 数据无违反外键的脏数据。
- [ ] Step 4: 运行测试，预期通过；`pytest test/test_foreign_keys.py -q`。
- [ ] Step 5: 提交：`git add src/infra/database.py test/test_foreign_keys.py && git commit -m "fix: SQLite 连接启用外键约束"`。

### Task 3: 权限与角色种子数据实现（后续编码阶段）

**Files:**
- Modify: `init_data.py`
- Test: `test/test_init_data.py`

**Interfaces:**
- Consumes: §4.1 权限码清单、§4.2 角色/账号矩阵、§4.3 幂等规则。
- Produces: `ROLE_DEFS`（admin/operator）、`PERM_DEFS`（67 条）、`ADMIN_CREDENTIALS` 与新增 operator 演示账号；`seed_auth()` 幂等。

- [ ] Step 1: 编写失败测试：空库初始化后 `permissions` 含 67 个 code、`roles` 含 admin/operator、admin 角色权限数=67、operator 权限集合=12 个只读码、admin/operator 账号可登录（operator 非超管）。
- [ ] Step 2: 编写幂等测试：连续调用 `seed_auth` 两次，各表行数与关联数不变、无重复权限码/角色。
- [ ] Step 3: 编写旧库测试：预置旧权限 `role:assign` 与自定义角色/权限，运行 `seed_auth` 后历史与自定义数据保留且新码补齐。
- [ ] Step 4: 运行 `pytest test/test_init_data.py -q`，预期失败；实现 `init_data.py` 增量补齐逻辑后再次运行，预期通过。
- [ ] Step 5: 本地执行 `python init_data.py` 两次并检查数据库计数，确认无重复。
- [ ] Step 6: 提交：`git add init_data.py test/test_init_data.py && git commit -m "feat: 补齐 RBAC 权限与角色种子数据"`。

### Task 4: 迁移与回滚预案

**Files:**
- Create: `docs/design/plans/database-plan.md` 附录（或本节补充）
- Reference: `bootstrap_db.py`

**Interfaces:**
- Produces: 上线前备份、回滚步骤；确认无 Alembic 迁移。

- [ ] Step 1: 上线前备份数据库文件（SQLite 复制 `chenguang.db`；MySQL 使用逻辑备份）。
- [ ] Step 2: 执行 `python init_data.py`，记录新增权限/角色/账号数量。
- [ ] Step 3: 若需回滚：停服后恢复备份；因无结构变更，不需要执行 Alembic downgrade。
- [ ] Step 4: 将执行记录写入发布说明。

---

## 7. 验收标准

- 类图与 ER 图覆盖全部 15 张表，字段与现有 ORM 模型一致（`docs/design/plans/` 评审通过）。
- `permissions` 种子包含 PRD 附录 A 全部 58 个权限码及 9 个可选通配码，无重复。
- `admin` 角色具备全部权限；`operator` 角色仅具备 12 个只读权限码。
- 重跑 `init_data.py` 幂等，旧库增量补齐且不破坏自定义数据（对应 AC-6）。
- 本期无表结构变更、无新增 Alembic 迁移。
- SQLite 本地开发环境 `PRAGMA foreign_keys=ON` 生效，级联删除与 `SET NULL` 行为与 MySQL 一致。
