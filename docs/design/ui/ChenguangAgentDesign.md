# 辰光 Agent · UI 设计说明（Ice-Light Console）

> 本说明对应 `prototype/` 下的当前实现。设计令牌以 `prototype/css/tokens.css` 为准；与本文冲突时以实现代码为准。

## 1. 设计目标

- **辨识性**：以「冷光浅蓝」为企业科技基调，用深蓝侧边栏、细描边面板与浅蓝画布建立层级，避免到处堆叠重阴影卡片。
- **可用性**：信息密度按管理后台场景设计（14px 正文、紧凑表格行、等宽/等宽数字列），关键操作集中在页头右侧与行尾。
- **一致性**：除登录页（`data-layout="auth"`，独立认证布局）外，其余页面共用同一套 SHELL（侧边栏 + 顶栏）、按钮、表格、徽标、图表与反馈组件；页面差异只在内容区布局。
- **克制**：禁止红 / 粉红 / 紫色系；失败与告警不用红色表达，改用琥珀色 `--amber` 与图标语义区分。

## 2. 设计令牌

| 维度 | 令牌 / 值 | 说明 |
|------|-----------|------|
| 画布 | `--canvas #f1f6fc`、`--canvas-2 #e9f1fa` | 页面底色与大面积底纹 |
| 表面 | `--surface #ffffff`、`--surface-alt #f7fafe`、`--surface-blue #eef6ff` | 面板、表头、选中态底色 |
| 正文色阶 | `--ink #0c2036`、`--ink-2 #2c435c`、`--muted #647c97`、`--faint #8ea3bb` | 标题 → 次级 → 辅助 → 弱化 |
| 描边 | `--line #dce8f5`、`--line-strong #c6d8ec`、`--line-faint #eef4fa` | 面板与表格分隔 |
| 主色 | `--primary #1b6fe3`、`--primary-600 #155fc8`、`--primary-700 #0f4ca6`、`--primary-soft #e6f1ff` | 主按钮、链接、选中态 |
| 辅色 | `--cyan #0a9cd6` | 图表第二序列、强调数据 |
| 成功 | `--teal #0c9880`、`--teal-soft #e3f6f1` | 替代红绿语义中的「绿」 |
| 警示 | `--amber #b97a0b`、`--amber-soft #fcf3e2` | 替代红色表达告警 / 危险操作 |
| 中性 | `--slate-soft #eef3f9` | 标签、徽标、停用态 |
| 导航 | `--nav-bg #0a1e36`、`--nav-bg-2 #0d2948`、`--nav-text #a9c0d9`、`--nav-muted #7693b3` | 深蓝侧边栏 |
| 圆角 | `--radius-xl 16px`、`--radius-lg 12px`、`--radius-md 9px`、`--radius-sm 7px` | 面板 → 卡片 → 输入 → 徽标 |
| 阴影 | `--shadow-card`、`--shadow-pop`、`--shadow-btn` | 均为冷色调低透明度阴影，非纯黑 |
| 字体 | 界面 `--font-sans`（Segoe UI Variable / PingFang SC / HarmonyOS Sans SC）<br>数字 `--font-num`（Bahnschrift / DIN Alternate）<br>等宽 `--font-mono`（Cascadia Mono / JetBrains Mono） | 数字列使用 `.num` 并开启 `tabular-nums` |

## 3. 排版与版式

- 正文 14px / 行高 1.55；页头 `h1` 为页面唯一主标题，下方 `.desc` 说明该页用途。
- 侧边栏固定 232px，顶栏 56px；内容区最大宽度自适应，左右留白 `padding` 由 `layout.css` 统一控制。
- 内容区常用布局：`grid-main-side`（主内容 + 右侧信息栏）、`form-grid`（两列表单，`span-2` 占满）、`stack`（纵向堆叠面板）、`settings-layout`（设置分组导航 + 内容）。
- 一行内操作采用「图标按钮 + 行尾更多」模式；破坏性操作使用 `data-confirm` 弹出确认框，确认按钮用琥珀色 `btn-warn`，不使用红色。

## 4. 组件约定

- **壳层**：每个页面只写 `<aside id="sidebar">` 与 `<header id="topbar">` 空节点，由 `js/app.js` 按 `body[data-page]` 渲染导航、面包屑与当前角色。
- **图标**：使用 `<span data-icon="name"></span>`，由 `hydrateIcons()` 注入 `js/icons.js` 的内联 SVG（`stroke: currentColor`）。
- **图表**：`js/charts.js` 纯 SVG 绘制；系列颜色通过 `data-color` 传入，色块由 `applySwatches()` 运行时上色。
- **进度条**：`.progress > i` 的宽度由 `data-fill="<百分比>"` 提供，`applyFills()` 在挂载与渲染后写入。
- **反馈**：`data-toast="文案"` + `data-tone="success|warn"` 触发右上角 Toast；`data-copy` 复制到剪贴板；`data-modal="名称"` 打开 `MODALS` 中登记的弹窗。
- **筛选**：列表容器加 `data-list-scope`，行加 `data-filter-row` 与 `data-search` / `data-status` / `data-type` 等属性，输入框 `data-list-search` 与下拉 `data-list-select` 自动过滤。
- **权限显隐**：按钮 / 导航 / 行内操作加 `data-perm="module:action"`；页面级限制写在 `body[data-required-perm]`，不满足时跳转 `forbidden.html`。顶栏「原型角色」可在管理员 / 运营（只读）之间切换。

## 5. 样式组织

- `tokens.css` → `layout.css` → `components.css` → `pages.css` → `utilities.css`，按此顺序在所有页面加载。
- `utilities.css` 最后加载，容纳一次性微调（间距、字号、列宽等），不依赖其在 HTML 中的书写顺序。
- HTML 中不出现 `<style>`、`style="..."` 与内联事件属性；模拟数据驱动的动态值通过 `data-*` 交给脚本写入。
- 组件样式避免使用会被工具类覆盖的高优先级选择器；组合修饰类（如 `.list-row.list-row-boxed`）需确保优先级高于 `:last-child` 等结构伪类。

## 6. 可访问性与降级

- 所有可交互元素使用原生 `button` / `a` / `input`，带 `aria-label` 或可见文本；开关使用 `role="switch"` + `aria-checked`。
- 键盘焦点使用 `:focus-visible` 2px 主色描边；弹窗支持 `Esc` 关闭并将焦点移入首个控件。
- `@media (prefers-reduced-motion: reduce)` 下将所有动画与过渡压到 0.001ms，滚动行为降级为 `auto`。
- 语义色组合保证正文与背景对比度 ≥ 4.5:1；数字型信息不单靠颜色区分（附带图标或文字标签）。
