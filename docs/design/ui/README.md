# 辰光 Agent · UI 原型

静态 HTML / CSS / JavaScript 高保真原型，覆盖 PRD（`docs/prd/PROJECT_SPEC_V3.md`）2.4 节全部前端路由，附每页 2x 高清截图。不依赖任何构建工具与外部网络资源，直接用浏览器打开 `prototype/index.html` 即可浏览。

## 目录结构

```
docs/design/ui/
├── prototype/            静态页面（39 个 html）
│   ├── css/
│   │   ├── tokens.css      设计令牌（配色、字体、圆角、阴影、动效降级）与基础重置
│   │   ├── layout.css      侧边栏 / 顶栏 / 页面骨架
│   │   ├── components.css  通用组件（按钮、表格、徽标、图表容器、弹窗…）
│   │   ├── pages.css       页面级样式
│   │   └── utilities.css   单用途工具类（间距、字号、列宽…），在所有页面中最后加载
│   ├── js/
│   │   ├── icons.js        内联 SVG 图标库
│   │   ├── data.js         模拟数据（Agent、模型、知识库、用户、权限码…）
│   │   ├── charts.js       纯 SVG 图表（折线、柱状、圆环、雷达等）
│   │   └── app.js          壳层渲染、页面渲染器、权限显隐、弹窗 / Toast
│   └── *.html
├── screenshots/          每页一张 PNG（1440 宽 @2x → 2880px）
├── tools/
│   └── capture-screenshots.mjs   Chrome Headless + CDP 截图脚本（无第三方依赖）
├── ChenguangAgentDesign.md      设计说明（Ice-Light Console 设计系统、组件与交互约定）
└── README.md
```

## 页面清单（39）

| 模块 | 页面 |
|------|------|
| 认证 | `login.html`、`forbidden.html`（403） |
| 工作台 | `index.html` |
| Agent | `agents.html`、`agent-create.html`、`agent-detail.html`、`agent-test.html`、`agent-versions.html`、`agent-monitor.html` |
| 模型 | `models.html`、`model-create.html`、`model-test.html`、`providers.html` |
| Prompt | `prompts.html`、`prompt-create.html`、`prompt-versions.html` |
| 知识库 | `knowledge.html`、`knowledge-create.html`、`knowledge-detail.html`、`knowledge-documents.html`、`knowledge-segments.html`、`knowledge-test.html` |
| 工具 | `tools.html`、`tool-create.html`、`tool-detail.html` |
| 对话日志 | `conversations.html`、`conversation-detail.html` |
| 数据统计 | `analytics-usage.html`、`analytics-costs.html`、`analytics-evaluation.html` |
| 系统管理 | `system-users.html`、`system-roles.html`、`system-permissions.html`、`system-api-keys.html`、`system-audit.html`、`system-alerts.html`、`system-settings.html` |
| 个人中心 | `profile.html`（个人资料与修改密码）、`settings.html`（个人设置：通知偏好 / 界面与显示 / 工作偏好 / 账号安全） |

截图命名与上表一一对应：`screenshots/01-login.png` … `screenshots/39-forbidden.png`（`38-settings.png` 对应 `settings.html`）。

## 设计系统：Ice-Light Console（冷光浅蓝 · 企业科技）

- **配色**（`css/tokens.css`）：画布 `#f1f6fc`、表面 `#ffffff`、正文 `#0c2036`、主色 `#1b6fe3`、辅色青 `#0a9cd6`、导航深蓝 `#0a1e36`。
- **语义色不使用红 / 粉红**：成功 = 青绿 `#0c9880`，警示 = 琥珀 `#b97a0b`，信息 = 主蓝 `#1b6fe3`，中性 = 灰蓝 `#eef3f9`。
- **字体**：界面 `Segoe UI Variable / PingFang SC / HarmonyOS Sans SC`，数字 `Bahnschrift`，等宽 `Cascadia Mono`。
- 支持键盘焦点可见（`:focus-visible`）与 `prefers-reduced-motion` 降级。
- 详细说明见 `ChenguangAgentDesign.md`。

## 交互与数据

- **模拟数据**：集中在 `js/data.js`，包含 8 个 Agent、6 个模型、5 个供应商、8 个 Prompt、6 个知识库、7 个工具、7 条会话、7 个用户、4 个角色、58 个权限码（12 模块）等。
- **权限显隐（RBAC 演示）**：登录页或右上角「原型角色」可在 `admin`（超级管理员）/ `operator`（运营人员，只读）之间切换。带 `data-perm="xxx:yyy"` 的按钮、导航项、行内操作按当前角色显隐；页面级 `data-required-perm` 不满足时跳转 `forbidden.html`。判定规则与 PRD 4.3.3 一致：超管 → 精确匹配 → 模块通配（`module:*`）。
- **页面导航**：全部通过相对链接互跳；列表行的「编辑」等入口带 `?id=` / `?mode=edit` 查询串复用详情页；`profile.html` 页头与快捷入口链接到 `settings.html`，`settings.html` 的账号安全分组回链 `profile.html`。
- **原型级占位**：弹窗表单、导出、版本对比、个人设置保存等仅做 Toast / 弹窗反馈，不落库。

## 重新生成截图

前置：本机已安装 Chrome 或 Edge；Node.js ≥ 22（使用内置 `WebSocket` / `fetch`，无 npm 依赖）。

```bash
# 全量 39 页
node docs/design/ui/tools/capture-screenshots.mjs

# 仅部分页面（按文件名或前缀匹配，如 settings.html 或 analytics）
node docs/design/ui/tools/capture-screenshots.mjs settings.html analytics-usage
```

- 视口 1440 宽、最小高 900、按页面实际高度截图（上限 2400），设备像素比 2 → 输出 `2880px` 宽 PNG。
- 脚本会在每页开始前重置视口高度，并收集页面运行期脚本错误；有错误时打印告警并以退出码 2 结束。
- 脚本默认使用端口 `9333`，如被占用请先关闭占用进程。

## 约束与取舍

- **样式与脚本全部外置**：HTML 中无 `<style>` 内容块、无 `<script>` 内联代码、无 `style="..."` 属性与内联事件属性（`onclick` 等）。一次性微调统一使用 `css/utilities.css` 中的单用途工具类；由模拟数据驱动的动态值（进度条宽度、图表色块）通过 `data-fill` + `applyFills()`、`data-color` + `applySwatches()` 在运行时写入，避免模板字符串拼接内联样式。
- **`/settings` 独立成页**：PRD 路由表中的个人设置对应 `settings.html`；个人资料与修改密码仍保留在 `profile.html`，两页互相链接。
- **`system-settings.html` 与 `settings.html` 共用布局**：两者复用 `settings-layout` / `settings-nav` 样式与 `data-settings-nav` 分组滚动脚本，前者为管理员维护的系统配置，后者为当前账号的个人设置。
