# 辰光 Agent 平台 · 数据库设计报告

| 项目 | 内容 |
|------|------|
| 文档名称 | 辰光 Agent 平台数据库设计报告 |
| 版本 | V1.0 |
| 日期 | 2026-12-18 |
| 设计依据 | `docs/prd/PROJECT_SPEC_V3.md`、`docs/design/plans/*.md`、`src/modules/*/model.py`、`src/core/base_model.py`、`src/infra/database.py`、`docker/docker-compose.yaml` |
| 目标数据库 | 关系型：MySQL 8.4（开发期 SQLite）；NoSQL：Redis 7 |
| 交付物目录 | `docs/design/db/` |

**交付物清单**

| 文件 | 说明 |
|------|------|
| `script.sql` | MySQL 8.4 建库建表 DDL 脚本（15 张业务表 + `alembic_version`，含索引、外键、注释） |
| `init_data.sql` | 幂等初始化数据脚本（67 条权限、2 角色、演示账号、全部业务演示数据） |
| `conceptual-er.png` / `conceptual-er.html` | 概念设计模型（ER Diagram），PNG 高清图 + 矢量 HTML 源 |
| `physical-er.png` / `physical-er.html` | 物理设计模型（ER Diagram），PNG 高清图 + 矢量 HTML 源 |
| `DATABASE_DESIGN_REPORT.md` | 本报告 |

---

## 1. 设计范围

本期数据库设计覆盖「已实现 + 本期 RBAC 落地」的全部持久化需求，对应代码中的 11 个后端模块（auth/captcha 不单独建表，分别复用 `users` 与 Redis）与 15 张关系表：

- **RBAC 与认证**：`users`、`roles`、`permissions`、`user_roles`、`role_permissions`（本期新增 67 条权限种子，无表结构变更）。
- **模型管理**：`model_providers`、`models`。
- **Prompt 管理**：`prompts`、`prompt_versions`。
- **知识库 RAG**：`knowledge_bases`、`documents`、`segments`。
- **工具管理**：`tools`。
- **Agent 管理**：`agents`、`agent_versions`。
- **迁移记录**：`alembic_version`（框架维护）。
- **NoSQL（Redis）**：验证码键空间 `captcha:{captcha_id}`；其余缓存/限流键为后续模块预留。

**明确不在本期建表范围**：对话日志（conversation）、数据统计（analytics）、API Key、审计日志、告警规则、系统配置、智能助手等规划模块——前端类型与权限码已预留，后端尚未实现表结构，见 §9。

---

## 2. 数据库选型与部署形态

### 2.1 两类数据库分工

| 类别 | 选型 | 当前开发阶段 | 上线阶段 | 职责 |
|------|------|--------------|----------|------|
| 关系型数据库 | **MySQL 8.4** | SQLite（`sqlite+aiosqlite:///./chenguang.db`） | MySQL 8.4（`docker/docker-compose.yaml`，库名 `chenguang`，utf8mb4） | 全部业务实体、RBAC 关系、版本快照、强一致事务数据 |
| NoSQL 数据库 | **Redis 7** | fakeredis（内存实现，接口与 Redis 一致） | Redis 7（`requirepass 123456`，见 compose） | 验证码等短生命周期键值、后续缓存/限流/会话类数据 |
| 对象存储（非数据库，辅助） | MinIO | `docker/docker-compose.yaml` 可选服务 | MinIO | 知识库文档原文件；仅 `documents.minio_path` 存路径引用 |

**选型理由**

- **MySQL**：15 张表存在大量强关系（复合主键关联表、级联删除、版本快照 `is_current` 标记），需要事务与参照完整性；InnoDB 支持行锁、外键 `ON DELETE CASCADE/SET NULL`，utf8mb4 完整支持中文与 emoji；与 SQLAlchemy 2.0 + Alembic 生态成熟。
- **SQLite（开发期）**：零运维、单文件，配合 `bootstrap_db.py` 一键建库；ORM 层通过 `BigInteger().with_variant(Integer, "sqlite")` 屏蔽主键差异，切换 MySQL 只需修改 `DATABASE_URL` 并执行 `script.sql`/`init_data.sql` 或 Alembic。
- **Redis**：验证码天然带 TTL（300 秒），放内存库避免污染关系表；fakeredis 保证本地免 Docker 开发时接口行为一致。

### 2.2 SQLite（开发）与 MySQL（上线）差异对照

| 维度 | SQLite（ORM 自动建表） | MySQL 8.4（`script.sql`） |
|------|------------------------|---------------------------|
| 主键 | `INTEGER PRIMARY KEY`（ROWID 自增） | `BIGINT NOT NULL AUTO_INCREMENT` |
| JSON 列 | 以 TEXT 存储，由 SQLAlchemy JSON 序列化 | 原生 `JSON` 类型 |
| 布尔 | TINYINT / INTEGER 存储 0/1 | `TINYINT(1)`（0/1，默认值见列定义） |
| 日期时间 | `DATETIME DEFAULT CURRENT_TIMESTAMP` | 同左，且 `updated_at` 增加 `ON UPDATE CURRENT_TIMESTAMP` |
| 字符集/排序 | 默认二进制比较（大小写敏感 `=`/`LIKE` 有差异） | `utf8mb4` / `utf8mb4_0900_ai_ci`（大小写不敏感、支持 emoji） |
| 外键 | 默认**禁用**，需连接事件执行 `PRAGMA foreign_keys=ON` | 默认启用 |
| 存储引擎 | 无 | InnoDB，支持事务与外键级联 |
| 迁移 | Alembic 版本 `d858feccac09` | 全新库可先执行 `script.sql`，或 `alembic upgrade head`（二选一，勿混用后重复建表） |

> 重要提示：当前 `src/infra/database.py` 尚未为 SQLite 注册 `PRAGMA foreign_keys=ON`，开发期 `ON DELETE CASCADE/SET NULL` 不会生效；`database-plan.md` Task 2 已列为后续编码任务。

### 2.3 Redis（NoSQL）键空间设计

| 键格式 | 值类型/内容 | TTL | 写入方 / 读取方 | 说明 |
|--------|-------------|-----|-----------------|------|
| `captcha:{captcha_id}` | String，4 位数字验证码 | 300 秒 | `GET /api/v1/captcha` 生成；登录校验时读取并删除 | `captcha_id` 为 UUID；校验通过或失败消费后删除，防重放 |
| （预留）`chenguang:{module}:*` | 视模块而定 | 视业务而定 | 后续模块 | 对话日志、统计缓存、API Key 限流等统一前缀，待模块落地时补充；当前不写入 |

- 当前 Redis 仅承载验证码，无持久化要求；上线 Redis 需开启持久化（AOF/RDB）或接受验证码丢失可重新获取。
- 关系数据库与 Redis 无跨库一致性事务要求：验证码为短生命周期临时数据。

---

## 3. 概念设计模型（ER Diagram）

![概念数据模型 - 辰光Agent平台](conceptual-er.png)

> 高清 PNG：`conceptual-er.png`（5064 × 3480，3× 缩放，居中构图）；矢量源：`conceptual-er.html`。

### 3.1 模型分区

概念模型按业务域分为 4 个区域，共 15 个实体（13 个核心实体 + 2 个 M:N 关联实体 `USER_ROLES`、`ROLE_PERMISSIONS`）：

| 分区 | 实体 | 说明 |
|------|------|------|
| RBAC · ACCESS CONTROL | `User`、`Role`、`Permission`、`USER_ROLES`、`ROLE_PERMISSIONS` | 用户-角色-权限 RBAC 访问控制 |
| MODEL & AGENT | `ModelProvider`、`LLMModel`、`Agent`、`AgentVersion` | 模型供应商/模型、Agent 及其版本快照 |
| KNOWLEDGE RAG | `KnowledgeBase`、`Document`、`Segment` | 知识库-文档-分段三层 RAG 数据 |
| PROMPT & TOOLS | `Prompt`、`PromptVersion`、`Tool` | Prompt 与发布版本快照、工具配置 |

### 3.2 实体关系与基数

| 关系 | 基数 | 外键 | 业务规则 |
|------|------|------|----------|
| `users` ↔ `roles` | M : N | `user_roles(user_id, role_id)` | 一个用户可多角色；复合主键；双侧 `ON DELETE CASCADE` |
| `roles` ↔ `permissions` | M : N | `role_permissions(role_id, permission_id)` | 一个角色可多权限；复合主键；双侧 `ON DELETE CASCADE` |
| `model_providers` → `models` | 1 : N | `models.provider_id` | 删除供应商级联删除其模型 `CASCADE` |
| `models` → `agents` | 1 : N（可选） | `agents.model_id` | 删除模型时 Agent 保留、模型置空 `SET NULL` |
| `prompts` → `prompt_versions` | 1 : N | `prompt_versions.prompt_id` | 删除 Prompt 级联删除版本快照 `CASCADE`；`is_current` 标记当前版本 |
| `agents` → `agent_versions` | 1 : N | `agent_versions.agent_id` | 删除 Agent 级联删除版本快照 `CASCADE`；`is_current` 标记当前版本 |
| `knowledge_bases` → `documents` | 1 : N | `documents.knowledge_base_id` | 删除知识库级联删除文档 `CASCADE` |
| `knowledge_bases` → `segments` | 1 : N | `segments.knowledge_base_id` | 冗余归属方便按库检索；级联删除 `CASCADE` |
| `documents` → `segments` | 1 : N | `segments.document_id` | 删除文档级联删除分段 `CASCADE` |

---

## 4. 物理设计模型（ER Diagram）

![物理数据模型 - 辰光Agent平台](physical-er.png)

> 高清 PNG：`physical-er.png`（6000 × 3792，3× 缩放，居中构图）；矢量源：`physical-er.html`。图中每个实体框展示列名、类型、PK/FK/UQ/NN 标记；列超出展示上限时折叠为 `+ N more columns`，完整列以 `script.sql` 与 §5 表字典为准。

### 4.1 关系型表总览（15 张业务表 + 1 张框架表）

| # | 表名 | 分区 | 主键 | 外键数 | 关键约束 |
|---|------|------|------|--------|----------|
| 1 | `users` | RBAC | `id` | 0 | `ix_users_username`（UNIQUE）、`ix_users_email`（UNIQUE） |
| 2 | `roles` | RBAC | `id` | 0 | `uq_roles_code`（UNIQUE） |
| 3 | `permissions` | RBAC | `id` | 0 | `uq_permissions_code`（UNIQUE） |
| 4 | `user_roles` | RBAC | `(user_id, role_id)` | 2 | 复合 PK，CASCADE ×2 |
| 5 | `role_permissions` | RBAC | `(role_id, permission_id)` | 2 | 复合 PK，CASCADE ×2 |
| 6 | `model_providers` | MODEL & AGENT | `id` | 0 | — |
| 7 | `models` | MODEL & AGENT | `id` | 1 | `uq_models_model_id`（UNIQUE），FK CASCADE |
| 8 | `tools` | MODEL & AGENT | `id` | 0 | `uq_tools_name`（UNIQUE） |
| 9 | `agents` | MODEL & AGENT | `id` | 1 | FK → `models`，SET NULL |
| 10 | `agent_versions` | MODEL & AGENT | `id` | 1 | FK → `agents`，CASCADE |
| 11 | `prompts` | PROMPT | `id` | 0 | — |
| 12 | `prompt_versions` | PROMPT | `id` | 1 | FK → `prompts`，CASCADE |
| 13 | `knowledge_bases` | KNOWLEDGE RAG | `id` | 0 | — |
| 14 | `documents` | KNOWLEDGE RAG | `id` | 1 | FK → `knowledge_bases`，CASCADE |
| 15 | `segments` | KNOWLEDGE RAG | `id` | 2 | FK → `knowledge_bases`（CASCADE）、`documents`（CASCADE） |
| — | `alembic_version` | 框架 | `version_num` | 0 | Alembic 迁移版本表 |

**外键合计 11 条**（CASCADE 10 条、SET NULL 1 条），与物理 ER 图连线一一对应。

### 4.2 公共列约定（所有业务表）

| 列 | 类型（MySQL） | 约束 | 说明 |
|----|---------------|------|------|
| `id` | `BIGINT` | PK, AUTO_INCREMENT | 对应 `BaseModel`：`BigInteger().with_variant(Integer, "sqlite")` |
| `created_at` | `DATETIME` | NOT NULL, DEFAULT CURRENT_TIMESTAMP | 创建时间（`server_default=func.now()`） |
| `updated_at` | `DATETIME` | NOT NULL, DEFAULT CURRENT_TIMESTAMP, ON UPDATE CURRENT_TIMESTAMP | 更新时间（ORM `onupdate=func.now()`） |

关联表 `user_roles`、`role_permissions` 仅含复合主键与外键，无公共时间列。

### 4.3 类型映射策略

| 逻辑类型 | MySQL 物理类型 | 说明 |
|----------|----------------|------|
| ID / 外键 | `BIGINT` | 关联 `BIGINT` 保持同型；SQLite 下为 `INTEGER` 变体 |
| 短文本 | `VARCHAR(n)` | 长度与 ORM `String(n)` 严格一致 |
| 长文本 | `TEXT` | `description`(部分)、`api_key`、`content`、`error_message`、`function_definition` 描述等 |
| JSON 结构 | `JSON` | `prompts.tags`、`prompts.variables`、`tools.config`、`tools.function_definition`、`agents.config`、`agent_versions.config`；SQLite 存 TEXT |
| 布尔 | `TINYINT(1)` | 取值 0/1；与 SQLAlchemy Boolean 兼容 |
| 金额/比率 | `DECIMAL(10,6)` / `DECIMAL(5,2)` | 单价（每 1K tokens）与成功率百分比，避免浮点误差 |
| 阈值 | `FLOAT` | `knowledge_bases.similarity_threshold` 与 ORM `Float` 一致 |
| 时间 | `DATETIME` | 无时区；`last_login`/`published_at`/`processed_at` 可空 |

---

## 5. 物理表字典

> 公共列 `id`、`created_at`、`updated_at` 见 §4.2，下表只列业务列。默认值同时存在于 MySQL DDL（`script.sql`）与 ORM Python 端默认值。

### 5.1 RBAC

#### `users` — 用户表

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `username` | VARCHAR(50) | 否 | — | 用户名，UNIQUE（`ix_users_username`） |
| `email` | VARCHAR(100) | 否 | — | 邮箱，UNIQUE（`ix_users_email`） |
| `hashed_password` | VARCHAR(255) | 否 | — | bcrypt 哈希（示例哈希明文 `123456`） |
| `is_active` | TINYINT(1) | 否 | 1 | 是否启用 |
| `is_superuser` | TINYINT(1) | 否 | 0 | 超级管理员，绕过权限校验 |
| `last_login` | DATETIME | 是 | NULL | 最后登录时间 |

#### `roles` — 角色表

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `code` | VARCHAR(100) | 否 | — | 角色编码，UNIQUE；如 `admin`、`operator` |
| `name` | VARCHAR(100) | 否 | — | 角色名称 |
| `description` | VARCHAR(200) | 是 | NULL | 角色描述 |

#### `permissions` — 权限表

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `code` | VARCHAR(100) | 否 | — | 权限码，UNIQUE；`{模块}:{操作}` 或 `{模块}:*` |
| `name` | VARCHAR(100) | 否 | — | 权限名称 |
| `description` | VARCHAR(200) | 是 | NULL | 权限描述 |

#### `user_roles` — 用户-角色关联

| 列 | 类型 | 约束 |
|----|------|------|
| `user_id` | BIGINT | PK, FK → `users.id` ON DELETE CASCADE |
| `role_id` | BIGINT | PK, FK → `roles.id` ON DELETE CASCADE |

#### `role_permissions` — 角色-权限关联

| 列 | 类型 | 约束 |
|----|------|------|
| `role_id` | BIGINT | PK, FK → `roles.id` ON DELETE CASCADE |
| `permission_id` | BIGINT | PK, FK → `permissions.id` ON DELETE CASCADE |

### 5.2 模型与 Agent

#### `model_providers` — 模型供应商

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `name` | VARCHAR(100) | 否 | — | 供应商名称 |
| `type` | VARCHAR(50) | 否 | — | openai/anthropic/aliyun/azure/local/custom |
| `status` | VARCHAR(50) | 否 | `disconnected` | connected/disconnected/error |
| `endpoint` | VARCHAR(500) | 否 | — | API 端点地址 |
| `api_key` | TEXT | 是 | NULL | API 密钥，生产需加密存储 |
| `description` | VARCHAR(500) | 是 | NULL | 描述 |

#### `models` — 大语言模型

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `name` | VARCHAR(100) | 否 | — | 显示名称 |
| `model_id` | VARCHAR(100) | 否 | — | 模型标识符，UNIQUE（`uq_models_model_id`） |
| `provider_id` | BIGINT | 否 | — | FK → `model_providers.id`，ON DELETE CASCADE |
| `capabilities` | VARCHAR(500) | 是 | NULL | 逗号分隔能力：function_call,vision,streaming |
| `context_length` | INT | 否 | 4096 | 上下文窗口 tokens |
| `status` | VARCHAR(50) | 否 | `available` | available/unavailable/rate_limited |
| `input_price` | DECIMAL(10,6) | 否 | 0 | 每 1K tokens 输入价 |
| `output_price` | DECIMAL(10,6) | 否 | 0 | 每 1K tokens 输出价 |
| `currency` | VARCHAR(10) | 否 | `USD` | 货币 |
| `is_default` | TINYINT(1) | 否 | 0 | 默认模型 |
| `description` | TEXT | 是 | NULL | 描述 |

#### `tools` — 工具表

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `name` | VARCHAR(200) | 否 | — | 工具名称，UNIQUE（`uq_tools_name`） |
| `description` | TEXT | 是 | NULL | 描述 |
| `type` | VARCHAR(50) | 否 | — | builtin/http_api/custom_function |
| `status` | VARCHAR(50) | 否 | `disabled` | enabled/disabled/error |
| `config` | JSON | 是 | NULL | 工具配置（HTTP method/url/headers 或内置参数） |
| `function_definition` | JSON | 是 | NULL | OpenAI Function Calling 定义 |
| `call_count_7d` | INT | 否 | 0 | 近 7 天调用次数 |
| `success_rate` | DECIMAL(5,2) | 否 | 0 | 成功率 % |
| `avg_latency` | INT | 否 | 0 | 平均延迟 ms |
| `created_by` | VARCHAR(100) | 是 | NULL | 创建者 |

#### `agents` — Agent 表

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `name` | VARCHAR(200) | 否 | — | Agent 名称 |
| `description` | TEXT | 是 | NULL | 描述 |
| `type` | VARCHAR(50) | 否 | — | conversation/tool/analysis/creative/workflow |
| `status` | VARCHAR(50) | 否 | `draft` | active/inactive/error/draft |
| `model_id` | BIGINT | 是 | NULL | FK → `models.id`，ON DELETE SET NULL |
| `config` | JSON | 是 | NULL | 完整配置（system_prompt、temperature、max_tokens 等） |
| `success_rate` | DECIMAL(5,2) | 否 | 0 | 成功率 % |
| `call_count_7d` | INT | 否 | 0 | 近 7 天调用次数 |
| `version` | VARCHAR(50) | 否 | `v0.1` | 当前版本号 |
| `created_by` | VARCHAR(100) | 是 | NULL | 创建者 |

#### `agent_versions` — Agent 版本快照

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `agent_id` | BIGINT | 否 | — | FK → `agents.id`，ON DELETE CASCADE |
| `version` | VARCHAR(50) | 否 | — | 版本号（语义化字符串，如 `v1.2`） |
| `config` | JSON | 是 | NULL | 该版本配置快照 |
| `changelog` | VARCHAR(500) | 是 | NULL | 变更说明 |
| `is_current` | TINYINT(1) | 否 | 0 | 是否当前版本 |
| `published_by` | VARCHAR(100) | 是 | NULL | 发布者 |
| `published_at` | DATETIME | 是 | NULL | 发布时间 |

### 5.3 Prompt

#### `prompts` — Prompt 表

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `name` | VARCHAR(200) | 否 | — | 名称 |
| `description` | VARCHAR(500) | 是 | NULL | 描述 |
| `category` | VARCHAR(50) | 否 | `general` | 分类 |
| `tags` | JSON | 是 | NULL | 标签数组 |
| `content` | TEXT | 否 | — | Prompt 正文 |
| `variables` | JSON | 是 | NULL | 变量定义数组（name/description/type/required/default） |
| `version` | VARCHAR(50) | 否 | `v0.1` | 当前版本号 |
| `status` | VARCHAR(50) | 否 | `draft` | draft/published |
| `created_by` | VARCHAR(100) | 是 | NULL | 创建者 |

#### `prompt_versions` — Prompt 版本快照

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `prompt_id` | BIGINT | 否 | — | FK → `prompts.id`，ON DELETE CASCADE |
| `version` | VARCHAR(50) | 否 | — | 版本号 |
| `content` | TEXT | 否 | — | 内容快照 |
| `changelog` | VARCHAR(500) | 是 | NULL | 变更说明 |
| `is_current` | TINYINT(1) | 否 | 0 | 是否当前版本 |
| `published_by` | VARCHAR(100) | 是 | NULL | 发布者 |
| `published_at` | DATETIME | 是 | NULL | 发布时间 |

### 5.4 知识库 RAG

#### `knowledge_bases` — 知识库

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `name` | VARCHAR(200) | 否 | — | 名称 |
| `description` | VARCHAR(500) | 是 | NULL | 描述 |
| `status` | VARCHAR(50) | 否 | `empty` | ready/indexing/error/empty |
| `document_count` | INT | 否 | 0 | 文档数量（冗余统计） |
| `segment_count` | INT | 否 | 0 | 分段数量（冗余统计） |
| `embedding_model` | VARCHAR(100) | 否 | `text-embedding-ada-002` | 向量化模型 |
| `chunk_method` | VARCHAR(20) | 否 | `fixed` | fixed/sentence/paragraph |
| `chunk_size` | INT | 否 | 500 | 分段大小 tokens |
| `chunk_overlap` | INT | 否 | 50 | 重叠 tokens |
| `retrieval_strategy` | VARCHAR(20) | 否 | `hybrid` | vector/fulltext/hybrid |
| `top_k` | INT | 否 | 5 | 返回结果数 |
| `similarity_threshold` | FLOAT | 否 | 0.7 | 相似度阈值 |
| `created_by` | VARCHAR(100) | 是 | NULL | 创建者 |

#### `documents` — 知识库文档

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `knowledge_base_id` | BIGINT | 否 | — | FK → `knowledge_bases.id`，ON DELETE CASCADE |
| `file_name` | VARCHAR(500) | 否 | — | 文件名 |
| `file_type` | VARCHAR(50) | 否 | — | txt/md/pdf/docx/html/csv |
| `file_size` | VARCHAR(50) | 是 | NULL | 文件大小（展示字符串，如 `4.2 KB`） |
| `minio_path` | VARCHAR(1000) | 是 | NULL | MinIO 对象路径 |
| `status` | VARCHAR(50) | 否 | `pending` | pending/processing/completed/failed |
| `segment_count` | INT | 否 | 0 | 分段数 |
| `word_count` | INT | 否 | 0 | 字数 |
| `error_message` | TEXT | 是 | NULL | 失败原因 |
| `uploaded_by` | VARCHAR(100) | 是 | NULL | 上传者 |
| `processed_at` | DATETIME | 是 | NULL | 处理完成时间 |

#### `segments` — 文档分段

| 列 | 类型 | 空 | 默认 | 说明 |
|----|------|----|------|------|
| `knowledge_base_id` | BIGINT | 否 | — | FK → `knowledge_bases.id`，ON DELETE CASCADE |
| `document_id` | BIGINT | 否 | — | FK → `documents.id`，ON DELETE CASCADE |
| `position` | INT | 否 | — | 文档内序号 |
| `content` | TEXT | 否 | — | 分段内容 |
| `word_count` | INT | 否 | 0 | 字数 |
| `token_count` | INT | 否 | 0 | Token 数 |
| `hit_count` | INT | 否 | 0 | 检索命中次数 |

#### `alembic_version` — 迁移版本记录

| 列 | 类型 | 约束 | 说明 |
|----|------|------|------|
| `version_num` | VARCHAR(32) | PK | 当前开发库迁移版本 `d858feccac09`；由 Alembic 维护，`script.sql` 仅建空表 |

---

## 6. 种子数据设计（`init_data.sql`）

### 6.1 权限码清单（67 条 = 58 必选 + 9 可选通配）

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
| system（预留，页面级） | 4 | `system:api_keys`、`system:audit`、`system:alerts`、`system:settings` |
| 通配码（可选） | 9 | `user:*`、`role:*`、`permission:*`、`provider:*`、`model:*`、`prompt:*`、`knowledge:*`、`tool:*`、`agent:*` |

**角色授权**

| 角色 | 名称 | 授权 |
|------|------|------|
| `admin` | 管理员 | 全部 67 条权限 |
| `operator` | 运营人员 | 12 条只读：`user:list`、`role:list`、`permission:list`、`provider:list`、`model:list`、`prompt:list`、`knowledge:list`、`tool:list`、`agent:list`、`conversation:list`、`conversation:detail`、`analytics:view`；不含任何写操作码与 `system:*` 页面码 |

**演示账号（仅开发/演示环境）**

| 用户名 | 密码 | `is_superuser` | 角色 | 邮箱 |
|--------|------|----------------|------|------|
| `admin` | `123456` | 1 | `admin` | `admin@example.com` |
| `zhangsan` | `123456` | 0 | `operator` | `zhangsan@163.com` |

> 两个账号的 bcrypt 哈希已用 bcrypt 校验通过（`$2b$12$...`）。`init_data.sql` 与 `init_data.py` 的账号约定一致，均为演示数据。

### 6.2 演示业务数据

| 表 | 行数 | 内容概要 |
|----|------|----------|
| `permissions` | 67 | 如上清单 |
| `roles` | 2 | admin / operator |
| `users` | 2 | admin / zhangsan |
| `user_roles` | 2 | admin→admin、zhangsan→operator |
| `role_permissions` | 79 | admin 67 + operator 12 |
| `model_providers` | 5 | OpenAI、Anthropic、阿里云通义千问、智谱 AI、DeepSeek（`api_key` 均为 demo 占位串） |
| `models` | 10 | GPT-4o（默认）等 10 个模型 |
| `prompts` | 4 | 智能客服助手、代码审查专家、文案润色助手、多语言翻译 |
| `prompt_versions` | 4 | 每个 Prompt 各 1 个 `v1.0` 当前版本快照 |
| `knowledge_bases` | 3 | 产品帮助中心、公司规章制度、技术知识库（含 ready/indexing 状态示例） |
| `documents` | 4 | 2 个 md 文档 + 1 个 pdf + 1 个 md，关联 MinIO 路径示例 |
| `segments` | 8 | 每文档 2 个分段，含 `hit_count` 统计示例 |
| `tools` | 4 | 天气查询、网络搜索（http_api）、计算器、代码执行器（builtin） |
| `agents` | 4 | 智能客服助手、代码审查助手、营销文案生成器、数据分析助手 |
| `agent_versions` | 4 | 每个 Agent 的当前版本配置快照（v1.2 / v1.0 / v1.1 / v0.1） |

### 6.3 幂等与旧库迁移

- 全部插入使用 `INSERT IGNORE`：重复执行不报错、不覆盖已有角色自定义文案/赋权、不重置已有账号密码。
- `role_permissions` 通过 `code`/`username` 等自然键 SELECT 生成，不硬编码自增 ID，兼容旧库非连续 ID。
- 历史权限码 `role:assign`：新库不再写入，新契约使用 `role:assign_permissions`。旧 SQLite 库升级时的迁移 SQL 已写在 `init_data.sql` 文末注释块中（先迁移角色绑定，再删除旧码）。
- 旧库已有的 9 个通配码保留；新库 `admin` 直接逐项绑定 67 条，不依赖通配码。

---

## 7. 脚本使用说明

### 7.1 全新 MySQL 环境

```bash
# 1) 建库建表（默认数据库 chenguang，utf8mb4）
mysql -u root -p < docs/design/db/script.sql

# 2) 初始化种子数据（幂等，可重复执行）
mysql -u root -p chenguang < docs/design/db/init_data.sql

# 3) 校验（取消 init_data.sql 文末校验 SQL 的注释后执行，预期结果）
#    permissions=67, roles=2, users=2,
#    role_permissions(admin)=67, role_permissions(operator)=12,
#    model_providers=5, models=10, prompts=4, prompt_versions=4,
#    knowledge_bases=3, documents=4, segments=8, tools=4, agents=4, agent_versions=4
```

### 7.2 上线切换（SQLite → MySQL）

1. 设置环境变量 `DATABASE_URL=mysql+aiomysql://user:pass@host:3306/chenguang?charset=utf8mb4`（当前 `src/core/config.py` 为本地 SQLite 硬编码与 `BaseSettings`，上线时同步调整）。
2. 执行 `script.sql` 与 `init_data.sql`（或让 Alembic 以空 `alembic_version` 库执行 `alembic upgrade head` 并写入 `d858feccac09`；**不要与 `script.sql` 混用导致重复建表**）。
3. 如执行了 `script.sql` 而非 Alembic，请将 `d858feccac09` 插入 `alembic_version` 以保持版本基线一致（示例：`INSERT IGNORE INTO alembic_version(version_num) VALUES ('d858feccac09');`）。
4. 确认后端驱动安装 `aiomysql`/`asyncmy`（compose 中 MySQL 8.4 镜像已就绪）。

### 7.3 开发期 SQLite

无需执行本 SQL 脚本：`bootstrap_db.py` 负责建库/迁移/损坏重建，`init_data.py` 负责幂等种子。建议后续在 `src/infra/database.py` 注册 SQLite 连接事件 `PRAGMA foreign_keys=ON`，使外键级联行为与 MySQL 一致。

---

## 8. 完整性、索引与性能设计

### 8.1 唯一约束

| 表 | 唯一键 | 业务含义 |
|----|--------|----------|
| `users` | `ix_users_username`、`ix_users_email` | 登录名/邮箱唯一，均带索引 |
| `roles` | `uq_roles_code` | 角色编码唯一 |
| `permissions` | `uq_permissions_code` | 权限码唯一 |
| `models` | `uq_models_model_id` | 同一模型标识不可重复纳管 |
| `tools` | `uq_tools_name` | 工具名唯一 |
| `user_roles` / `role_permissions` | 复合主键 | 防重复授权 |

### 8.2 外键与删除策略

| 子表.列 | 父表.列 | ON DELETE | 理由 |
|---------|---------|-----------|------|
| `user_roles.user_id` / `.role_id` | `users` / `roles` | CASCADE | 用户或角色删除时清关联 |
| `role_permissions.role_id` / `.permission_id` | `roles` / `permissions` | CASCADE | 角色或权限删除时清关联 |
| `models.provider_id` | `model_providers` | CASCADE | 供应商下线时其模型同步移除 |
| `agents.model_id` | `models` | SET NULL | 模型删除后 Agent 保留，用户重新指定模型 |
| `prompt_versions.prompt_id` | `prompts` | CASCADE | 版本快照随宿主删除 |
| `agent_versions.agent_id` | `agents` | CASCADE | 版本快照随宿主删除 |
| `documents.knowledge_base_id` | `knowledge_bases` | CASCADE | 文档隶属知识库 |
| `segments.knowledge_base_id` / `.document_id` | `knowledge_bases` / `documents` | CASCADE | 分段双重归属，任一上游删除即清理 |

### 8.3 索引策略

- 唯一索引 6 个（见 §8.1），热查询「按用户名/邮箱登录」「按权限码/角色码查询」均命中。
- 外键列显式二级索引（`ix_models_provider_id`、`ix_documents_knowledge_base_id`、`ix_segments_knowledge_base_id`、`ix_segments_document_id`、`ix_prompt_versions_prompt_id`、`ix_agent_versions_agent_id`、`ix_agents_model_id` 及两张关联表反向索引），MySQL 要求外键列有索引并加速父子联查。
- 当前数据量小、查询均走主键/唯一键/外键；暂不引入全文索引与向量索引（RAG 向量检索由外部向量库/内存索引承接，表内仅存分段文本与统计）。

### 8.4 Redis 键设计约束

- 键名统一小写 + 冒号分层；验证码键 `captcha:{captcha_id}` 必须设置 TTL（300s），校验后删除，禁止无 TTL 写入。
- 上线环境的 Redis 必须开启访问认证（compose 已配 `requirepass`），且不存放明文密码或密钥。

---

## 9. 规划模块与预留扩展

以下模块在前端类型与权限码中已存在，但后端尚未实现，本期**不建表**；后续按模块单独立项并新增 Alembic 迁移：

| 模块 | 前端类型 / 权限码 | 建议未来表 | 说明 |
|------|-------------------|-----------|------|
| 对话日志 | `services/types/conversation.ts`；`conversation:*` | `conversations`、`conversation_turns` | 会话、轮次、Trace；可考虑冷热分离归档到对象存储 |
| 数据统计 | `services/types/analytics.ts`、`dashboard.ts`；`analytics:*` | `daily_stats`、`model_cost_records` | 聚合指标与每日成本，可按天分区 |
| 系统管理 | `services/types/system.ts`；`system:api_keys`、`system:audit`、`system:alerts`、`system:settings` | `api_keys`、`audit_logs`、`alert_rules`、`system_settings` | `api_keys` 仅存哈希与前缀；`audit_logs` 只增不删，索引 `(created_at, user_id, action)` |
| 智能助手 | `assistant:*`（预留） | 待立项 | 复用 `require_permission` 与 RBAC 表 |

**扩展原则**：新增业务表继续使用 `BaseModel`（`id`/`created_at`/`updated_at`）+ InnoDB + utf8mb4；强关系用外键 + 明确删除策略；大日志表可考虑按月分区或归档表，避免影响在线事务表。

---

## 10. 安全与规范约定

1. **密码**：仅存 bcrypt 哈希（`hashed_password`），不存明文；演示账号密码 `123456` 仅用于本地初始化。
2. **供应商密钥**：`model_providers.api_key` 字段注释要求加密存储；`init_data.sql` 中 `sk-demo-*` 为占位演示值，上线前应替换或由环境变量/密钥管理注入。
3. **权限判定**：所有权限以服务端 `用户 → 角色 → 权限` 为准，前端显隐不构成安全边界；`is_superuser` 仅服务端数据库判定。
4. **数据库账号**：应用连接使用最小权限账号（仅授予 `chenguang` 库 DML + 必要 DDL 迁移账号分离），禁止应用直接使用 root。
5. **敏感信息**：连接串、Redis 密码、MinIO 凭证通过环境变量注入，不写入 SQL 种子脚本与仓库。

---

## 11. 图形产物说明（ER Diagram）

| 项 | 概念模型 | 物理模型 |
|----|----------|----------|
| 文件 | `conceptual-er.png` + `conceptual-er.html` | `physical-er.png` + `physical-er.html` |
| 分辨率 | 5064 × 3480（3×，约 470 KB） | 6000 × 3792（3×，约 646 KB） |
| 布局 | 4 分区（RBAC / MODEL & AGENT / KNOWLEDGE RAG / PROMPT & TOOLS），画布居中 `.frame` | 4 分区（RBAC / MODEL·AGENT·TOOLS / PROMPT / KNOWLEDGE RAG），画布居中 |
| 实体数 | 15 个实体（13 核心 + 2 个 M:N 关联实体） | 15 张业务表，标注 PK/FK/UQ/NN 与列类型，11 条外键连线及 ON DELETE 动作 |
| 细节模式 | `faithful` 忠实细节（超 9 节点预算，按域分区） | 同左；超长列折叠为 `+ N more columns`，完整列见 `script.sql` |
| 视觉强调 | 1 个焦点实体（Agent）使用珊瑚色强调 | 1 个焦点表（`models`）使用珊瑚色强调 |
| 字体/风格 | 使用 `diagram-design` 技能默认样式皮肤（paper/ink/coral，Instrument Serif + Geist/Geist Mono），未做品牌定制 | 同左 |

**图形校验**：两个 HTML 均通过 `self_check.py`（0 finding）与 `verify_geometry.py`（OK）；PNG 由本机 Chrome CDP 以 3× deviceScaleFactor 导出并确认字体加载完成（geist / geistMono / serif 均 settled）。

**设计取舍**：因实体数超过 `diagram-design` 单图 9 节点建议值，采用 `faithful` 细节级别并按业务域分 4 区，同时保留全部 15 个实体关系；未拆成多张图以保证「概念/物理模型一览」的完整性。PNG 为静态高清导出，如需二次编辑请修改对应 HTML 内联 SVG 后重新导出。

---

## 12. 粗略自审记录

| 检查项 | 结果 |
|--------|------|
| 表数量与 ORM 对齐（15 业务表 + `alembic_version`） | 通过：逐表核对 `src/modules/*/model.py` |
| 列类型/长度/可空/默认值与 ORM 一致 | 通过：对照 `mapped_column` 与 SQLite 实库 DDL |
| 唯一约束（users 双唯一、roles.code、permissions.code、models.model_id、tools.name） | 通过 |
| 外键数量与删除动作（11 条：CASCADE 10 + SET NULL 1） | 通过：与物理 ER 图连线一致 |
| 权限码 58 必选 + 9 通配 = 67，拼写与 PRD 附录 A 一致 | 通过：脚本内断言 67 条并逐项核对 |
| operator 12 条只读权限与 PRD 4.8 一致 | 通过 |
| 演示账号 bcrypt 哈希与 `123456` 匹配 | 通过：bcrypt.checkpw 两条均 True |
| `init_data.sql` 可执行性与幂等性 | 通过：SQLite 内存库冒烟执行，二次执行行数不变（permissions 67、role_permissions 79、users 2） |
| JSON 种子可读性 | 通过：已规范化为 UTF-8 中文 JSON |
| 文档引用文件路径存在（png/html/sql） | 通过 |
| 未触碰 `start.bat`、未执行双智能体审查 | 符合要求 |
