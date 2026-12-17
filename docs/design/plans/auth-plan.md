# 认证模块计划（auth）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将现有登录 / JWT 能力真正落地为平台认证边界：冻结公开接口白名单、统一认证失败为真实 HTTP 401 + 统一响应体、保护所有非公开接口，并保持登录与验证码流程兼容。

**Architecture:** 前后端分离；前端 React 19 + TS + Vite（PC Web，无移动端/小程序），`client.ts` 在 401 时清 token 跳 `/login`；后端 Python 3.13 + FastAPI + SQLAlchemy 2.0 async + Pydantic v2，JWT 通过 `Authorization: Bearer <token>` 传递，登录校验验证码 + bcrypt 密码 + 签发 30 分钟 JWT。

**Tech Stack:** FastAPI、`OAuth2PasswordBearer`、PyJWT、bcrypt、Redis/fakeredis（验证码）、pytest + pytest-asyncio。

**Spec:** `docs/prd/PROJECT_SPEC_V2.md`（§4.1、§5.1、§8 AC-1/AC-8）

---

## 全局约束

- 架构固定：前后端分离，React PC Web + Python FastAPI 后端。
- 公开接口仅三类：`POST /api/v1/auth/login`、`GET /api/v1/captcha`、`GET /health`；除这三类外全部接口必须认证。
- 认证失败返回真实 HTTP 401，body `{code:401, message:"未登录或 token 已过期", data:null}`。
- 登录失败（验证码错误、用户不存在、密码错误、账号禁用）保持现有业务异常约定（HTTP 200 + `body.code`），不改动登录前端提示逻辑。
- JWT 有效期 30 分钟，密钥与算法沿用 `src/utils/jwt_utils.py`；本期不扩展登录方式（不做 SSO、短信验证码、OAuth2 第三方登录）。
- 本期无数据库结构变更；验证码存于 Redis 键 `captcha:{uuid}`，TTL 300 秒。
- 本阶段只编写文档，不编写源码。

## Review Focus

- 无 `Authorization` 头、`Authorization: Basic ...`、`Bearer` 后接空串或伪造 token 时，必须返回 HTTP 401 而不是 FastAPI 默认 403 或 HTTP 200 + `body.code=401`。
- token 过期/签名非法/`sub` 非数字时，不得抛出未处理 500，必须统一 401。
- 用户被禁用（`is_active=false`）或 JWT 对应用户已删除时，即使 token 未过期也必须 401。
- `/health` 与 `GET /api/v1/captcha`、`POST /api/v1/auth/login` 在无 token 下必须可用；`POST /api/v1/captcha` 不在公开白名单。
- 登录页输入错误验证码后需刷新验证码并展示业务错误，不能因后端 401 改造导致登录页跳转循环。

---

## 1. 架构设计

### 1.1 模块位置与文件结构

| 路径 | 动作 | 职责 |
|------|------|------|
| `src/modules/auth/api.py` | 核对 | `POST /api/v1/auth/login` 保持公开 |
| `src/modules/auth/service.py` | 核对 | 验证码校验 → 用户查询 → 状态校验 → bcrypt 校验 → 更新时间 → 签发 JWT |
| `src/modules/auth/schema.py` | 核对 | `LoginRequest`、`TokenResponse` |
| `src/modules/captcha/api.py` | 修改 | `GET /api/v1/captcha` 公开；删除（下线）`POST /api/v1/captcha` 路由，因登录流程已在内部调用 `CaptchaService.verify_captcha`，前端未引用该接口 |
| `src/core/deps.py` | 修改 | `get_current_user` 统一真实 401；使用 `OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)` |
| `src/core/exceptions.py` | 修改 | `AuthException` 及统一响应处理器（与 `rbac-plan.md` 共用） |
| `src/utils/jwt_utils.py` | 核对/加固 | JWT 编解码；移除调试明文 token 打印；`sub` 必须为可转整数的字符串 |
| `src/main.py` | 核对 | `/health` 保持公开；全局异常处理器注册 |
| `app/src/services/api/client.ts` | 核对 | 401 清 token 并跳转 `/login`（已有逻辑） |
| `app/src/services/api/auth.ts`、`pages/Login.tsx` | 核对 | 登录/验证码请求绕过 `apiClient`，避免 401 误触发；登录失败提示保留 |
| `test/test_auth.py` | 新增/扩展 | 公开接口、401 契约、token 场景测试 |

### 1.2 认证调用链

```mermaid
sequenceDiagram
    autonumber
    participant Browser as 浏览器（Login.tsx）
    participant AuthAPI as POST /api/v1/auth/login
    participant Captcha as Redis captcha:{uuid}
    participant DB as users
    participant JWT as jwt_utils
    Browser->>AuthAPI: GET /api/v1/captcha（公开）
    AuthAPI-->>Browser: {key, image(data:image/png;base64,...)}
    Browser->>AuthAPI: POST /api/v1/auth/login {username,password,captcha_key,captcha_code}
    AuthAPI->>Captcha: 读取并校验验证码（过期/错误→业务码 10001/10002）
    AuthAPI->>DB: 按 username 查询用户、校验 is_active、bcrypt 密码
    AuthAPI->>JWT: encode_jwt({sub:userId, username, email}, exp=30min)
    AuthAPI-->>Browser: {code:200, data:{access_token, token_type:"bearer"}}
    Browser->>Browser: localStorage.access_token = access_token
    Browser->>AuthAPI: 后续请求 Authorization: Bearer <token>
    AuthAPI->>JWT: verify_jwt + 查库校验用户
    alt token 缺失/无效/过期/用户不存在/禁用
        AuthAPI-->>Browser: HTTP 401 {code:401, message:"未登录或 token 已过期", data:null}
        Browser->>Browser: 清 token + 跳转 /login
    else 有效
        AuthAPI-->>Browser: 正常业务响应
    end
```

### 1.3 公开接口白名单

| 方法 | 路径 | 处理方式 |
|------|------|----------|
| POST | `/api/v1/auth/login` | 公开；内部校验验证码 |
| GET | `/api/v1/captcha` | 公开；返回 `CaptchaRead {key, image}` |
| GET | `/health` | 公开；返回 `{"status":"ok"}` |
| POST | `/api/v1/captcha` | **不公开**；本期下线并删除该路由，避免未认证调用验证码校验接口 |
| 其他所有 `/api/v1/**` | — | 必须注入 `Depends(get_current_user)`，并按附录 B 叠加 `require_permission(...)` |

### 1.4 接口契约

**登录请求/响应（保持现状）：**

| 项 | 内容 |
|----|------|
| 请求体 | `{username, password, captcha_key, captcha_code}` |
| 成功响应 | HTTP 200 `{code:200, message:"success", data:{access_token, token_type:"bearer"}}` |
| 验证码过期/错误 | HTTP 200 `code=10001/10002`（现有业务码，保持） |
| 用户不存在/禁用/密码错误 | HTTP 200 `code=10002/10004/10003`（现有业务码，保持） |
| 认证失败（受保护接口） | HTTP 401 `{code:401, message:"未登录或 token 已过期", data:null}` |

**`GET /api/v1/users/me`：** 登录即可访问（仅 `get_current_user`，不要求具体权限码），响应扩展见 `user-plan.md`。

### 1.5 前端行为约定

- `client.ts`：HTTP 401 → `tokenStorage.remove()` → 若当前不在 `/login` 则跳转 `/login`；抛出统一错误。
- `auth.ts` 登录与 `getCaptcha` 使用原生 `fetch`，不经过 `apiClient`，因此登录失败的业务码不会触发 401 跳转。
- 登录成功后保存 token；进入受保护布局时由 `AuthContext` 调 `/users/me` 加载用户与权限（详见 `frontend-plan.md`）。

---

## 2. UI 设计（静态原型）

| 原型文件 | 说明 |
|----------|------|
| `docs/ui/v10_login.html`（新增） | 登录页静态原型：品牌区（辰光 Agent）、用户名、密码、验证码输入、验证码图片刷新、提交按钮、`加载中...` 态、错误提示区。 |
| `docs/ui/v11_forbidden.html`（新增） | 403 页面（与 401 区分：不提示重新登录，仅提示无权限并可返回工作台）。 |
| `docs/ui/v1_dashboard.html` ~ `v9_system.html` | 右上角用户菜单退出登录触发清理 token 并返回登录页原型（`v10_login.html`）。 |

登录页页面设计（PC 桌面，视觉沿用 `v1_dashboard.html` 令牌）：

- 布局：全屏浅灰蓝渐变背景，居中 420px 白色卡片；品牌图标 + 「辰光 Agent」标题 + 副标题「企业级智能Agent管理平台」。
- 表单字段：用户名（图标 + 输入框）、密码（图标 + 密码框）、验证码（左侧输入框 + 右侧 120×44 验证码图片，点击刷新）。
- 按钮：主按钮「登录」（主色 `#2563EB`），请求中禁用并显示「登录中...」。
- 状态：字段为空/验证码错误/登录失败时在表单顶部或字段下方显示红色错误文本；验证码错误时自动刷新验证码图片。
- 交互：登录成功写入 mock token 并跳转 `v1_dashboard.html`；已存在 token 访问登录页时直接跳工作台（原型用 `sessionStorage` 模拟）。
- 原型不展示真实后端地址；所有请求由内联脚本模拟成功/失败两种路径。

---

## 3. 数据库设计（概念模型 + 物理模型）

认证模块不新增业务表，核心实体为 `users`；验证码存于 Redis。

### 3.1 概念模型（类图）

```mermaid
classDiagram
    class User {
        +int id
        +str username
        +str email
        +str hashed_password
        +bool is_active
        +bool is_superuser
        +datetime last_login
        +datetime created_at
        +datetime updated_at
    }
    class JwtPayload {
        <<value object>>
        +str sub
        +str username
        +str email
        +datetime exp
        +datetime iat
    }
    class CaptchaSession {
        <<redis key>>
        +str key
        +str code
        +int ttl_seconds
    }
    User ..> JwtPayload : 签发时写入 sub=user.id
    CaptchaSession ..> User : 登录前校验
```

### 3.2 物理模型（ER 图）

```mermaid
erDiagram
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
```

### 3.3 字段/存储说明

| 对象 | 字段/键 | 说明 |
|------|---------|------|
| `users.hashed_password` | VARCHAR(255) | bcrypt 哈希，不存明文 |
| `users.is_active` | BOOLEAN 默认 true | 禁用账号认证返回 401 |
| `users.last_login` | DATETIME 可空 | 登录成功后更新为当前时间 |
| Redis | `captcha:{captcha_id}` | 4 位验证码，TTL 300 秒，校验成功后删除 |
| JWT | `sub`、`username`、`email`、`exp`、`iat` | HS256，30 分钟有效；`sub` 为字符串化的用户 ID |
| 前端 | `localStorage.access_token` | 登录写入；401 或退出时清除 |

- 本期无表结构变更、无 Alembic 迁移。
- 安全注意：移除 `jwt_utils.py`/`deps.py`/`auth/service.py` 中打印明文 token 与验证码的调试 `print`；认证失败响应不区分「用户不存在/已禁用」。

---

## 4. 实施任务

### Task 1: `get_current_user` 统一真实 HTTP 401

**Files:**
- Modify: `src/core/deps.py`、`src/utils/jwt_utils.py`、`src/core/exceptions.py`
- Test: `test/test_auth.py`

**Interfaces:**
- Consumes: `oauth2_scheme`、`verify_jwt`、`User` 模型、`AuthException`（见 `rbac-plan.md`）。
- Produces: `get_current_user` 在缺 token / 非 Bearer / token 无效或过期 / 用户不存在 / `is_active=false` 时统一抛 HTTP 401 统一 body。

- [ ] Step 1: 编写失败测试：无 `Authorization`、`Authorization: Basic x`、`Bearer `、伪造签名 token、过期 token、已删除用户 ID、`is_active=false` 用户，分别断言 `status_code == 401` 且 `body == {"code":401,"message":"未登录或 token 已过期","data":null}`。
- [ ] Step 2: 运行 `pytest test/test_auth.py -q`，预期失败（当前返回 403 或 HTTP 200 + body.code）。
- [ ] Step 3: 将 `oauth2_scheme` 改为 `auto_error=False`；`get_current_user` 对 `token` 为空先行抛 401；统一所有失败分支消息；移除明文 token 打印。
- [ ] Step 4: 运行 `pytest test/test_auth.py -q`，预期通过。
- [ ] Step 5: 提交：`git add src/core/deps.py src/utils/jwt_utils.py src/core/exceptions.py test/test_auth.py && git commit -m "fix: 认证失败统一返回真实 HTTP 401"`。

### Task 2: 公开接口白名单与验证码接口收敛

**Files:**
- Modify: `src/modules/captcha/api.py`
- Test: `test/test_auth.py`

**Interfaces:**
- Consumes: 现有 `CaptchaService.create_captcha`、`verify_captcha`。
- Produces: 无 token 可访问 `POST /api/v1/auth/login`、`GET /api/v1/captcha`、`GET /health`；`POST /api/v1/captcha` 路由已删除（返回 404/405）。

- [ ] Step 1: 编写失败测试：无 token 调 `GET /health`、`GET /api/v1/captcha` 返回 200；调 `POST /api/v1/captcha` 断言返回 404 或 405（路由已删除）。
- [ ] Step 2: 运行测试，预期针对 `POST /api/v1/captcha` 失败（当前 200 公开）。
- [ ] Step 3: 删除 `POST /api/v1/captcha` 路由（登录内部直接调用 `CaptchaService`）；确认登录验证码流程不变。
- [ ] Step 4: 编写登录流程测试：错误验证码 → 业务码 10001/10002；禁用用户 → 10004；正确凭据 → 返回 `access_token` 且 `last_login` 更新；`/users/me` 无 token → 401，有 token → 200。
- [ ] Step 5: 运行 `pytest test/test_auth.py -q`，预期通过。
- [ ] Step 6: 提交：`git add src/modules/captcha/api.py src/modules/auth test/test_auth.py && git commit -m "fix: 收敛公开接口白名单"`。

### Task 3: 前端 401 行为核对（仅验证，不改变现有跳转逻辑）

**Files:**
- Verify: `app/src/services/api/client.ts`、`app/src/services/api/auth.ts`、`app/src/pages/Login.tsx`、`app/src/components/AuthGuard.tsx`

**Interfaces:**
- Consumes: 后端真实 HTTP 401。
- Produces: 401 时清 token 并跳 `/login`；登录页错误不跳转。

- [ ] Step 1: 核对 `client.ts` 已对 `res.status === 401` 执行 `tokenStorage.remove()` 与跳转 `/login`；确认非 `/login` 页面才跳转，避免循环。
- [ ] Step 2: 确认 `apiAuthService.login/getCaptcha` 使用原生 `fetch`，不会因业务错误码触发 401 逻辑。
- [ ] Step 3: 在真实后端模式手工验证：清除 token 后访问任意受保护页面 → 跳登录；登录错误验证码 → 留在登录页并提示；token 过期后任意操作 → 跳登录。
- [ ] Step 4: 若无需改动则记录验证结果；如发现改动需求，转入 `frontend-plan.md` 任务处理。

---

## 5. 验收标准

- AC-1：未登录访问 `GET /api/v1/agents` 等受保护接口返回 HTTP 401。
- AC-2：`admin` 登录后携带 token 正常访问。
- AC-8：`POST /api/v1/auth/login`、`GET /api/v1/captcha`、`GET /health` 无需 token 正常响应。
- 401 响应体严格为 `{code:401, message:"未登录或 token 已过期", data:null}`，HTTP 状态码为 401。
- 认证失败不泄露用户是否存在或是否禁用。
- 登录成功/失败流程与现有前端页面行为兼容。
