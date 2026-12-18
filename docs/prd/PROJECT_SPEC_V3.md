# 辰光Agent平台 需求规格说明书 V3（全量版）

> 版本：V3.0
> 日期：2026-12-18
> 状态：评审基线
> 文档性质：全量 PRD（整合 V1 项目说明书与 V2 增量 PRD）
> 来源文档：`docs/PROJECT_SPEC.md`（V1）、`docs/prd/PROJECT_SPEC_V2.md`（V2）
> 关联文档：`app/docs/00-架构总览.md` ～ `10-API接口规范.md`、`app/docs/知识库文档管理使用指南.md`

---

## 0. 文档说明

### 0.1 整合原则

1. **现状以当前代码为准**：V1 中「Agent/模型/Prompt/知识库/工具等待实现」的描述已过时；当前 `src/main.py` 已注册全部 11 个业务模块路由，本文件按真实代码状态修正。
2. **需求以 V2 为准并保留编号**：RBAC 部分的 `AUTH-*`、`AUTHZ-*`、`UI-*`、`AC-*` 编号与 V2 保持一致，便于追溯。
3. **一份文档、分层阅读**：第 1、3、4、5 章面向产品/业务/测试读者（第 4 章为 RBAC 核心需求）；第 2、7～9 章及附录面向研发读者。
4. **冲突处理记录**：
   - V1「当前开发状态」与当前代码不符 → 以第 1.3 节状态表为准。
   - V2 AUTH-1 仅列出 `GET /captcha` 为公开接口，但代码实际存在无需登录的 `POST /captcha`（校验验证码）→ 本文件将验证码「获取/验证」整体列为公开接口。
   - V1 第十章示例中 `code: 0` 与后端实际 `code: 200` 不一致 → 本文件统一以 `code: 200` 为准。
   - 本地运行环境以 `src/core/config.py`、`src/infra/redis_cache.py` 为准：默认 SQLite + fakeredis，Docker 下的 MySQL/Redis/MinIO 为可选真实服务。
   - V2 内部 AUTHZ-6（不展开通配码）与 AC-4（「含通配码展开语义正确」）表述冲突 → V3 统一为「后端原样返回权限码，前后端按同一通配匹配规则判定」。
   - V2 G3 / AUTH-2 称 `OAuth2PasswordBearer` 缺 token 默认返回 403，与当前 FastAPI 版本实际返回 401（body 非统一结构）不符 → V3 按实际行为修订。
   - 本文件对 V1 的逐文件变更记录与部分前端实现细节做摘要，完整原文见 `docs/PROJECT_SPEC.md`。

### 0.2 读者指引

| 读者 | 重点关注 |
|------|----------|
| 产品经理 / 业务方 | 第 1 章、第 3 章、第 4 章（尤其 4.9 验收标准） |
| 后端研发 | 第 2、4、5、6、7、8 章，附录 A/B/C |
| 前端研发 | 第 2.4、3、4.4、5、7 章 |
| 测试 | 第 4.9 节验收标准、附录 B 接口映射 |

---

## 1. 背景与目标

### 1.1 产品定位

辰光Agent平台是一个**企业级 AI Agent 管理平台**，提供 Agent 全生命周期管理、知识库（RAG）管理、Prompt 工程、模型与供应商管理、工具编排、对话日志分析、数据统计与系统管理等能力，支撑企业内部统一接入、编排和治理各类大模型与 Agent。

### 1.2 建设背景

平台已完成 Agent、模型、Prompt、知识库、工具、用户/角色/权限等业务功能，前后端均已上线运行（前端全部页面 + Mock/真实 API 双模式，后端 11 个模块 API）。但平台目前**缺少完整的访问控制能力**：

- 登录鉴权机制虽然存在，却几乎没有挂载到业务接口上（仅 `GET /users/me` 与知识库文档上传挂了 `get_current_user`）。
- 「判断某用户能否对某资源做某操作」的授权能力完全缺失，`is_superuser` 字段从未参与判断。

对企业级平台而言，这意味着任何登录用户（甚至未登录请求）都可能访问或修改任意资源，无法支撑多角色协作与分级管理。因此本期核心目标是补齐 **RBAC（基于角色的访问控制）**。

### 1.3 当前开发状态

> 口径：2026-12-18 当前仓库代码（`src/`、`app/`）。

| 层 | 模块 / 能力 | 状态 | 说明 |
|----|-------------|------|------|
| 后端 | 认证 / 验证码 | ✅ 已实现 | 登录、JWT 签发与解析、图形验证码（Redis 5 分钟） |
| 后端 | 用户 / 角色 / 权限 | ✅ 已实现 | 用户查询/创建/删除/分配角色（无更新接口）、角色与权限 CRUD、分页搜索、分配权限 |
| 后端 | 模型供应商 / 模型 | ✅ 已实现 | CRUD、分页；连接测试为模拟实现 |
| 后端 | Prompt | ✅ 已实现 | CRUD、变量、发布、版本列表、回滚 |
| 后端 | 知识库 | ⚠️ 部分实现 | CRUD、配置、MinIO 上传、文档/分段管理已实现；**异步解析分段入库、向量检索、检索测试为 TODO** |
| 后端 | 工具 | ✅ 已实现 | CRUD、启用/禁用；工具测试为模拟实现 |
| 后端 | Agent | ✅ 已实现（管理面） | CRUD、启停、发布、版本列表、回滚；**Agent 对话执行/测试/监控后端未实现** |
| 后端 | 认证落地（全局挂载） | ❌ 待实现 | 仅 `/users/me`、文档上传挂载了 `get_current_user` |
| 后端 | 授权（RBAC 校验） | ❌ 待实现 | 无 `require_permission`，`is_superuser` 未参与判断 |
| 后端 | 对话日志 / 数据统计 / 系统管理扩展 | ❌ 待实现 | 前端页面 + Mock 已就绪（API Key、审计、告警、系统配置） |
| 前端 | 全部页面 UI + Mock 数据 | ✅ 已实现 | 路由、布局、各模块页面齐全 |
| 前端 | 认证对接 + 路由守卫 + Token 注入 | ✅ 已实现 | `client.ts`、`auth.ts`、`AuthGuard.tsx` |
| 前端 | 用户/角色/权限页面对接真实后端 | ✅ 已实现 | 分页搜索、CRUD、分配关系 |
| 前端 | 业务模块页面（Create/Detail/Versions 等）对接新 API 类型 | ✅ 已实现 | snake_case 字段、真实回滚、工具测试 |
| 前端 | 权限控制（菜单/按钮显隐） | ❌ 待实现 | 全量渲染，无 `usePermission` / `<Can>` |
| 前端 | 表单校验（React Hook Form + Zod） | ❌ 待实现 | — |
| 前端 | 图表集成（Recharts） | ❌ 待实现 | — |

### 1.4 本期目标与范围

本期（V3 基线 / RBAC 阶段）目标是在现有基础上**补齐 RBAC**，覆盖两大用例：

1. **认证（Authentication）**：确认「你是谁」——把已有的登录/JWT 能力真正落地到所有受保护接口。
2. **授权（Authorization）**：确认「你能做什么」——按「用户 → 角色 → 权限」链路，用权限码精确控制每个接口的访问。

本期范围内：

1. 认证落地：所有受保护接口统一挂载 `get_current_user`。
2. 授权机制：新增 `require_permission("权限码")` 依赖，按权限码精确校验。
3. 权限码体系：定义完整、规范、可扩展的权限码清单（58 个）。
   - 其中：47 个已有对应接口（待挂载校验），1 个（`user:update`）为前瞻性预留，10 个为预留模块（对话日志 4、数据统计 2、系统管理 4）。
4. 权限下发：`GET /users/me` 返回当前用户权限列表。
5. 前端权限控制：侧边栏菜单 + 页面按钮按权限显隐。
6. 认证/授权错误码规范：401 / 403 语义统一。
7. 初始角色与权限数据：完善 `init_data.py` 种子数据（幂等、可增量补齐）。

### 1.5 非目标（本期明确不做）

- 不做登录方式的扩展（SSO、短信验证码、OAuth2 第三方登录等）。
- 不做数据行级权限（如「只能看自己创建的 Agent」）——本期仅到接口/资源级。
- 不做多租户隔离。
- 不实现「智能助手」（仅在本文件中预留占位章节，见 3.14）。
- 对话日志、数据统计、API Key、审计日志、告警规则、系统配置等**尚未实现后端**的模块，本期仅纳入权限码清单定义，接口落地待对应模块实现时再挂载。

### 1.6 反目标（做了反而算失败）

- 授权逻辑散落在各 Service/API 中手工判断，导致规则不一致、难以审计。
- 只做后端校验、前端照常渲染全部入口，让用户反复撞「无权限」墙。
- 引入新的权限存储模型，破坏现有 `users/roles/permissions` 数据模型。

### 1.7 术语表

| 术语 | 说明 |
|------|------|
| RBAC | 基于角色的访问控制（Role-Based Access Control） |
| 认证 / 授权 | 认证=确认「你是谁」；授权=确认「你能做什么」 |
| 权限码 | 最小授权单位，格式 `{模块}:{操作}`，存于 `permissions.code` |
| 通配码 | `{模块}:*`，表示该模块下所有权限 |
| 超管 | `users.is_superuser = true` 的用户，绕过所有权限校验 |
| RAG | 检索增强生成（Retrieval-Augmented Generation） |
| Embedding | 文本向量化模型，用于知识库检索 |
| 分段（Segment） | 文档切分后的知识片段 |
| 版本快照 | Agent / Prompt 发布时保存的配置与内容副本 |

---

## 2. 总体架构

### 2.1 技术栈

| 层 | 技术 | 版本 / 说明 |
|----|------|-------------|
| 后端框架 | Python + FastAPI（异步） | Python 3.13、FastAPI 0.168 |
| ORM | SQLAlchemy 2.x（异步 typed，依赖 2.1.10） | `asyncmy`（MySQL）/ `aiosqlite`（SQLite） |
| 数据校验 | Pydantic v2 / pydantic-settings | — |
| 数据库（本地默认） | SQLite（`./chenguang.db`） | `src/core/config.py:DATABASE_URL` 硬编码，免 Docker 开发 |
| 数据库（可选） | MySQL 8.4 | 由 `docker/docker-compose.yaml` 提供，切换需改 `DATABASE_URL` |
| 缓存 | Redis / fakeredis | 本地默认 fakeredis 内存实现，接口与 Redis 一致 |
| 对象存储 | MinIO | 知识库文档存储；`docker/` 可选提供真实服务 |
| 数据库迁移 | Alembic | 异步引擎，复用 `settings.DATABASE_URL` |
| 认证 | JWT（HS256，30 分钟）+ bcrypt | PyJWT、bcrypt |
| 验证码 | captcha + Pillow | 4 位随机字符，Redis 存 5 分钟 |
| 日志 | Loguru | 请求日志中间件 |
| 前端框架 | React 19 + TypeScript 5.9 | Vite 7 |
| 前端路由 | React Router v7 | — |
| 前端 UI | Shadcn UI（Radix UI）+ Tailwind CSS v4 | Lucide 图标 |
| 状态管理 | React `useState`（无全局状态库） | — |
| HTTP 客户端 | 原生 `fetch` 封装（`ApiClient`） | Mock/API 双模式切换 |

### 2.2 系统模块地图

| 模块 | 后端 | 前端 | 概述 |
|------|------|------|------|
| 认证 / 验证码 | ✅ 路由未全局挂载 | ✅ | 登录、验证码、JWT；RBAC 见第 4 章 |
| 用户 | ✅ | ✅ 真实对接 | 用户 CRUD、分配角色、`/users/me` |
| 角色 | ✅ | ✅ 真实对接 | 角色 CRUD、分配权限 |
| 权限 | ✅ | ✅ 真实对接 | 权限 CRUD、分页搜索 |
| 模型供应商 | ✅ | ✅ 服务层 | 供应商 CRUD、连接测试（模拟） |
| 模型 | ✅ | ✅ 服务层 | LLM 模型 CRUD、能力/定价/默认模型 |
| Prompt | ✅ | ✅ 服务层 | Prompt CRUD、变量、版本发布/回滚 |
| 知识库 | ⚠️ 部分 | ✅ 服务层 | 知识库/文档/分段管理；解析与检索待实现 |
| 工具 | ✅ | ✅ 服务层 | 工具注册/CRUD、启停、测试（模拟） |
| Agent | ✅ 管理面 | ✅ 服务层 | CRUD、启停、发布、版本、回滚；执行/测试/监控待实现 |
| 对话日志 | ❌ | ✅ Mock | 对话列表/详情、链路追踪、标注、导出 |
| 数据统计 | ❌ | ✅ Mock | 用量、费用、效果评估 |
| 系统管理扩展 | ❌ | ✅ Mock | API Key、审计日志、告警规则、系统配置 |
| 智能助手 | ❌ | ❌ | 占位，后续单独立项 |

### 2.3 目录结构

```
chenguang-agent-platform/
├── .env / .env.example          # 后端环境变量
├── alembic.ini                  # Alembic 配置
├── alembic/                     # 数据库迁移脚本
│   ├── env.py                   # 迁移环境（异步引擎）
│   └── versions/
├── requirements.txt             # Python 依赖
├── bootstrap_db.py              # 建库/迁移/损坏时备份重建
├── init_data.py                 # 演示数据（幂等）
├── start.bat                    # 一键启动（GBK 编码 + CRLF）
├── docker/docker-compose.yaml   # 可选：MySQL/Redis/MinIO
├── src/                         # ===== 后端源码 =====
│   ├── main.py                  # FastAPI 入口：lifespan/CORS/路由/异常
│   ├── core/                    # 核心基础设施
│   │   ├── config.py            # 配置管理（pydantic-settings）
│   │   ├── base_model.py        # ORM 基类（id + created_at + updated_at）
│   │   ├── base_repository.py   # 通用 Repository（CRUD + 分页搜索）
│   │   ├── base_schema.py       # ResponseSchema + PageResult
│   │   ├── deps.py              # get_current_user、PageParams（RBAC 扩展点）
│   │   ├── exceptions.py        # BizException + 全局异常处理器
│   │   └── logger.py            # Loguru 日志
│   ├── infra/                   # 基础设施
│   │   ├── database.py          # 异步引擎 + 会话工厂 + get_db
│   │   ├── redis_cache.py       # Redis/fakeredis 客户端
│   │   └── minio_client.py      # MinIO 上传/删除/桶初始化
│   ├── middlewares/logging.py   # 请求日志中间件
│   ├── modules/                 # ===== 业务模块 =====
│   │   ├── auth/                # 认证
│   │   ├── captcha/             # 验证码
│   │   ├── user/                # 用户
│   │   ├── role/                # 角色
│   │   ├── permission/          # 权限
│   │   ├── provider/            # 模型供应商
│   │   ├── model/               # 模型
│   │   ├── prompt/              # Prompt
│   │   ├── knowledge/           # 知识库
│   │   ├── tool/                # 工具
│   │   └── agent/               # Agent
│   └── utils/
│       ├── jwt_utils.py         # JWT 编解码
│       └── password_utils.py    # bcrypt 密码加密
├── app/                         # ===== 前端源码 =====
│   ├── .env.local               # VITE_USE_MOCK=false, VITE_API_BASE=.../api/v1
│   ├── package.json
│   ├── src/
│   │   ├── main.tsx / App.tsx   # 入口 / 路由
│   │   ├── layouts/DashboardLayout.tsx
│   │   ├── components/          # 通用组件（AuthGuard、Pagination、ui/）
│   │   ├── pages/               # 页面组件（按模块分目录）
│   │   ├── services/            # 数据服务层（Mock/API 切换）
│   │   └── hooks/
│   └── docs/                    # 前端设计文档（各模块详细设计）
└── docs/                        # 项目文档
    ├── PROJECT_SPEC.md          # V1 项目说明书
    ├── prd/PROJECT_SPEC_V2.md   # V2 增量 PRD
    ├── prd/PROJECT_SPEC_V3.md   # 本文件（全量 PRD）
    ├── design/plans/            # 各模块计划书
    └── ui/                      # 原型 HTML
```

### 2.4 前端路由结构（`app/src/App.tsx`）

```
/login                                → Login（独立页面，无侧边栏）
/                                     → AuthGuard → DashboardLayout
  ├── /                               → Dashboard（工作台，登录即可）
  ├── /profile                        → Profile（个人信息）
  ├── /settings                       → Settings（个人设置）
  ├── /agents                         → AgentList
  ├── /agents/create                  → AgentCreate
  ├── /agents/:id                     → AgentDetail
  ├── /agents/:id/edit                → AgentCreate（复用）
  ├── /agents/:id/test                → AgentTest
  ├── /agents/:id/versions            → AgentVersions
  ├── /agents/:id/monitor             → AgentMonitor
  ├── /models                         → ModelList
  ├── /models/create                  → ModelCreate
  ├── /models/:id/edit                → ModelCreate（复用）
  ├── /models/:id/test                → ModelTest
  ├── /models/providers               → ModelProviders
  ├── /prompts                        → PromptList
  ├── /prompts/create                 → PromptCreate
  ├── /prompts/:id/edit               → PromptCreate（复用）
  ├── /prompts/:id/versions           → PromptVersions
  ├── /knowledge                      → KnowledgeList
  ├── /knowledge/create               → KnowledgeCreate
  ├── /knowledge/:id                  → KnowledgeDetail
  ├── /knowledge/:id/documents        → KnowledgeDocuments
  ├── /knowledge/:id/segments         → KnowledgeSegments
  ├── /knowledge/:id/test             → KnowledgeTest
  ├── /tools                          → ToolList
  ├── /tools/create                   → ToolCreate
  ├── /tools/:id                      → ToolDetail
  ├── /conversations                  → ConversationList
  ├── /conversations/:id              → ConversationDetail
  ├── /analytics                      → AnalyticsUsage
  ├── /analytics/costs                → AnalyticsCosts
  ├── /analytics/evaluation           → AnalyticsEvaluation
  ├── /system/users                   → SystemUsers
  ├── /system/roles                   → SystemRoles
  ├── /system/permissions             → SystemPermissions
  ├── /system/api-keys                → SystemApiKeys
  ├── /system/audit                   → SystemAudit
  ├── /system/alerts                  → SystemAlerts
  ├── /system/settings                → SystemSettings
  └── *                               → 页面开发中占位
```

### 2.5 架构分层与请求链路

```
浏览器（React 19 + Vite）
   │  fetch + Authorization: Bearer <JWT>
   ▼
FastAPI（/api/v1，端口 8080）
   │  LoggingMiddleware → CORS → 异常处理器
   ├── API 层（api.py）：路由、参数校验、鉴权依赖
   ├── Service 层（service.py）：业务逻辑、BizException
   ├── Repository 层（repository.py）：BaseRepository[T]
   └── Model 层（model.py）：SQLAlchemy ORM（BaseModel）
        │
        ├── SQLite（本地）/ MySQL（可选）
        ├── Redis / fakeredis（验证码）
        └── MinIO（知识库文档）
```

### 2.6 运行配置

通过 `.env` + `pydantic-settings` 管理，`core/config.py:get_settings()` 为 `lru_cache` 单例：

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `APP_NAME` | `MyApp` | 应用名（`.env` 中为「辰光Agent」） |
| `APP_ENV` / `APP_DEBUG` | `development` / `true` | 环境 / 调试（SQL echo） |
| `DB_HOST/PORT/USER/PASSWORD/NAME` | `127.0.0.1/3306/root//myapp` | MySQL 预留配置；当前 `DATABASE_URL` 属性固定返回 SQLite |
| `REDIS_HOST/PORT/PASSWORD/DB` | `localhost/6379//0` | 预留；当前由 fakeredis 接管 |
| `MINIO_ENDPOINT/ACCESS_KEY/SECRET_KEY/BUCKET/SECURE` | `localhost:9000/minioadmin/minioadmin/knowledge-docs/false` | MinIO 配置 |
| `LOG_LEVEL` / `LOG_DIR` | `DEBUG` / `logs` | 日志 |

前端环境变量：

- `VITE_USE_MOCK`：仅当显式为 `'false'` 时关闭 Mock（`config.ts` 默认 `USE_MOCK = true`）。
- `VITE_API_BASE`：当前 `.env.local` 为 `http://localhost:8080/api/v1`；代码缺省值为 `http://localhost:8080/api`。

---

## 3. 功能需求（业务模块）

> 说明：本章描述已实现与规划中的业务能力需求；RBAC 访问控制需求独立成章（第 4 章），接口与权限码映射见附录 B。

### 3.1 认证与验证码

**目标**：为平台提供账号密码 + 图形验证码的登录能力，签发 JWT 用于后续接口鉴权。

**功能要求**：

- 图形验证码：
  - `GET /api/v1/captcha` 生成 4 位随机字符，返回 `{key, image}`（image 为 base64 图片）。
  - 验证码写入 Redis，键为 `captcha:{uuid}`，5 分钟过期。
  - `POST /api/v1/captcha` 提供验证码校验接口（登录流程内部也会校验）。
- 登录 `POST /api/v1/auth/login`：
  - 请求体 `{username, password, captcha_key, captcha_code}`。
  - 先校验验证码（失败抛业务异常，如 10001 验证码不存在/已过期）。
  - 校验用户存在、启用状态、bcrypt 密码（业务错误码 10002 用户不存在、10003 密码错误、10004 用户已禁用）。
  - 成功后更新 `last_login`，签发 JWT（HS256，30 分钟，`sub=str(user_id)`）。
- 鉴权依赖 `get_current_user`：从 `Authorization: Bearer <token>` 解析 JWT → 查库返回 User（含角色/权限，`lazy="selectin"`）。
- 前端：登录成功存 token；`ApiClient` 自动注入 `Authorization` 头；401 清 token 跳 `/login`；`AuthGuard` 保护所有业务路由。
- **认证落地缺口**（见 4.1）：除 `/users/me` 与文档上传外，受保护接口尚未挂载 `get_current_user`；token 校验失败当前返回 HTTP 200 + body.code=401，缺 token 由 `OAuth2PasswordBearer` 返回 HTTP 401（body 为 `{"detail": ...}` 非统一结构），导致前端 401 跳转逻辑对 token 校验失败场景不生效。

### 3.2 用户管理

**功能要求**：

- 用户列表（`GET /api/v1/users`）、分页搜索（`GET /api/v1/users/search`，支持 `page/page_size/keyword`）。
- 用户详情（`GET /api/v1/users/{id}`，含角色）、创建用户（`POST /api/v1/users`）、删除用户（`DELETE /api/v1/users/{id}`）。当前无用户信息更新接口，`user:update` 权限码为前瞻性预留。
- 查看用户角色（`GET /api/v1/users/{id}/roles`）、分配角色（`PUT /api/v1/users/{id}/roles`，批量覆盖 `role_ids`）。
- 获取当前登录用户（`GET /api/v1/users/me`）——V3 扩展返回 `is_superuser`、`roles`、`permissions`，见 4.3.5（AUTHZ-5）。
- 数据字段：`username`（唯一）、`email`（唯一）、`hashed_password`、`is_active`、`is_superuser`、`last_login`、`roles`（M:N）。
- 前端：`/system/users` 已对接真实后端（分页、搜索、创建、删除、分配角色）。

### 3.3 角色管理

**功能要求**：

- 角色 CRUD（列表、分页搜索、详情、创建、更新、删除）。
- `PUT /api/v1/roles/{id}/permissions` 为角色分配权限（批量覆盖 `permission_ids`）。
- 角色编码 `code` 唯一；字段：`code`、`name`、`description`、`permissions`（M:N）。
- 前端：`/system/roles` 已对接真实后端（分页、搜索、CRUD、分配权限）。

### 3.4 权限管理

**功能要求**：

- 权限 CRUD（列表、分页搜索、详情、创建、更新、删除）。
- 权限编码 `code` 唯一，采用 `{模块}:{操作}` 命名约定；字段：`code`、`name`、`description`。
- 完整权限码清单见附录 A；初始种子数据需幂等补齐（见 4.8 / AC-6）。
- 前端：`/system/permissions` 已对接真实后端（分页、模块分组标签、CRUD）。

### 3.5 模型供应商管理

**功能要求**：

- 供应商 CRUD（列表分页、详情、创建、更新、删除）。
- 类型：`openai` / `anthropic` / `aliyun` / `azure` / `local` / `custom`。
- 字段：`name`、`type`、`status`（connected/disconnected/error）、`endpoint`、`api_key`、`description`。
- 连接测试 `POST /api/v1/providers/{id}/test`：更新状态为 connected/error 并返回 `{success, message, latency_ms}`。
  - 当前实现为模拟结果（TODO：按类型调用真实 SDK/HTTP 探测）。
- 前端：`/models/providers`。

### 3.6 模型管理

**功能要求**：

- 模型 CRUD（列表分页、详情、创建、更新、删除）。
- 字段：`name`、`model_id`、`provider_id`（关联供应商）、`capabilities`（如 `function_call,vision,streaming`）、`context_length`、`status`、`input_price`、`output_price`、`currency`、`is_default`、`description`。
- 支持设置默认模型（全局仅一个推荐默认，见演示数据 GPT-4o）。
- 前端：`/models`、`/models/create`、`/models/:id/test`。

### 3.7 Prompt 管理

**功能要求**：

- Prompt CRUD：名称、描述、分类 `category`、标签 `tags`、正文 `content`、变量 `variables`（`[{name, type, description, default_value, required}]`，前端旧类型为 camelCase `defaultValue`）、状态 `draft/published`、版本号。
- 变量模板语法：`{{变量名}}`。
- 发布（`POST /api/v1/prompts/{id}/publish`）：生成新语义化版本快照 `PromptVersion`，标记 `is_current`，保存 changelog、published_by、published_at。
- 版本列表（`GET /api/v1/prompts/{id}/versions`）与回滚（`POST /api/v1/prompts/{id}/rollback`）：回滚到指定版本并同步当前内容。
- 前端：`/prompts`、`/prompts/create`、`/prompts/:id/versions`，支持创建/编辑/发布/版本查看/回滚。

### 3.8 知识库管理（RAG）

**目标**：提供知识库、文档、分段的端到端管理，并支撑检索测试与 Agent 引用。

**功能要求**：

- 知识库 CRUD：字段含 `name`、`description`、`status`（ready/indexing/error/empty）、`document_count`、`segment_count`、`embedding_model`、分段策略（`chunk_method`: paragraph/fixed/sentence、`chunk_size`、`chunk_overlap`）、检索策略（`retrieval_strategy`: hybrid/vector、`top_k`、`similarity_threshold`）、`created_by`。
- 配置更新 `PUT /api/v1/knowledge-bases/{id}/config`：可编辑分段策略、检索策略、Embedding 模型。
- 文档管理：
  - 上传 `POST /api/v1/knowledge-bases/{kb_id}/documents`（multipart，需登录）：MIME 白名单（PDF/DOC/WORD/TXT/MD/HTML/CSV/XLS/XLSX）；文件上传 MinIO（路径 `kb/{kb_id}/{uuid}.{ext}`），写 `documents` 表 `status=pending`，更新知识库文档计数。
  - 文档列表分页、删除（同时删 MinIO 对象并级联删分段、回写计数）。
  - 重试失败文档 `POST .../documents/{doc_id}/retry`（仅 `failed` 可重试，清空旧分段并重置为 `pending`）。
  - 文档状态：`pending / processing / completed / failed`，字段含 `file_name`、`file_type`、`file_size`、`minio_path`、`segment_count`、`word_count`、`error_message`、`uploaded_by`、`processed_at`。
- 分段管理：按知识库/文档分页查询、编辑内容、删除。
- 检索测试 `POST /api/v1/knowledge-bases/{kb_id}/retrieval-test`：入参查询文本与 top_k 等，返回命中分段列表 `RetrievalTestResult`。
- **当前实现缺口**：
  - 文档上传后触发后台 task 完成解析→分段→向量入库（`TODO` 未实现）。
  - 向量检索（规划 pgvector）与 `retrieval_test` 实际检索逻辑未实现（当前返回 `None`）。
  - 文档处理流程设计见 `app/docs/05-知识库管理.md` 与 `app/docs/知识库文档管理使用指南.md`。
- 前端：`/knowledge`、`/knowledge/create`（左右两栏：基本信息+Embedding / 分段策略+检索策略）、`/knowledge/:id`（文档/概览/配置 Tab + 分段抽屉）、`/knowledge/:id/documents`、`/knowledge/:id/segments`、`/knowledge/:id/test`。

### 3.9 工具管理

**功能要求**：

- 工具注册与 CRUD：名称（唯一）、描述、类型（`builtin` / `http_api` / `custom_function`）、状态（enabled/disabled）、配置 `config`（HTTP 方法/URL/请求头，或函数配置）、`function_definition`（JSON Schema 参数定义）、统计字段 `call_count_7d`、`success_rate`、`avg_latency`、`created_by`。
- 启用/禁用：`POST /api/v1/tools/{id}/enable`、`/disable`。
- 测试：`POST /api/v1/tools/{id}/test`，入参为 JSON 参数对象，返回 `{success, output, error, latency_ms}`。
  - 当前实现为模拟成功（TODO：按类型真实执行 HTTP/自定义函数）。
- 前端：`/tools`、`/tools/create`（自动生成 `function_definition`）、`/tools/:id`（统计展示 + JSON 参数测试）。

### 3.10 Agent 管理

**功能要求**：

- Agent CRUD：字段含 `name`、`description`、`type`（conversation/tool/analysis/creative/workflow）、`status`（active/inactive/error/draft）、`model_id`、`config`、`success_rate`、`call_count_7d`、`version`、`created_by`。
- 配置 `config`：模型参数（`temperature`、`max_tokens`）、`system_prompt`、知识库绑定（`knowledge_base`）、工具列表、欢迎语/建议问题/超时等（前端类型定义）。
- 生命周期状态操作：启动 `POST /agents/{id}/start` → active；停止 `POST /agents/{id}/stop` → inactive。
- 版本管理：
  - 发布 `POST /agents/{id}/publish`：按当前配置生成新版本（语义化版本号，如 `v1.0` → `v1.1`），写入 `AgentVersion` 快照并设为 `is_current`，同步 Agent 当前版本与配置。
  - 版本列表 `GET /agents/{id}/versions`。
  - 回滚 `POST /agents/{id}/rollback`：回滚到指定版本，恢复该版本配置并更新当前版本号。
- 前端：`/agents`、`/agents/create`（创建/编辑复用，回填已有配置）、`/agents/:id`（详情 + 内嵌版本历史）、`/agents/:id/test`、`/agents/:id/versions`（真实回滚）、`/agents/:id/monitor`。
- **当前实现缺口**：Agent 对话执行/测试接口、监控数据后端尚未实现（前端 `AgentTest` / `AgentMonitor` 目前基于服务层 Mock 或占位）。

### 3.11 对话日志（规划，前端 + Mock 已就绪）

**规划功能要求**：

- 对话列表（按 Agent、时间、满意度筛选）与对话详情。
- 对话轮次 `ConversationTurn`：role（user/assistant）、content、`TurnTrace` 链路追踪。
- 链路追踪步骤：`receive / retrieval / tool_call / prompt_build / llm_call / response`，记录 `input_tokens`、`output_tokens`。
- 统计字段：`turnCount`、`totalTokens`、`totalCost`、`satisfaction`。
- 支持标注与导出（权限码 `conversation:list/detail/export/annotate`，本期仅定义权限码）。

### 3.12 数据统计（规划，前端 + Mock 已就绪）

**规划功能要求**：

- 用量统计：总调用量、Token、趋势日数据、Agent 排行。
- 费用分析：按模型/供应商/时间维度的成本分析。
- 效果评估：成功率、满意度、评测指标。
- 支持导出（权限码 `analytics:view/export`，本期仅定义权限码）。

### 3.13 系统管理扩展（规划，前端 + Mock 已就绪）

**规划功能要求**：

- API Key 管理：名称、权限范围、状态、限流、调用次数（权限码 `system:api_keys`）。
- 审计日志：操作人、动作、模块、目标、详情、IP（权限码 `system:audit`）。
- 告警规则：指标/操作符/阈值/持续时长/状态（权限码 `system:alerts`）。
- 系统配置：系统名称、默认模型、默认温度、SMTP 等（权限码 `system:settings`）。

### 3.14 智能助手（占位，后续单独立项）

> 本节为方向性占位，本期**不进入开发范围**，具体需求待后续单独对齐。

- 目标方向：在平台内提供一个对话式智能助手，可基于已发布 Agent / Prompt / 知识库回答用户问题或执行任务。
- 与 RBAC 的关系：智能助手自身也需纳入 RBAC 管控（如「谁可以使用助手」），届时复用本期的 `require_permission` 机制，预留 `assistant:*` 权限码段。
- 后续立项时需另行明确：助手入口形态、底层模型/知识库绑定、流式输出、多轮对话与上下文管理、用量与费用统计等。

---

## 4. RBAC 访问控制需求（本期核心）

### 4.1 现状与差距分析

#### 4.1.1 已具备的能力（复用，不重建）

| 能力 | 现状 | 位置 |
|------|------|------|
| 登录机制 | 验证码 + bcrypt + JWT（30 分钟） | `src/modules/auth/service.py` |
| JWT 解析依赖 | 从 `Authorization: Bearer` 提取 token → 查库返回 User | `src/core/deps.py:get_current_user` |
| RBAC 数据模型 | `users M:N roles M:N permissions` 三表 + 两张关联表 | `src/modules/{user,role,permission}/model.py` |
| 权限种子数据 | 已有部分权限码（含 `agent:*` 通配风格） | `init_data.py` |
| 前端路由守卫 | 未登录跳转 `/login` | `app/src/components/AuthGuard.tsx` |
| 前端 Token 注入 | 自动加 `Authorization` 头、401 跳登录 | `app/src/services/api/client.ts` |
| 前端权限管理页 | 权限/角色/用户 CRUD 页面已存在 | `app/src/pages/system/` |

#### 4.1.2 差距清单

| # | 差距 | 影响 | 归属 |
|---|------|------|------|
| G1 | **认证未挂载**：除 `/users/me` 和知识库文档上传外，用户/角色/权限及所有业务接口都不校验 token | 未登录即可调用任意接口 | 认证 |
| G2 | **授权机制缺失**：无 `require_permission` 依赖，`is_superuser` 字段从未参与判断 | 登录用户可操作任意资源 | 授权 |
| G3 | **认证失败状态码错配**：`get_current_user` 抛 `BizException(401)` → 返回 HTTP 200 + body.code=401；无 token 时框架 `OAuth2PasswordBearer` 返回 HTTP 401，但 body 为 `{"detail": "Not authenticated"}`，与统一 `{code, message, data}` 不一致 | 前端 `res.status===401` 跳登录逻辑对 token 校验失败场景**不生效**；无 token 响应结构不统一 | 认证 |
| G4 | **前端无权限控制**：侧边栏菜单、页面按钮全量渲染，无按权限显隐 | 用户看到无权限入口 | 前端 |
| G5 | **权限码不完整**：现仅有 `user/role/permission` 部分码 + 业务模块 `*` 通配码，无细粒度码 | 无法精确授权到「操作」 | 授权 |

### 4.2 认证（Authentication）

**目标**：让「未登录 / token 无效或过期」的请求无法访问任何受保护资源。

#### 4.2.1 需求条目

- **AUTH-1**：除公开接口外，所有接口必须注入 `Depends(get_current_user)`。公开接口仅限以下范围：
  - 登录：`POST /api/v1/auth/login`
  - 验证码：`GET /api/v1/captcha`（获取）、`POST /api/v1/captcha`（校验）
  - 健康检查：`GET /health`

  > 说明：FastAPI 自动生成的 `/docs`、`/openapi.json` 不属于业务接口；生产环境（`APP_DEBUG=false`）应关闭自动文档（`docs_url=None, redoc_url=None, openapi_url=None`）。
- **AUTH-2**：`get_current_user` 在以下情形统一返回 **HTTP 401**（而非 200 + body.code）：
  - 无 `Authorization` 头 / 非 Bearer token
  - token 无效、被篡改、已过期
  - 用户不存在、账号被禁用

  统一响应体：`{"code": 401, "message": "未登录或 token 已过期", "data": null}`；不区分「用户不存在/账号被禁用」等细节，避免信息泄露。
- **AUTH-3**：认证失败时前端行为不变——清除本地 token 并跳转 `/login`（`client.ts` 已具备该逻辑，本次需保证后端确实返回 HTTP 401 使其生效）。
- **AUTH-4**：`GET /users/me` 保持「登录即可访问」，不要求任何具体权限码。

> 实现提示：统一 401 需同时覆盖两条路径：(1) `get_current_user` 内 token 校验失败/用户异常，改抛自定义 `AuthException`（或 `HTTPException` 并由异常处理器转换）；(2) `OAuth2PasswordBearer` 缺 token/非 Bearer 时框架抛出的 401 `{"detail": ...}`，需通过全局 `HTTPException` 处理器转换为统一 body `{code: 401, message: "未登录或 token 已过期", data: null}`（见 5.1）。

### 4.3 授权（Authorization / RBAC）

#### 4.3.1 概念模型

```
用户 User ──(user_roles)──> 角色 Role ──(role_permissions)──> 权限 Permission(code)
```

- **用户**：登录主体，`is_superuser=true` 时绕过一切权限校验。
- **角色**：权限的集合容器（如 `admin`、`operator`）。
- **权限**：最小授权单位，用字符串编码 `模块:操作` 表示（如 `user:create`）。

#### 4.3.2 授权判定规则

对声明了所需权限码 `required` 的接口，判定顺序：

1. 当前用户 `is_superuser == True` → **放行**。
2. 汇总用户所有角色关联的权限码，得到集合 `S`。
3. 若 `required ∈ S` → **放行**。
4. 若 `S` 中存在 `required` 所属模块的通配码（即 `required = user:create`，`S` 含 `user:*`）→ **放行**。
5. 否则 → **拒绝**，返回 HTTP 403，body 提示「无权限」。

#### 4.3.3 权限码规范

- 格式：`{模块}:{操作}`，全小写，模块与操作均用英文短横线/下划线命名（沿用现有 `模块:操作` 约定）。
- **操作**：标准操作集 `list / create / update / delete` + 模块特有操作（如 `publish`、`rollback`、`toggle`、`test`、`upload`、`assign_roles` 等）。
- **通配码**：`{模块}:*` 表示该模块下所有权限，用于管理员/管理员角色的便捷授权；判定时 `module:*` 命中任意 `module:xxx`。
- **命名唯一性**：权限码在 `permissions.code` 列唯一（已有约束）。
- **命名说明**：`system:api_keys / system:audit / system:alerts / system:settings` 为系统管理模块的页面级权限码（非「动作」语义）；`provider:test_connection` 与 `tool:test` 等操作名按模块语义命名，不做跨模块强制统一。通配码适用于 9 个核心业务模块，`conversation`、`analytics`、`system` 暂不提供通配码。
- 完整清单见 **附录 A**（58 个权限码，按模块分组）。

#### 4.3.4 后端接口契约

- **AUTHZ-1**：新增依赖工厂 `require_permission(required: str) -> Depends`，放于 `src/core/deps.py`，供各模块 `api.py` 在路由上声明，例如：
  ```python
  @router.post("", ...)
  async def create_user(
      data: UserCreate,
      svc: UserService = Depends(get_user_service),
      _: User = Depends(require_permission("user:create")),
  ): ...
  ```
- **AUTHZ-2**：`require_permission` 内部复用 `get_current_user`，避免重复解析 token（建议签名 `require_permission(required)` 内部 `Depends(get_current_user)`）。
- **AUTHZ-3**：授权失败返回 **HTTP 403**，body 结构保持 `{code: 403, message: "无权限", data: null}`。
- **AUTHZ-4**：每个接口与权限码的对应关系见 **附录 B**（接口→权限码映射表）。

#### 4.3.5 权限下发接口

- **AUTHZ-5**：扩展 `GET /api/v1/users/me` 的响应，返回当前用户 + 角色 + **扁平化权限码列表**，供前端渲染。响应示例：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": 1,
    "username": "admin",
    "email": "admin@example.com",
    "is_active": true,
    "is_superuser": true,
    "roles": ["admin"],
    "permissions": ["user:list", "user:create", "agent:list", "agent:create", "..."]
  }
}
```

- **AUTHZ-6**：`permissions` 为去重后的权限码字符串数组，**原样返回**库中角色关联的权限码（如含 `agent:*` 则返回 `agent:*`，不由后端展开成逐项权限）。前端权限判断函数 `hasPermission(required)` 采用与后端一致的判定语义：先看 `is_superuser`，再看 `required` 是否在 `permissions` 中，最后检查 `permissions` 是否含 `{module}:*` 通配码。超管渲染全部菜单/按钮；非超管按判定结果显隐。后端 `require_permission` 亦以同一规则放行，两层判定一致。

### 4.4 前端权限控制

**目标**：后端强制校验（安全兜底）+ 前端按权限显隐（体验），两层都要。

- **UI-1**：登录成功后，前端调用 `GET /users/me` 获取用户信息（含 `roles`、`permissions`、`is_superuser`），存入内存状态（推荐 React Context / 模块级 store），供全局读取。
- **UI-2**：侧边栏菜单（[DashboardLayout.tsx](../../app/src/layouts/DashboardLayout.tsx)）每个菜单项声明所需权限码，无权限的菜单项**不渲染**：

  | 菜单 | 路径 | 所需权限 |
  |------|------|----------|
  | 工作台 | `/` | 登录即可 |
  | Agent 管理 | `/agents` | `agent:list` |
  | 模型管理 | `/models` | `model:list` |
  | Prompt 管理 | `/prompts` | `prompt:list` |
  | 知识库 | `/knowledge` | `knowledge:list` |
  | 工具管理 | `/tools` | `tool:list` |
  | 对话日志 | `/conversations` | `conversation:list` |
  | 数据统计 | `/analytics` | `analytics:view` |
  | 系统管理-用户管理 | `/system/users` | `user:list` |
  | 系统管理-角色管理 | `/system/roles` | `role:list` |
  | 系统管理-权限管理 | `/system/permissions` | `permission:list` |
  | 系统管理-API密钥 | `/system/api-keys` | `system:api_keys` |
  | 系统管理-审计日志 | `/system/audit` | `system:audit` |
  | 系统管理-告警规则 | `/system/alerts` | `system:alerts` |
  | 系统管理-系统配置 | `/system/settings` | `system:settings` |

- **UI-3**：页面内操作按钮按权限显隐/禁用（如「新建用户」需 `user:create`、「删除」需 `user:delete`）。推荐提供 `usePermission()` Hook 与 `<Can code="...">` 组件统一实现。
- **UI-4**：`client.ts` 新增 HTTP 403 处理——弹出「无权限」提示（不跳登录、不清 token），与 401 区分。
- **UI-5**：用户手动输入无权限路由时，页面应提示无权限而非空白（路由守卫叠加权限判断）。
- **UI-6**：子路由/页面级权限继承所属模块的 `list` 权限（如 `/agents/create` 需 `agent:list`，页面内提交按钮另需 `agent:create`；`/system/api-keys` 需 `system:api_keys`）；存在独立详情权限码时以详情码为准（如 `/conversations/:id` 需 `conversation:detail`）。
- **UI-7**：登录后首次进入受保护区域时，需等待 `GET /users/me` 返回后再渲染菜单与路由；加载期间显示加载态，避免菜单闪烁或误判无权限。

### 4.5 接口契约变更

#### 4.5.1 HTTP 状态码约定（统一）

| 场景 | HTTP 状态 | body.code | 前端行为 |
|------|-----------|-----------|----------|
| 未登录 / token 无效或过期 | **401** | 401 | 清 token → 跳 `/login` |
| 已登录但无权限 | **403** | 403 | 提示「无权限」，停留当前页 |
| 其他业务异常 | 200 | 对应业务码 | 展示 message |

> 说明：仅「认证/授权」两类改用真实 HTTP 状态码；其余业务异常保持现有「HTTP 200 + body.code」约定不变，避免破坏现有前端。
>
> 实现提示：FastAPI 原生 `HTTPException` 默认返回 `{"detail": "..."}`，与统一 body `{code, message, data}` 不一致。实现时需自定义异常（如 `AuthException`）或异常处理器，使 401/403 同时满足「真实 HTTP 状态码」+「统一 body 结构」两点。

#### 4.5.2 新增/修改项

| 对象 | 变更类型 | 说明 |
|------|---------|------|
| `GET /api/v1/users/me` | 修改 | 响应体新增 `is_superuser`、`roles`（角色码列表）、`permissions`（权限码列表） |
| `src/core/deps.py` | 新增 | 增加 `require_permission(required)` 依赖工厂 |
| 全部受保护接口 | 修改 | 挂载 `get_current_user`；按附录 B 挂载 `require_permission(...)` |
| `init_data.py` | 修改 | 补齐完整权限码清单；`admin` 角色授全量权限，`operator` 角色授只读权限 |
| `app/src/services/api/client.ts` | 修改 | 增加 403 处理，区分 401/403 |
| 前端状态/组件 | 新增 | `usePermission()`、`<Can>`、用户权限上下文 |

### 4.6 数据模型（RBAC）

- **无表结构变更**，无需新增 Alembic 迁移。
- 复用现有表：

| 表 | 说明 |
|----|------|
| `users` | 已含 `is_superuser`，无需新增字段 |
| `roles` | 无需变更 |
| `permissions` | `code` 唯一约束已存在，仅扩充数据 |
| `user_roles` / `role_permissions` | 无需变更 |

- 仅更新 `init_data.py` 的 `PERM_DEFS` 清单与角色授权逻辑（幂等，重跑需支持增量补齐，见 AC-6）。

### 4.7 非功能需求（RBAC）

- **安全**：
  - 授权判定必须发生在**服务端**，前端显隐仅为体验优化，不能作为安全边界。
  - 权限码校验不得依赖客户端传入的权限信息，一律以服务端「用户→角色→权限」为准。
  - 认证失败不泄露额外敏感信息（统一「未登录或 token 已过期」）。
  - 超管判定基于数据库 `is_superuser`，不可由前端伪造。
- **性能**：
  - 权限校验应利用现有 `lazy="selectin"` 立即加载角色/权限，避免 N+1 查询；单请求权限解析应为 O(角色数 × 权限数)，量级小、无性能风险。
  - 权限码集合可考虑在 `get_current_user` 内一次计算并复用，避免重复查库。
- **兼容性**：
  - 现有未受保护接口逐一补齐认证后，需保证前端各页面正常（登录后带 token 请求）。
  - Mock 模式（`VITE_USE_MOCK=true`）需同步提供权限数据，保证 Mock/真实后端切换一致。

### 4.8 初始角色与权限种子数据

- 角色：

| 角色编码 | 名称 | 授权 |
|----------|------|------|
| `admin` | 管理员 | 附录 A 全部 58 个权限码逐项授予 |
| `operator` | 运营人员 | 仅只读权限（清单见下） |

- `operator` 默认只读权限集合（12 个）：`user:list`、`role:list`、`permission:list`、`provider:list`、`model:list`、`prompt:list`、`knowledge:list`、`tool:list`、`agent:list`、`conversation:list`、`conversation:detail`、`analytics:view`。不包含任何 create/update/delete/publish/rollback/toggle/test/upload/assign/export/annotate 类权限，也不包含 `system:api_keys`、`system:audit`、`system:alerts`、`system:settings` 页面级权限码（系统管理页含写操作入口，默认仅授予 `admin` 或自定义角色）。
- `system:api_keys / system:audit / system:alerts / system:settings` 为页面级权限码（`system` 模块不设通配码，当前仅定义、未挂载接口），仅用于控制只读页面访问；后续系统管理模块落地时，写操作必须新增独立动作权限码（如 `system:api_keys_manage`）或按 HTTP 方法挂载不同权限码，不得复用页面级码执行写操作。
- 通配码（`模块:*`）不计入 58 个权限码，作为可选授权手段供自定义角色使用；`admin` 角色不需要依赖通配码（超管 `is_superuser=true` 亦直接放行）。
- 初始用户：`admin` / `123456`（`is_superuser=true`，绑定 `admin` 角色）。
- `init_data.py` 需幂等：重复执行不产生重复权限/角色/关联；对已有库能增量补齐新增权限码并同步角色授权（AC-6）。
  - 通配码：新库不写入通配码；旧库中已存在的通配码记录予以保留（不删除，兼容既有角色授权），但不计入 58 个必选权限码。新库中 `admin` 不绑定通配码；旧库中 `admin` 已绑定的通配码保留（不影响判定）。`operator` 按新 12 项只读清单补齐（只增不删）。
  - 旧码 `role:assign`（现 `init_data.py` 中）对应新清单的 `role:assign_permissions`：增量补齐时先创建 `role:assign_permissions`，将旧 `role:assign` 的角色绑定迁移到新码，再从权限表移除旧码；新库不再写入 `role:assign`。

### 4.9 验收标准（Acceptance Criteria）

- **AC-1**：未登录访问任意受保护接口（如 `GET /api/v1/agents`）返回 **HTTP 401**；登录后正常返回。
- **AC-2**：`admin`（`is_superuser=true`）可访问所有接口。
- **AC-3**：`operator`（仅只读权限）可访问 `list` 类接口，访问 `create/update/delete` 类接口返回 **HTTP 403** 且提示「无权限」。
- **AC-4**：`GET /users/me` 返回的 `permissions` 与用户实际权限一致（原样返回角色关联的权限码）；当用户拥有 `agent:*` 时，前端 `hasPermission("agent:list")` 与后端 `require_permission("agent:list")` 均判定为放行。
- **AC-5**：前端以 `operator` 登录时，侧边栏只显示有 `list/view` 权限的菜单，页面内创建/删除按钮不可见或禁用；`admin` 登录时全部可见。
- **AC-6**：重跑 `init_data.py` 幂等，不产生重复权限/角色，且能对已有库增量补齐新权限码。
- **AC-7**：无权限请求返回 403 时，前端不跳登录、不清 token、有明确提示。
- **AC-8**：登录/验证码/健康检查公开接口不受影响。
- **AC-9**：Mock 模式与真实后端模式下的权限行为一致。

### 4.10 关键设计决策与备选方案

| 决策点 | 方案 A（选用） | 备选 B | 备选 C | 选择理由 |
|--------|---------------|--------|--------|----------|
| 授权粒度 | 权限码细粒度（`模块:操作`） | 角色级粗粒度 | 两级混合 | 与现有 `permissions` 表、前端权限页一致，最贴合企业级 RBAC |
| 校验实现 | FastAPI 依赖注入 `require_permission` | 全局中间件按 URL 映射 | Service 层手工判断 | 声明式、每接口清晰可见、复用现有 `Depends` 模式 |
| 通配码 | 保留 `模块:*` | 不支持通配 | — | 便于管理员/管理员角色一键授模块全量权限 |
| 认证/授权错误 | 真实 HTTP 401/403 | 沿用 200 + body.code | — | 前端 `client.ts` 已按 `res.status===401` 处理，最小改动即可生效 |
| 权限下发 | 扩展 `GET /users/me` | 新增 `/auth/me` | 登录接口直接返回 | 复用现有接口，语义清晰 |
| 公开接口范围 | 登录 + 验证码（GET/POST）+ 健康检查 | 仅登录 + GET 验证码 | — | `POST /captcha` 需在未登录时可用，V3 补正 V2 遗漏 |

---

## 5. 接口规范

### 5.1 统一响应格式

```json
{
  "code": 200,
  "message": "success",
  "data": { ... }
}
```

- 成功：`code = 200`，`message = "success"`。
- 业务异常：默认 **HTTP 200** + `body.code = 业务错误码` + `data = null`（`BizException`）。
- 认证异常：**HTTP 401** + `body.code = 401`，`message = "未登录或 token 已过期"`。
- 授权异常：**HTTP 403** + `body.code = 403`，`message = "无权限"`。
- 未捕获异常：HTTP 500 + `{code: 500, message: "服务器内部错误", data: null}`。

> 前端 `apiClient` 自动提取 `response.data`；业务错误码（`code !== 200`）抛出 `Error`。

### 5.2 分页规范

请求参数（`PageParams`）：

| 参数 | 类型 | 默认 | 约束 |
|------|------|------|------|
| `page` | int | 1 | ≥ 1 |
| `page_size` | int | 10 | 1～100 |
| `keyword` | string | null | 模糊搜索 |

分页响应 `PageResult<T>`：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [],
    "total": 100,
    "page": 1,
    "page_size": 10
  }
}
```

### 5.3 认证与错误处理

- 请求头：`Authorization: Bearer <token>`。
- Token：JWT HS256，30 分钟过期，payload 含 `sub`（用户 ID 字符串）、`username`、`email`、`exp`、`iat`。
- 前端 `ApiClient`：
  - 从 `localStorage` 读取 token 并自动注入。
  - HTTP 401 → 清除 token → 跳转 `/login`。
  - HTTP 403 → 提示「无权限」，不跳登录、不清 token（V3 新增）。
  - 业务错误码 `code !== 200` → 抛出 `Error(message)`。
- 前端 `tokenStorage`：`set(token)` / `get()` / `remove()`。

### 5.4 已实现接口总览

| 前缀 | 模块 | 路由数 | 关键接口 |
|------|------|--------|---------|
| `/api/v1/auth` | 认证 | 1 | `POST /login` |
| `/api/v1/captcha` | 验证码 | 2 | `GET ""`（获取）、`POST ""`（验证） |
| `/api/v1/users` | 用户 | 8 | CRUD、`/me`、`/search`、`/{id}/roles` |
| `/api/v1/roles` | 角色 | 7 | CRUD、`/search`、`/{id}/permissions` |
| `/api/v1/permissions` | 权限 | 6 | CRUD、`/search` |
| `/api/v1/providers` | 供应商 | 6 | CRUD、`/{id}/test` |
| `/api/v1/models` | 模型 | 5 | CRUD |
| `/api/v1/prompts` | Prompt | 8 | CRUD、publish、versions、rollback |
| `/api/v1/knowledge-bases` | 知识库 | 15 | CRUD、config、documents、segments、retrieval-test |
| `/api/v1/tools` | 工具 | 8 | CRUD、enable、disable、test |
| `/api/v1/agents` | Agent | 10 | CRUD、start、stop、publish、versions、rollback |
| `/health` | 健康检查 | 1 | `GET` → `{"status":"ok"}` |

完整路径与权限码映射见 **附录 B**。

### 5.5 前端数据服务层规范

```
app/src/services/
├── config.ts              # USE_MOCK 开关 + API_BASE
├── <module>.ts            # export const xxxService = USE_MOCK ? mock : api
├── api/
│   ├── client.ts          # ApiClient（façade）+ tokenStorage
│   └── <module>.ts        # 真实 API 实现
├── mock/
│   ├── <module>.ts        # Mock 实现（模拟延迟、内存数据）
│   └── data/              # Mock 静态数据
└── types/                 # 旧版领域类型（业务页面已改用各 API 服务导出类型）
```

- `services/config.ts`：`USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'`。
- 页面统一调用：`await agentService.getAgentList({ page: 1, pageSize: 20 })`。
- 真实后端类型字段采用 snake_case（镜像 Pydantic Schema，如 `model_id`、`call_count_7d`、`success_rate`）。
- 新增服务接口步骤：定义类型 → 实现 Mock → 实现 API → 在 `services/<module>.ts` 做切换导出。

---

## 6. 数据模型

### 6.1 后端 ORM 模型总览

所有模型继承 `BaseModel`（`id` 自增主键、`created_at`、`updated_at`）。

| 表名 | 模型类 | 关键字段 |
|------|--------|---------|
| `users` | `User` | `username`(unique)、`email`(unique)、`hashed_password`、`is_active`、`is_superuser`、`last_login`、`roles`(M:N) |
| `roles` | `Role` | `code`(unique)、`name`、`description`、`permissions`(M:N) |
| `permissions` | `Permission` | `code`(unique)、`name`、`description` |
| `user_roles` | 关联表 | `user_id` + `role_id`（复合主键，级联删除） |
| `role_permissions` | 关联表 | `role_id` + `permission_id`（复合主键，级联删除） |
| `model_providers` | `ModelProvider` | `name`、`type`、`status`、`endpoint`、`api_key`、`description` |
| `models` | `LLMModel` | `name`、`model_id`、`provider_id`(FK)、`capabilities`、`context_length`、`status`、`input_price`、`output_price`、`currency`、`is_default`、`description` |
| `prompts` | `Prompt` | `name`、`description`、`category`、`tags`、`content`、`variables`、`version`、`status`、`created_by`、`versions`(1:N) |
| `prompt_versions` | `PromptVersion` | `prompt_id`(FK)、`version`、`content`、`changelog`、`is_current`、`published_by`、`published_at` |
| `knowledge_bases` | `KnowledgeBase` | `name`、`description`、`status`、`document_count`、`segment_count`、`embedding_model`、`chunk_method`、`chunk_size`、`chunk_overlap`、`retrieval_strategy`、`top_k`、`similarity_threshold`、`created_by` |
| `documents` | `Document` | `knowledge_base_id`(FK)、`file_name`、`file_type`、`file_size`、`minio_path`、`status`、`segment_count`、`word_count`、`error_message`、`uploaded_by`、`processed_at` |
| `segments` | `Segment` | `knowledge_base_id`(FK)、`document_id`(FK)、`position`、`content`、`word_count`、`token_count`、`hit_count` |
| `tools` | `Tool` | `name`(unique)、`description`、`type`、`status`、`config`、`function_definition`、`call_count_7d`、`success_rate`、`avg_latency`、`created_by` |
| `agents` | `Agent` | `name`、`description`、`type`、`status`、`model_id`、`config`、`success_rate`、`call_count_7d`、`version`、`created_by`、`versions`(1:N) |
| `agent_versions` | `AgentVersion` | `agent_id`(FK)、`version`、`config`、`changelog`、`is_current`、`published_by`、`published_at` |

### 6.2 实体关系

```
users ──M:N──> roles ──M:N──> permissions
                 (user_roles)   (role_permissions)

model_providers ──1:N──> models

prompts ──1:N──> prompt_versions

knowledge_bases ──1:N──> documents ──1:N──> segments
        └─────────────1:N───────────────> segments

agents ──1:N──> agent_versions
```

### 6.3 前端领域类型（`services/types/`）

| 文件 | 核心类型 |
|------|---------|
| `common.ts` | `ApiResponse`, `PaginatedResponse`, `PaginationParams` |
| `agent.ts` | `Agent`, `AgentConfig`, `AgentVersion`, `AgentStats` |
| `model.ts` | `Model`, `ModelProvider`, `ModelCapability` |
| `prompt.ts` | `Prompt`, `PromptVariable`, `PromptVersion` |
| `knowledge.ts` | `KnowledgeBase`, `Document`, `Segment`, `RetrievalResult` |
| `tool.ts` | `Tool`, `ToolDetail`, `HttpApiConfig`, `FunctionDefinition` |
| `conversation.ts` | `Conversation`, `ConversationTurn`, `TurnTrace` |
| `analytics.ts` | `AnalyticsOverview`, `DailyStats`, `CostAnalysis`, `Evaluation` |
| `dashboard.ts` | `DashboardStats`, `TrendData`, `AgentRanking`, `Alert` |
| `system.ts` | `User`, `Role`, `Permission`, `ApiKey`, `AuditLog`, `AlertRule`, `SystemSettings` |

> 业务模块页面（Agent/Prompt/Knowledge/Tool 等）已改用各模块 API 服务导出的 snake_case 类型；`services/types/` 保留给旧页面或通用类型使用。

### 6.4 数据库迁移

- Alembic 异步环境：`alembic/env.py` 从 `.env` 读取数据库 URL（复用 `settings.DATABASE_URL`）。
- 常用命令：

```bash
alembic revision --autogenerate -m "描述本次变更"
alembic upgrade head
alembic downgrade -1
```

- 新增业务模型后需在 `alembic/env.py` 中导入，确保 `Base.metadata` 完整。

---

## 7. 非功能需求（平台通用）

### 7.1 安全

- 密码使用 bcrypt 哈希存储，不可逆。
- JWT 放在 `Authorization: Bearer` 头；不在 URL 中传递。
- 验证码存 Redis 并设 5 分钟过期，校验后失效。
- 文件上传校验 MIME 白名单；对象存储使用 UUID 文件名避免路径冲突。
- 授权判定在服务端执行，前端仅做体验优化（详见 4.7）。
- 认证失败统一提示，不泄露额外敏感信息。

### 7.2 性能

- 数据库使用异步 SQLAlchemy，连接池 `pool_size=10`、`max_overflow=20`。
- 列表接口统一分页，`page_size` 上限 100。
- 权限关联使用 `lazy="selectin"` 立即加载，避免 N+1。
- 知识库文档上传使用后台任务异步处理（规划实现）。

### 7.3 兼容性

- 前端可通过 `VITE_USE_MOCK` 在 Mock 与真实后端之间无缝切换，两侧类型与行为保持一致。
- 统一响应体 `{code, message, data}` 不变；仅认证/授权使用真实 HTTP 状态码。
- 本地免 Docker 开发（SQLite + fakeredis）；Docker 下可切换真实 MySQL/Redis/MinIO。

### 7.4 可维护性

- 后端各模块统一五件套（model/schema/repository/service/api），便于扩展与定位。
- 统一 `BizException(code, message)` 与全局异常处理器。
- Loguru 日志 + `LoggingMiddleware` 记录请求耗时。
- 文档分层维护：`docs/` 项目级文档、`app/docs/` 前端设计文档、`docs/prd/` 产品需求文档。

---

## 8. 开发规范与工程约定

### 8.1 后端开发规范

**新增业务模块标准步骤**：

1. 在 `src/modules/` 下创建模块目录
2. 创建 `model.py`（继承 `BaseModel`）
3. 创建 `schema.py`（Pydantic：`XxxCreate`、`XxxUpdate`、`XxxRead`）
4. 创建 `repository.py`（继承 `BaseRepository[Model]`，定义 `SEARCH_FIELDS`）
5. 创建 `service.py`（注入 Repository，实现业务逻辑）
6. 创建 `api.py`（定义路由，通过 `Depends` 注入 Service；按附录 B 挂载 `require_permission`）
7. 在 `src/main.py` 中注册路由：`app.include_router(router, prefix="/api/v1")`
8. 在 `alembic/env.py` 中导入新模型
9. 执行 `alembic revision --autogenerate -m "xxx"` + `alembic upgrade head`
10. 在 `init_data.py` 中按需补充种子数据（保持幂等）

**核心基类**：

- `BaseModel`：`id`（BigInteger 自增）、`created_at`、`updated_at`（数据库自动维护）。
- `BaseRepository[T]`：`get_by_id`、`get_all`、`create`、`update`、`delete`、`delete_by_id`、`get_page(offset, limit, keyword, search_fields)`。
- `ResponseSchema[T]`：`code=200`、`message="success"`、`data`。
- `PageResult[T]`：`items`、`total`、`page`、`page_size`。

**代码风格**：

- 遵循 PEP 8 / PEP 257，必须使用类型提示（Pydantic v2、SQLAlchemy 2.x 类型化）。
- 通过 `Depends` 依赖注入；业务异常使用 `BizException(code, message)`。
- 认证/授权异常需返回真实 HTTP 401/403 + 统一 body 结构。

### 8.2 前端开发规范

**新增页面标准步骤**：

1. 在 `app/src/pages/<module>/` 下创建页面组件（PascalCase 文件名）
2. 在 `index.ts` 中导出
3. 在 `App.tsx` 中添加路由
4. 在 `DashboardLayout.tsx` 中添加导航菜单项（并声明所需权限码）

**新增服务接口标准步骤**：

1. 在 `services/types/<module>.ts` 或 `services/api/<module>.ts` 中定义类型
2. 在 `services/mock/<module>.ts` 中实现 Mock 版本
3. 在 `services/api/<module>.ts` 中实现 API 版本
4. 在 `services/<module>.ts` 中做 Mock/API 切换导出

**代码风格**：

- ESLint 扁平配置（`eslint.config.js`）：`js.configs.recommended`、`tseslint.configs.recommended`、`react-hooks`、`react-refresh`。
- TypeScript 严格模式：`strict`、`noUnusedLocals`、`noUnusedParameters` 均为 true。
- 组件 PascalCase、单文件一组件；服务文件导出单例；API 类型镜像后端 Pydantic Schema。
- 路径别名：`@/` → `app/src/`。

### 8.3 提交与协作规范

- Git 提交为单行中文摘要（如「知识库文件上传完成」「rbac 模块基础功能完成」）。
- 分支命名 `Feat_xxx`；PR 流程：Fork → 功能分支 → 提交 → 创建 PR。
- 所有产物提交前需经 `/review-commit-push` 流程：`ai-review-agent` + `my-review-agent` 并行审查 → 本地提交 → `git push github <分支>`（`origin` 为 Gitee，勿误推）。
- `start.bat` 必须保持 **GBK 编码 + CRLF 换行**。

### 8.4 测试规范

- 后端：pytest + pytest-asyncio，测试位于 `test/`；异步测试需 `@pytest.mark.asyncio`。
- 常用命令：
  - 全量：`pytest`
  - 单测：`pytest test/test_jwt.py::test_encode_jwt`
- 前端：暂未配置测试运行器（Vitest/Jest 尚未引入）。

### 8.5 引导脚本

- `start.bat`：一键启动（前后端 + 数据库）。
- `bootstrap_db.py`：建库/迁移，数据库文件损坏时备份重建。
- `init_data.py`：演示数据初始化（幂等），包含用户/角色/权限、供应商/模型、Prompt、知识库、工具、Agent；演示账号 `admin` / `123456`。

---

## 9. 环境搭建与运行

### 9.1 后端

```bash
# 1. 创建 Python 环境
conda create -n chenguang python=3.13
conda activate chenguang

# 2. 安装依赖
pip install -r requirements.txt

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env（本地默认 SQLite + fakeredis，无需 Docker；MinIO 需可用）

# 4. 初始化数据
python init_data.py

# 5. 启动
uvicorn src.main:app --port 8080 --reload
```

可选真实基础设施：

```bash
docker compose -f docker/docker-compose.yaml up -d
```

### 9.2 前端

```bash
cd app
npm install
npm run dev          # 本机执行策略禁 npm.ps1 时用 npm.cmd run dev

# 连接真实后端（app/.env.local 已配置）
# VITE_USE_MOCK=false
# VITE_API_BASE=http://localhost:8080/api/v1
```

常用脚本：`npm run build`（tsc + vite build）、`npm run lint`、`npm run preview`。

### 9.3 健康检查

- 后端：`GET http://localhost:8080/health` → `{"status":"ok"}`
- 前端：浏览器访问 `http://localhost:5173`

---

## 10. 实现缺口与后续规划

> 以下为当前代码尚未完成或仅模拟实现的部分，作为后续迭代输入（不改变本期 RBAC 范围）。

### 10.1 后端缺口

| 优先级 | 缺口 | 说明 |
|--------|------|------|
| P0 | RBAC 认证落地 + 授权校验 | 本期核心（第 4 章） |
| P0 | 知识库文档后台处理 | 上传后解析 → 分段 → 向量入库（`TODO`） |
| P0 | 知识库检索测试 | `retrieval_test` 当前返回 `None`，需接入向量检索（pgvector） |
| P1 | 供应商连接测试 | 当前为模拟结果，需按类型调用真实 SDK/HTTP |
| P1 | 工具执行测试 | 当前为模拟成功，需按类型执行 HTTP/自定义函数 |
| P1 | 对话日志模块 | 列表/详情/链路追踪/标注/导出 |
| P1 | 数据统计模块 | 用量/费用/效果评估 |
| P1 | 系统管理扩展 | API Key、审计日志、告警规则、系统配置 |
| P2 | Agent 对话执行/测试/监控 | 前端有页面，后端接口缺失 |
| P2 | 数据库配置可切换 | `DATABASE_URL` 当前固定 SQLite，需支持 MySQL 切换 |

### 10.2 前端缺口

| 优先级 | 缺口 | 说明 |
|--------|------|------|
| P0 | 权限控制 | `usePermission`、`<Can>`、菜单/按钮显隐、403 提示、无权限路由页 |
| P1 | 表单校验 | 集成 React Hook Form + Zod |
| P1 | 图表集成 | 集成 Recharts 展示趋势图 |
| P2 | 前端测试 | 引入 Vitest/Jest |

---

## 附录 A：权限码完整清单（58 个）

> 命名约定：`{模块}:{操作}`。含 `*` 通配码表示该模块全量权限。

| 模块 | 权限码 |
|------|--------|
| 用户 user | `user:list`、`user:create`、`user:update`、`user:delete`、`user:assign_roles` |
| 角色 role | `role:list`、`role:create`、`role:update`、`role:delete`、`role:assign_permissions` |
| 权限 permission | `permission:list`、`permission:create`、`permission:update`、`permission:delete` |
| 供应商 provider | `provider:list`、`provider:create`、`provider:update`、`provider:delete`、`provider:test_connection` |
| 模型 model | `model:list`、`model:create`、`model:update`、`model:delete` |
| Prompt | `prompt:list`、`prompt:create`、`prompt:update`、`prompt:delete`、`prompt:publish`、`prompt:rollback` |
| 知识库 knowledge | `knowledge:list`、`knowledge:create`、`knowledge:update`、`knowledge:delete`、`knowledge:upload`、`knowledge:test_retrieval` |
| 工具 tool | `tool:list`、`tool:create`、`tool:update`、`tool:delete`、`tool:toggle`、`tool:test` |
| Agent | `agent:list`、`agent:create`、`agent:update`、`agent:delete`、`agent:toggle`、`agent:publish`、`agent:rollback` |
| 对话日志 conversation（预留） | `conversation:list`、`conversation:detail`、`conversation:export`、`conversation:annotate` |
| 数据统计 analytics（预留） | `analytics:view`、`analytics:export` |
| 系统管理 system（预留） | `system:api_keys`、`system:audit`、`system:alerts`、`system:settings` |

> 「预留」模块指前端页面已存在、后端尚未实现，权限码本次仅定义，待模块落地时再挂载校验。

**通配码补充**（便于管理员一键授权）：`user:*`、`role:*`、`permission:*`、`provider:*`、`model:*`、`prompt:*`、`knowledge:*`、`tool:*`、`agent:*`。

**后续预留**：智能助手 `assistant:*`（待智能助手立项时补充清单）。

---

## 附录 B：接口 → 权限码映射表

> 说明：本表为「当前已实现接口」的权限码挂载映射。附录 A 中个别权限码（如 `user:update`）目前暂无对应接口，属前瞻性预留，待对应能力落地后再挂载，不影响本期交付。

### B.1 认证 / 验证码（公开，无需鉴权）

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/auth/login` | 公开 |
| GET | `/api/v1/captcha` | 公开 |
| POST | `/api/v1/captcha` | 公开（校验验证码，V3 补正） |
| GET | `/health` | 公开 |

### B.2 用户 user

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/users` | `user:create` |
| GET | `/api/v1/users/search` | `user:list` |
| GET | `/api/v1/users` | `user:list` |
| GET | `/api/v1/users/me` | 登录即可 |
| GET | `/api/v1/users/{id}` | `user:list` |
| GET | `/api/v1/users/{id}/roles` | `user:list` |
| PUT | `/api/v1/users/{id}/roles` | `user:assign_roles` |
| DELETE | `/api/v1/users/{id}` | `user:delete` |

### B.3 角色 role

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/roles` | `role:create` |
| GET | `/api/v1/roles/search` | `role:list` |
| GET | `/api/v1/roles` | `role:list` |
| GET | `/api/v1/roles/{id}` | `role:list` |
| PUT | `/api/v1/roles/{id}` | `role:update` |
| PUT | `/api/v1/roles/{id}/permissions` | `role:assign_permissions` |
| DELETE | `/api/v1/roles/{id}` | `role:delete` |

### B.4 权限 permission

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/permissions` | `permission:create` |
| GET | `/api/v1/permissions/search` | `permission:list` |
| GET | `/api/v1/permissions` | `permission:list` |
| GET | `/api/v1/permissions/{id}` | `permission:list` |
| PUT | `/api/v1/permissions/{id}` | `permission:update` |
| DELETE | `/api/v1/permissions/{id}` | `permission:delete` |

### B.5 供应商 provider

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/providers` | `provider:create` |
| GET | `/api/v1/providers` | `provider:list` |
| GET | `/api/v1/providers/{id}` | `provider:list` |
| PUT | `/api/v1/providers/{id}` | `provider:update` |
| DELETE | `/api/v1/providers/{id}` | `provider:delete` |
| POST | `/api/v1/providers/{id}/test` | `provider:test_connection` |

### B.6 模型 model

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/models` | `model:create` |
| GET | `/api/v1/models` | `model:list` |
| GET | `/api/v1/models/{id}` | `model:list` |
| PUT | `/api/v1/models/{id}` | `model:update` |
| DELETE | `/api/v1/models/{id}` | `model:delete` |

### B.7 Prompt

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/prompts` | `prompt:create` |
| GET | `/api/v1/prompts` | `prompt:list` |
| GET | `/api/v1/prompts/{id}` | `prompt:list` |
| PUT | `/api/v1/prompts/{id}` | `prompt:update` |
| DELETE | `/api/v1/prompts/{id}` | `prompt:delete` |
| POST | `/api/v1/prompts/{id}/publish` | `prompt:publish` |
| GET | `/api/v1/prompts/{id}/versions` | `prompt:list` |
| POST | `/api/v1/prompts/{id}/rollback` | `prompt:rollback` |

### B.8 知识库 knowledge

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/knowledge-bases` | `knowledge:create` |
| GET | `/api/v1/knowledge-bases` | `knowledge:list` |
| GET | `/api/v1/knowledge-bases/{kb_id}` | `knowledge:list` |
| PUT | `/api/v1/knowledge-bases/{kb_id}` | `knowledge:update` |
| PUT | `/api/v1/knowledge-bases/{kb_id}/config` | `knowledge:update` |
| DELETE | `/api/v1/knowledge-bases/{kb_id}` | `knowledge:delete` |
| POST | `/api/v1/knowledge-bases/{kb_id}/documents` | `knowledge:upload` |
| GET | `/api/v1/knowledge-bases/{kb_id}/documents` | `knowledge:list` |
| DELETE | `/api/v1/knowledge-bases/{kb_id}/documents/{doc_id}` | `knowledge:delete` |
| POST | `/api/v1/knowledge-bases/{kb_id}/documents/{doc_id}/retry` | `knowledge:upload` |
| GET | `/api/v1/knowledge-bases/{kb_id}/documents/{doc_id}/segments` | `knowledge:list` |
| GET | `/api/v1/knowledge-bases/{kb_id}/segments` | `knowledge:list` |
| PUT | `/api/v1/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:update` |
| DELETE | `/api/v1/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:delete` |
| POST | `/api/v1/knowledge-bases/{kb_id}/retrieval-test` | `knowledge:test_retrieval` |

### B.9 工具 tool

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/tools` | `tool:create` |
| GET | `/api/v1/tools` | `tool:list` |
| GET | `/api/v1/tools/{id}` | `tool:list` |
| PUT | `/api/v1/tools/{id}` | `tool:update` |
| DELETE | `/api/v1/tools/{id}` | `tool:delete` |
| POST | `/api/v1/tools/{id}/enable` | `tool:toggle` |
| POST | `/api/v1/tools/{id}/disable` | `tool:toggle` |
| POST | `/api/v1/tools/{id}/test` | `tool:test` |

### B.10 Agent

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/agents` | `agent:create` |
| GET | `/api/v1/agents` | `agent:list` |
| GET | `/api/v1/agents/{id}` | `agent:list` |
| PUT | `/api/v1/agents/{id}` | `agent:update` |
| DELETE | `/api/v1/agents/{id}` | `agent:delete` |
| POST | `/api/v1/agents/{id}/start` | `agent:toggle` |
| POST | `/api/v1/agents/{id}/stop` | `agent:toggle` |
| POST | `/api/v1/agents/{id}/publish` | `agent:publish` |
| GET | `/api/v1/agents/{id}/versions` | `agent:list` |
| POST | `/api/v1/agents/{id}/rollback` | `agent:rollback` |

### B.11 规划中模块（接口未实现，权限码已预留）

| 模块 | 预留权限码 | 预计接口 |
|------|-----------|---------|
| 对话日志 | `conversation:list/detail/export/annotate` | `/api/v1/conversations` 系列 |
| 数据统计 | `analytics:view/export` | `/api/v1/analytics` 系列 |
| 系统管理扩展 | `system:api_keys/audit/alerts/settings` | `/api/v1/api-keys`、`/audit`、`/alerts`、`/settings` |
| 智能助手 | `assistant:*`（预留） | 待立项 |

---

## 附录 C：关键依赖清单

### 后端（Python）

| 包 | 用途 |
|---|---|
| fastapi / uvicorn | Web 框架 / ASGI 服务器 |
| sqlalchemy / aiosqlite / asyncmy | 异步 ORM / SQLite 驱动 / MySQL 驱动 |
| alembic | 数据库迁移 |
| pydantic / pydantic-settings | 数据校验 / 配置管理 |
| redis / fakeredis | 异步 Redis 客户端 / 本地内存实现 |
| minio | 对象存储客户端 |
| PyJWT | JWT 编解码 |
| bcrypt | 密码加密 |
| captcha / pillow | 图形验证码 |
| loguru | 日志 |
| pytest / pytest-asyncio | 测试 |

### 前端（Node.js）

| 包 | 用途 |
|---|---|
| react / react-dom | UI 框架 |
| react-router-dom | 路由 |
| radix-ui | 无样式 UI 原语（Shadcn 底层） |
| tailwindcss | 原子 CSS |
| lucide-react | 图标库 |
| class-variance-authority / clsx / tailwind-merge | 样式工具 |
| vite | 构建工具 |
| typescript | 类型系统 |
| eslint / typescript-eslint | 代码检查 |

---

## 附录 D：设计文档索引

### 前端详细设计（`app/docs/`）

| 文件 | 内容 |
|------|------|
| `00-架构总览.md` | 系统架构、路由、技术栈、数据服务层设计、开发约定 |
| `01-工作台.md` | Dashboard 数据大盘设计 |
| `02-Agent管理.md` | Agent 全生命周期管理设计 |
| `03-模型管理.md` | 模型和供应商管理设计 |
| `04-Prompt管理.md` | Prompt 工程化管理设计 |
| `05-知识库管理.md` | RAG 知识库全流程设计 |
| `06-工具管理.md` | 工具注册和编排设计 |
| `07-对话日志.md` | 对话记录和链路追踪设计 |
| `08-数据统计.md` | 用量、费用、效果评估设计 |
| `09-系统管理.md` | 用户、角色、安全、审计设计 |
| `10-API接口规范.md` | 完整接口定义、Mock 层设计、切换方案 |
| `知识库文档管理使用指南.md` | 知识库文档管理使用指南 |

### 项目文档（`docs/`）

| 文件 | 内容 |
|------|------|
| `PROJECT_SPEC.md` | V1 项目说明书（研发架构与开发指南） |
| `prd/PROJECT_SPEC_V2.md` | V2 增量 PRD（RBAC 需求） |
| `prd/PROJECT_SPEC_V3.md` | 本文件：全量 PRD |
| `design/plans/` | 各模块开发计划书 |
| `ui/` | 界面原型（HTML） |

---

## 附录 E：变更记录

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-03-19 | V1 | 项目说明书初版：架构、RBAC 模块、前端 Mock、开发规范 |
| 2026-03-19 | V1 修订 | 前端对接真实后端（认证 + 系统管理） |
| 2026-03-19 | V1 修订 | 用户/角色/权限分页 + 权限管理完整页面 |
| 2026-03-20 | V1 修订 | 业务模块页面全面对接新 API 类型 |
| 2026-03-20 | V1 修订 | 知识库管理完整功能（MinIO + 配置 + 分段预览） |
| 2026-12-17 | V2.0 | 新增 RBAC（认证落地 + 授权）需求，智能助手占位 |
| 2026-12-18 | V3.0 | 整合 V1 + V2 为全量 PRD：修正现状口径、合并架构/业务模块/RBAC/接口/数据模型/规范/附录，补充实现缺口清单 |

---

*本文件由 `docs/PROJECT_SPEC.md`（V1）与 `docs/prd/PROJECT_SPEC_V2.md`（V2）整合生成，作为辰光Agent平台全量需求基线。*
