# 辰光Agent平台 需求规格说明书 V2（PRD）

> 版本：V2.0
> 日期：2026-12-17
> 状态：待评审
> 关联文档：`docs/PROJECT_SPEC.md`（V1 项目说明书）

---

## 1. 背景与目标

### 1.1 背景

辰光Agent平台已完成 Agent 全生命周期、模型、Prompt、知识库、工具等业务功能，且前后端均已上线运行。但平台目前**缺少完整的访问控制能力**：登录鉴权机制虽然存在，却几乎没有挂载到业务接口上；「判断某用户能否对某资源做某操作」的授权能力完全缺失。对企业级平台而言，这意味着任何登录用户（甚至未登录请求）都可能访问或修改任意资源，无法支撑多角色协作与分级管理的场景。

### 1.2 目标

本期目标是在现有基础上**补齐 RBAC（基于角色的访问控制）**，覆盖两大用例：

1. **认证（Authentication）**：确认「你是谁」——把已有的登录/JWT 能力真正落地到所有受保护接口。
2. **授权（Authorization）**：确认「你能做什么」——按「用户 → 角色 → 权限」链路，用权限码精确控制每个接口的访问。

### 1.3 非目标（本期明确不做）

- 不做登录方式的扩展（SSO、短信验证码、OAuth2 第三方登录等）。
- 不做数据行级权限（如「只能看自己创建的 Agent」）——本期仅到接口/资源级。
- 不做多租户隔离。
- 不实现「智能助手」（仅在本 PRD 中预留占位章节，见 4.4）。

### 1.4 反目标（做了反而算失败）

- 授权逻辑散落在各 Service/API 中手工判断，导致规则不一致、难以审计。
- 只做后端校验、前端照常渲染全部入口，让用户反复撞「无权限」墙。
- 引入新的权限存储模型，破坏现有 `users/roles/permissions` 数据模型。

---

## 2. 现状与差距分析

### 2.1 已具备的能力（复用，不重建）

| 能力 | 现状 | 位置 |
|------|------|------|
| 登录机制 | 验证码 + bcrypt + JWT（30 分钟） | `src/modules/auth/service.py` |
| JWT 解析依赖 | 从 `Authorization: Bearer` 提取 token → 查库返回 User | `src/core/deps.py:get_current_user` |
| RBAC 数据模型 | `users M:N roles M:N permissions` 三表 + 两张关联表 | `src/modules/{user,role,permission}/model.py` |
| 权限种子数据 | 已有部分权限码（含 `agent:*` 通配风格） | `init_data.py` |
| 前端路由守卫 | 未登录跳转 `/login` | `app/src/components/AuthGuard.tsx` |
| 前端 Token 注入 | 自动加 `Authorization` 头、401 跳登录 | `app/src/services/api/client.ts` |
| 前端权限管理页 | 权限/角色/用户 CRUD 页面已存在 | `app/src/pages/system/` |

### 2.2 差距清单（本期要补的）

| # | 差距 | 影响 | 归属 |
|---|------|------|------|
| G1 | **认证未挂载**：除 `/users/me` 和知识库文档上传外，用户/角色/权限及所有业务接口都不校验 token | 未登录即可调用任意接口 | 认证 |
| G2 | **授权机制缺失**：无 `require_permission` 依赖，`is_superuser` 字段从未参与判断 | 登录用户可操作任意资源 | 授权 |
| G3 | **认证失败状态码错配**：`get_current_user` 抛 `BizException(401)` → 返回 HTTP 200 + body.code=401；无 token 时 `OAuth2PasswordBearer` 默认返回 403 | 前端 `res.status===401` 跳登录逻辑对真实后端**不生效** | 认证 |
| G4 | **前端无权限控制**：侧边栏菜单、页面按钮全量渲染，无按权限显隐 | 用户看到无权限入口 | 前端 |
| G5 | **权限码不完整**：现仅有 `user/role/permission` 部分码 + 业务模块 `*` 通配码，无细粒度码 | 无法精确授权到「操作」 | 授权 |

---

## 3. 范围界定

### 3.1 本期范围（In Scope）

1. 认证落地：所有受保护接口统一挂载 `get_current_user`。
2. 授权机制：新增 `require_permission("权限码")` 依赖，按权限码精确校验。
3. 权限码体系：定义完整、规范、可扩展的权限码清单。
4. 权限下发：`GET /users/me` 返回当前用户权限列表。
5. 前端权限控制：侧边栏菜单 + 页面按钮按权限显隐。
6. 认证/授权错误码规范：401 / 403 语义统一。
7. 初始角色与权限数据：完善 `init_data.py` 种子数据。

### 3.2 本期范围外（Out of Scope）

- 智能助手（见 4.4 占位）。
- 数据行级权限、多租户、SSO/第三方登录。
- 对话日志、数据统计、API Key、审计日志、告警规则、系统配置等**尚未实现后端**的模块（其权限码本次仅纳入清单定义，接口落地待对应模块实现时再挂载）。

---

## 4. 需求详述

### 4.1 认证（Authentication）

**目标**：让「未登录 / token 无效或过期」的请求无法访问任何受保护资源。

#### 4.1.1 需求条目

- **AUTH-1**：除公开接口外，所有接口必须注入 `Depends(get_current_user)`。公开接口仅两类：
  - `POST /api/v1/auth/login`（登录）
  - `GET /api/v1/captcha`（验证码）
  - `GET /health`（健康检查）
- **AUTH-2**：`get_current_user` 在以下情形统一返回 **HTTP 401**（而非 200 + body.code）：
  - 无 `Authorization` 头 / 非 Bearer token
  - token 无效、被篡改、已过期
  - 用户不存在、账号被禁用
- **AUTH-3**：认证失败时前端行为不变——清除本地 token 并跳转 `/login`（`client.ts` 已具备该逻辑，本次需保证后端确实返回 HTTP 401 使其生效）。
- **AUTH-4**：`GET /users/me` 保持「登录即可访问」，不要求任何具体权限码。

> 实现提示：`get_current_user` 内部改抛 `HTTPException(status_code=401)`；并处理 `OAuth2PasswordBearer` 缺 token 时默认 403 的问题，统一为 401。

### 4.2 授权（Authorization / RBAC）

#### 4.2.1 概念模型

```
用户 User ──(user_roles)──> 角色 Role ──(role_permissions)──> 权限 Permission(code)
```

- **用户**：登录主体，`is_superuser=true` 时绕过一切权限校验。
- **角色**：权限的集合容器（如 `admin`、`operator`）。
- **权限**：最小授权单位，用字符串编码 `模块:操作` 表示（如 `user:create`）。

#### 4.2.2 授权判定规则

对声明了所需权限码 `required` 的接口，判定顺序：

1. 当前用户 `is_superuser == True` → **放行**。
2. 汇总用户所有角色关联的权限码，得到集合 `S`。
3. 若 `required ∈ S` → **放行**。
4. 若 `S` 中存在 `required` 所属模块的通配码（即 `required = user:create`，`S` 含 `user:*`）→ **放行**。
5. 否则 → **拒绝**，返回 HTTP 403，body 提示「无权限」。

#### 4.2.3 权限码规范

- 格式：`{模块}:{操作}`，全小写，模块与操作均用英文短横线/下划线命名（沿用现有 `模块:操作` 约定）。
- **操作**：标准操作集 `list / create / update / delete` + 模块特有操作（如 `publish`、`rollback`、`toggle`、`test`、`upload`、`assign_roles` 等）。
- **通配码**：`{模块}:*` 表示该模块下所有权限，用于管理员/管理员角色的便捷授权；判定时 `module:*` 命中任意 `module:xxx`。
- **命名唯一性**：权限码在 `permissions.code` 列唯一（已有约束）。

#### 4.2.4 权限码清单

完整清单见 **附录 A**（58 个权限码，按模块分组）。

#### 4.2.5 后端接口契约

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

#### 4.2.6 权限下发接口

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
    "permissions": ["user:list", "user:create", "agent:*", "..."]
  }
}
```

- **AUTHZ-6**：`permissions` 为去重后的权限码字符串数组（不含通配码展开）。前端一律以 `is_superuser` 判断是否为超管：超管渲染全部菜单/按钮；非超管按 `permissions` 显隐。后端 `require_permission` 亦以 `is_superuser` 放行，两层判定一致。

### 4.3 前端权限控制

**目标**：后端强制校验（安全兜底）+ 前端按权限显隐（体验），两层都要。

- **UI-1**：登录成功后，前端调用 `GET /users/me` 获取用户信息（含 `roles`、`permissions`、`is_superuser`），存入内存状态（推荐 React Context / 模块级 store），供全局读取。
- **UI-2**：侧边栏菜单（[DashboardLayout.tsx](app/src/layouts/DashboardLayout.tsx)）每个菜单项声明所需权限码，无权限的菜单项**不渲染**：
  - 工作台 `/`：登录即可
  - Agent 管理 → `agent:list`
  - 模型管理 → `model:list`
  - Prompt 管理 → `prompt:list`
  - 知识库 → `knowledge:list`
  - 工具管理 → `tool:list`
  - 对话日志 → `conversation:list`
  - 数据统计 → `analytics:view`
  - 系统管理子菜单：用户管理 `user:list`、角色管理 `role:list`、权限管理 `permission:list`、API密钥 `system:api_keys`、审计日志 `system:audit`、告警规则 `system:alerts`、系统配置 `system:settings`
- **UI-3**：页面内操作按钮按权限显隐/禁用（如「新建用户」需 `user:create`、「删除」需 `user:delete`）。推荐提供 `usePermission()` Hook 与 `<Can code="...">` 组件统一实现。
- **UI-4**：`client.ts` 新增 HTTP 403 处理——弹出「无权限」提示（不跳登录、不清 token），与 401 区分。
- **UI-5**：用户手动输入无权限路由时，页面应提示无权限而非空白（路由守卫叠加权限判断）。

### 4.4 智能助手（占位，后续单独立项）

> 本节为方向性占位，本期**不进入开发范围**，具体需求待后续单独对齐。

- 目标方向：在平台内提供一个对话式智能助手，可基于已发布 Agent / Prompt / 知识库回答用户问题或执行任务。
- 与本期的关系：智能助手自身也需纳入 RBAC 管控（如「谁可以使用助手」），届时复用本期的 `require_permission` 机制（预留 `assistant:*` 权限码段）。
- 后续立项时需另行明确：助手入口形态、底层模型/知识库绑定、流式输出、多轮对话与上下文管理、用量与费用统计等。

---

## 5. 接口契约变更

### 5.1 HTTP 状态码约定（统一）

| 场景 | HTTP 状态 | body.code | 前端行为 |
|------|-----------|-----------|----------|
| 未登录 / token 无效或过期 | **401** | 401 | 清 token → 跳 `/login` |
| 已登录但无权限 | **403** | 403 | 提示「无权限」，停留当前页 |
| 其他业务异常 | 200 | 对应业务码 | 展示 message |

> 说明：仅「认证/授权」两类改用真实 HTTP 状态码；其余业务异常保持现有「HTTP 200 + body.code」约定不变，避免破坏现有前端。

> 实现提示：FastAPI 原生 `HTTPException` 默认返回 `{"detail": "..."}`，与统一 body `{code, message, data}` 不一致。实现时需自定义异常（如 `AuthException`）或异常处理器，使 401/403 同时满足「真实 HTTP 状态码」+「统一 body 结构」两点。

### 5.2 新增/修改接口

| 接口 | 变更类型 | 说明 |
|------|---------|------|
| `GET /api/v1/users/me` | 修改 | 响应体新增 `is_superuser`、`roles`（角色码列表）、`permissions`（权限码列表） |
| `src/core/deps.py` | 新增 | 增加 `require_permission(required)` 依赖工厂 |
| 全部受保护接口 | 修改 | 挂载 `get_current_user`；按附录 B 挂载 `require_permission(...)` |
| `init_data.py` | 修改 | 补齐完整权限码清单；`admin` 角色授全量权限，`operator` 角色授只读权限 |

### 5.3 接口→权限码映射

详见 **附录 B**。

---

## 6. 数据模型

### 6.1 现有模型（复用，无结构变更）

| 表 | 说明 |
|----|------|
| `users` | 已含 `is_superuser`，无需新增字段 |
| `roles` | 无需变更 |
| `permissions` | `code` 唯一约束已存在，仅扩充数据 |
| `user_roles` / `role_permissions` | 无需变更 |

### 6.2 变更说明

- **无表结构变更**，无需新增 Alembic 迁移。
- 仅更新 `init_data.py` 的 `PERM_DEFS` 清单与角色授权逻辑（幂等，重跑需支持增量补齐，见 AC-6）。

---

## 7. 非功能需求

### 7.1 安全

- 授权判定必须发生在**服务端**，前端显隐仅为体验优化，不能作为安全边界。
- 权限码校验不得依赖客户端传入的权限信息，一律以服务端「用户→角色→权限」为准。
- 认证失败不泄露敏感信息（统一「未登录或 token 已过期」）。
- 超管判定基于数据库 `is_superuser`，不可由前端伪造。

### 7.2 性能

- 权限校验应利用现有 `lazy="selectin"` 立即加载角色/权限，避免 N+1 查询；单请求权限解析应为 O(角色数 × 权限数)，量级小、无性能风险。
- 权限码集合可考虑在 `get_current_user` 内一次计算并复用，避免重复查库。

### 7.3 兼容性

- 现有未受保护接口逐一补齐认证后，需保证前端各页面正常（登录后带 token 请求）。
- Mock 模式（`VITE_USE_MOCK=true`）需同步提供权限数据，保证 Mock/真实后端切换一致。

---

## 8. 验收标准（Acceptance Criteria）

- **AC-1**：未登录访问任意受保护接口（如 `GET /api/v1/agents`）返回 **HTTP 401**；登录后正常返回。
- **AC-2**：`admin`（`is_superuser=true`）可访问所有接口。
- **AC-3**：`operator`（仅只读权限）可访问 `list` 类接口，访问 `create/update/delete` 类接口返回 **HTTP 403** 且提示「无权限」。
- **AC-4**：`GET /users/me` 返回的 `permissions` 与用户实际权限一致（含通配码展开语义正确）。
- **AC-5**：前端以 `operator` 登录时，侧边栏只显示有 `list/view` 权限的菜单，页面内创建/删除按钮不可见或禁用；`admin` 登录时全部可见。
- **AC-6**：重跑 `init_data.py` 幂等，不产生重复权限/角色，且能对已有库增量补齐新权限码。
- **AC-7**：无权限请求返回 403 时，前端不跳登录、不清 token、有明确提示。
- **AC-8**：登录/验证码/健康检查三个公开接口不受影响。
- **AC-9**：Mock 模式与真实后端模式下的权限行为一致。

---

## 9. 关键设计决策与备选方案

| 决策点 | 方案 A（选用） | 备选 B | 备选 C | 选择理由 |
|--------|---------------|--------|--------|----------|
| 授权粒度 | 权限码细粒度（`模块:操作`） | 角色级粗粒度 | 两级混合 | 与现有 `permissions` 表、前端权限页一致，最贴合企业级 RBAC |
| 校验实现 | FastAPI 依赖注入 `require_permission` | 全局中间件按 URL 映射 | Service 层手工判断 | 声明式、每接口清晰可见、复用现有 `Depends` 模式 |
| 通配码 | 保留 `模块:*` | 不支持通配 | — | 便于管理员/管理员角色一键授模块全量权限 |
| 认证/授权错误 | 真实 HTTP 401/403 | 沿用 200 + body.code | — | 前端 `client.ts` 已按 `res.status===401` 处理，最小改动即可生效 |
| 权限下发 | 扩展 `GET /users/me` | 新增 `/auth/me` | 登录接口直接返回 | 复用现有接口，语义清晰 |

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

**通配码补充**（可选，便于管理员一键授权）：`user:*`、`role:*`、`permission:*`、`provider:*`、`model:*`、`prompt:*`、`knowledge:*`、`tool:*`、`agent:*`。

---

## 附录 B：接口 → 权限码映射表

> 说明：本表为「当前已实现接口」的权限码挂载映射。附录 A 中个别权限码（如 `user:update`）目前暂无对应接口，属前瞻性预留，待对应能力落地后再挂载，不影响本期交付。

### B.1 认证 / 验证码（公开，无需鉴权）

| 方法 | 路径 | 权限 |
|------|------|------|
| POST | `/api/v1/auth/login` | 公开 |
| GET | `/api/v1/captcha` | 公开 |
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

---

## 变更记录

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-12-17 | V2.0 | 初稿：新增 RBAC（认证落地 + 授权）需求，智能助手占位 |
