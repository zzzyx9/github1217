/* 辰光 Agent · Prototype application shell & interactions */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var M = window.MOCK;
  var ROLE_KEY = 'cg-proto-role';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------------ */
  /* Role & permissions                                                  */
  /* ------------------------------------------------------------------ */

  function getRole() {
    try {
      return window.localStorage.getItem(ROLE_KEY) === 'operator' ? 'operator' : 'admin';
    } catch (e) {
      return 'admin';
    }
  }

  function setRole(role) {
    try { window.localStorage.setItem(ROLE_KEY, role); } catch (e) { /* ignore */ }
  }

  function hasPerm(code) {
    if (!code || getRole() === 'admin') return true;
    var perms = M.operatorPermissions;
    if (perms.indexOf(code) !== -1) return true;
    var module = code.split(':')[0];
    return perms.indexOf(module + ':*') !== -1;
  }

  /* ------------------------------------------------------------------ */
  /* Page metadata                                                       */
  /* ------------------------------------------------------------------ */

  var PAGES = {
    'index': { nav: 'index', crumbs: [{ label: '工作台' }] },
    'agents': { nav: 'agents', crumbs: [{ label: 'Agent 管理' }] },
    'agent-create': { nav: 'agents', crumbs: [{ label: 'Agent 管理', href: 'agents.html' }, { label: '新建 Agent' }] },
    'agent-detail': { nav: 'agents', crumbs: [{ label: 'Agent 管理', href: 'agents.html' }, { label: '智能客服 Agent' }] },
    'agent-test': { nav: 'agents', crumbs: [{ label: 'Agent 管理', href: 'agents.html' }, { label: '智能客服 Agent', href: 'agent-detail.html' }, { label: '在线测试' }] },
    'agent-versions': { nav: 'agents', crumbs: [{ label: 'Agent 管理', href: 'agents.html' }, { label: '智能客服 Agent', href: 'agent-detail.html' }, { label: '版本管理' }] },
    'agent-monitor': { nav: 'agents', crumbs: [{ label: 'Agent 管理', href: 'agents.html' }, { label: '智能客服 Agent', href: 'agent-detail.html' }, { label: '运行监控' }] },
    'models': { nav: 'models', crumbs: [{ label: '模型管理' }] },
    'model-create': { nav: 'models', crumbs: [{ label: '模型管理', href: 'models.html' }, { label: '新建模型' }] },
    'model-test': { nav: 'models', crumbs: [{ label: '模型管理', href: 'models.html' }, { label: '模型测试' }] },
    'providers': { nav: 'models', crumbs: [{ label: '模型管理', href: 'models.html' }, { label: '模型供应商' }] },
    'prompts': { nav: 'prompts', crumbs: [{ label: 'Prompt 管理' }] },
    'prompt-create': { nav: 'prompts', crumbs: [{ label: 'Prompt 管理', href: 'prompts.html' }, { label: '新建 Prompt' }] },
    'prompt-versions': { nav: 'prompts', crumbs: [{ label: 'Prompt 管理', href: 'prompts.html' }, { label: '客服对话模板', href: 'prompt-create.html' }, { label: '版本历史' }] },
    'knowledge': { nav: 'knowledge', crumbs: [{ label: '知识库' }] },
    'knowledge-create': { nav: 'knowledge', crumbs: [{ label: '知识库', href: 'knowledge.html' }, { label: '新建知识库' }] },
    'knowledge-detail': { nav: 'knowledge', crumbs: [{ label: '知识库', href: 'knowledge.html' }, { label: '产品文档知识库' }] },
    'knowledge-documents': { nav: 'knowledge', crumbs: [{ label: '知识库', href: 'knowledge.html' }, { label: '产品文档知识库', href: 'knowledge-detail.html' }, { label: '文档管理' }] },
    'knowledge-segments': { nav: 'knowledge', crumbs: [{ label: '知识库', href: 'knowledge.html' }, { label: '产品文档知识库', href: 'knowledge-detail.html' }, { label: '分段管理' }] },
    'knowledge-test': { nav: 'knowledge', crumbs: [{ label: '知识库', href: 'knowledge.html' }, { label: '产品文档知识库', href: 'knowledge-detail.html' }, { label: '检索测试' }] },
    'tools': { nav: 'tools', crumbs: [{ label: '工具管理' }] },
    'tool-create': { nav: 'tools', crumbs: [{ label: '工具管理', href: 'tools.html' }, { label: '注册工具' }] },
    'tool-detail': { nav: 'tools', crumbs: [{ label: '工具管理', href: 'tools.html' }, { label: '天气查询' }] },
    'conversations': { nav: 'conversations', crumbs: [{ label: '对话日志' }] },
    'conversation-detail': { nav: 'conversations', crumbs: [{ label: '对话日志', href: 'conversations.html' }, { label: '会话详情' }] },
    'analytics-usage': { nav: 'analytics', crumbs: [{ label: '数据统计' }] },
    'analytics-costs': { nav: 'analytics', crumbs: [{ label: '数据统计' }] },
    'analytics-evaluation': { nav: 'analytics', crumbs: [{ label: '数据统计' }] },
    'system-users': { nav: 'system-users', crumbs: [{ label: '系统管理' }, { label: '用户管理' }] },
    'system-roles': { nav: 'system-roles', crumbs: [{ label: '系统管理' }, { label: '角色管理' }] },
    'system-permissions': { nav: 'system-permissions', crumbs: [{ label: '系统管理' }, { label: '权限管理' }] },
    'system-api-keys': { nav: 'system-api-keys', crumbs: [{ label: '系统管理' }, { label: 'API 密钥' }] },
    'system-audit': { nav: 'system-audit', crumbs: [{ label: '系统管理' }, { label: '审计日志' }] },
    'system-alerts': { nav: 'system-alerts', crumbs: [{ label: '系统管理' }, { label: '告警规则' }] },
    'system-settings': { nav: 'system-settings', crumbs: [{ label: '系统管理' }, { label: '系统配置' }] },
    'profile': { nav: '', crumbs: [{ label: '个人中心' }] },
    'forbidden': { nav: '', crumbs: [{ label: '无权限' }] }
  };

  /* ------------------------------------------------------------------ */
  /* Shell (sidebar + topbar)                                            */
  /* ------------------------------------------------------------------ */

  var NAV_MAIN = [
    { key: 'index', label: '工作台', icon: 'dashboard', href: 'index.html' },
    { key: 'agents', label: 'Agent 管理', icon: 'bot', href: 'agents.html', perm: 'agent:list' },
    { key: 'models', label: '模型管理', icon: 'cpu', href: 'models.html', perm: 'model:list' },
    { key: 'prompts', label: 'Prompt 管理', icon: 'file-text', href: 'prompts.html', perm: 'prompt:list' },
    { key: 'knowledge', label: '知识库', icon: 'database', href: 'knowledge.html', perm: 'knowledge:list' },
    { key: 'tools', label: '工具管理', icon: 'wrench', href: 'tools.html', perm: 'tool:list' },
    { key: 'conversations', label: '对话日志', icon: 'message', href: 'conversations.html', perm: 'conversation:list' },
    { key: 'analytics', label: '数据统计', icon: 'chart', href: 'analytics-usage.html', perm: 'analytics:view' }
  ];

  var NAV_SYSTEM = [
    { key: 'system-users', label: '用户管理', href: 'system-users.html', perm: 'user:list' },
    { key: 'system-roles', label: '角色管理', href: 'system-roles.html', perm: 'role:list' },
    { key: 'system-permissions', label: '权限管理', href: 'system-permissions.html', perm: 'permission:list' },
    { key: 'system-api-keys', label: 'API 密钥', href: 'system-api-keys.html', perm: 'system:api_keys' },
    { key: 'system-audit', label: '审计日志', href: 'system-audit.html', perm: 'system:audit' },
    { key: 'system-alerts', label: '告警规则', href: 'system-alerts.html', perm: 'system:alerts' },
    { key: 'system-settings', label: '系统配置', href: 'system-settings.html', perm: 'system:settings' }
  ];

  function navItemHtml(item, activeKey, sub) {
    var active = item.key === activeKey ? ' is-active' : '';
    var permAttr = item.perm ? ' data-perm="' + item.perm + '"' : '';
    var iconHtml = sub ? '' : iconSvg(item.icon);
    return '<a class="nav-item' + active + '" href="' + item.href + '"' + permAttr + '>' + iconHtml + '<span>' + esc(item.label) + '</span></a>';
  }

  function renderShell(page) {
    var activeKey = (PAGES[page] || {}).nav || page;
    var sidebar = $('#sidebar');
    var topbar = $('#topbar');
    var isOperator = getRole() === 'operator';
    var userName = isOperator ? 'operator' : 'admin';
    var roleName = isOperator ? '运营人员（只读）' : '超级管理员';
    var initial = isOperator ? '运' : '管';

    if (sidebar) {
      sidebar.innerHTML =
        '<a class="brand" href="index.html">' +
          '<span class="brand-mark">' + iconSvg('logo') + '</span>' +
          '<span><span class="brand-name">辰光 Agent</span><span class="brand-sub">智能体管控平台</span></span>' +
        '</a>' +
        '<nav class="sidebar-nav" aria-label="主导航">' +
          '<div class="nav-label">平台功能</div>' +
          NAV_MAIN.map(function (it) { return navItemHtml(it, activeKey, false); }).join('') +
          '<div class="nav-label" style="margin-top:8px">系统管理</div>' +
          '<div class="nav-sub">' +
            NAV_SYSTEM.map(function (it) { return navItemHtml(it, activeKey, true); }).join('') +
          '</div>' +
        '</nav>' +
        '<div class="sidebar-foot">' +
          '<span class="avatar">' + initial + '</span>' +
          '<div class="sidebar-user"><div class="name">' + userName + '</div><div class="role">' + roleName + '</div></div>' +
          '<a class="icon-btn" href="login.html" title="退出登录" aria-label="退出登录">' + iconSvg('logout') + '</a>' +
        '</div>';
    }

    if (topbar) {
      var meta = PAGES[page] || { crumbs: [{ label: page }] };
      var crumbs = [];
      if (meta.crumbs[0].label !== '工作台') {
        crumbs.push('<a href="index.html">首页</a>');
      }
      meta.crumbs.forEach(function (c, i) {
        var last = i === meta.crumbs.length - 1;
        if (last) {
          crumbs.push('<span class="crumb-current">' + esc(c.label) + '</span>');
        } else {
          crumbs.push('<a href="' + (c.href || '#') + '">' + esc(c.label) + '</a>');
        }
        if (!last) {
          crumbs.push(iconSvg('chevron-right', 'crumb-sep'));
        }
      });

      topbar.innerHTML =
        '<div class="topbar-left">' +
          '<button class="icon-btn mobile-menu-btn" type="button" data-nav-toggle aria-label="打开导航">' + iconSvg('list') + '</button>' +
          '<nav class="crumbs" aria-label="面包屑">' + crumbs.join('') + '</nav>' +
        '</div>' +
        '<div class="topbar-right">' +
          '<div class="global-search">' + iconSvg('search') +
            '<input type="search" placeholder="搜索 Agent、Prompt、知识库" aria-label="全局搜索">' +
          '</div>' +
          '<div class="role-demo" title="仅用于原型演示权限显隐，不代表服务端授权">' +
            '<span class="role-demo-label">原型角色</span>' +
            '<div class="segmented" role="group" aria-label="原型演示角色">' +
              '<button type="button" data-role-switch="admin" class="' + (!isOperator ? 'is-active' : '') + '">管理员</button>' +
              '<button type="button" data-role-switch="operator" class="' + (isOperator ? 'is-active' : '') + '">运营</button>' +
            '</div>' +
          '</div>' +
          '<button class="icon-btn" type="button" data-toast="您有 2 条未读告警" aria-label="通知">' + iconSvg('bell') + '<i class="notify-dot"></i></button>' +
          '<a class="topbar-avatar" href="profile.html" title="个人中心">' +
            '<span class="avatar">' + initial + '</span>' +
            '<span class="avatar-name">' + userName + '</span>' +
          '</a>' +
        '</div>';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Icons hydration & permission visibility                             */
  /* ------------------------------------------------------------------ */

  function hydrateIcons(root) {
    $$('[data-icon]', root || document).forEach(function (el) {
      if (el.dataset.iconDone) return;
      el.innerHTML = iconSvg(el.dataset.icon, el.dataset.iconClass || '');
      el.dataset.iconDone = '1';
    });
  }

  function applyPermissions() {
    $$('[data-perm]').forEach(function (el) {
      var code = el.getAttribute('data-perm');
      el.hidden = !hasPerm(code);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Toast & modal                                                       */
  /* ------------------------------------------------------------------ */

  function ensureToastRoot() {
    var root = $('#toast-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'toast-root';
      root.setAttribute('aria-live', 'polite');
      document.body.appendChild(root);
    }
    return root;
  }

  function showToast(msg, tone, icon) {
    var root = ensureToastRoot();
    var el = document.createElement('div');
    el.className = 'toast' + (tone ? ' ' + tone : '');
    var ic = icon || (tone === 'warn' ? 'alert-triangle' : tone === 'success' ? 'circle-check' : 'info');
    el.innerHTML = iconSvg(ic) + '<span>' + esc(msg) + '</span>';
    root.appendChild(el);
    window.setTimeout(function () {
      el.style.transition = 'opacity .2s ease, transform .2s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-4px)';
      window.setTimeout(function () { el.remove(); }, 220);
    }, 2600);
  }

  var activeModal = null;

  function openModal(opts) {
    closeModal();
    var wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<div class="modal">' +
        '<div class="modal-head"><div class="modal-title">' + esc(opts.title || '提示') + '</div>' +
        '<button type="button" class="btn-icon" data-modal-close aria-label="关闭">' + iconSvg('x') + '</button></div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        '<div class="modal-foot">' +
          '<button type="button" class="btn btn-ghost" data-modal-close>' + esc(opts.cancelText || '取消') + '</button>' +
          '<button type="button" class="btn ' + (opts.warn ? 'btn-warn' : 'btn-primary') + '" data-modal-confirm>' + esc(opts.confirmText || '确认') + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    activeModal = wrap;
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || e.target.closest('[data-modal-close]')) {
        closeModal();
      } else if (e.target.closest('[data-modal-confirm]')) {
        var cb = opts.onConfirm;
        closeModal();
        if (cb) cb();
      }
    });
    var focusEl = wrap.querySelector('input, textarea, select, [data-modal-confirm]');
    if (focusEl) focusEl.focus();
  }

  function closeModal() {
    if (activeModal) {
      activeModal.remove();
      activeModal = null;
    }
  }

  function confirmModal(title, message, confirmText, onConfirm) {
    openModal({
      title: title,
      body: '<p style="line-height:1.7">' + esc(message) + '</p>',
      confirmText: confirmText || '确认',
      warn: true,
      onConfirm: onConfirm
    });
  }

  /* ------------------------------------------------------------------ */
  /* Generic list filter                                                 */
  /* ------------------------------------------------------------------ */

  function filterScope(scope) {
    if (!scope) return;
    var rows = $$('[data-filter-row]', scope);
    var searchEl = $('[data-list-search]', scope);
    var q = (searchEl && searchEl.value ? searchEl.value : '').trim().toLowerCase();
    var chips = {};
    $$('[data-list-chip].is-active', scope).forEach(function (c) {
      chips[c.getAttribute('data-list-chip-group')] = c.getAttribute('data-list-chip');
    });
    var selects = {};
    $$('[data-list-select]', scope).forEach(function (s) {
      selects[s.getAttribute('data-list-select')] = s.value;
    });
    var visible = 0;
    rows.forEach(function (row) {
      var ok = true;
      if (q) {
        var hay = (row.getAttribute('data-search') || row.textContent || '').toLowerCase();
        if (hay.indexOf(q) === -1) ok = false;
      }
      Object.keys(chips).forEach(function (g) {
        var cv = chips[g];
        if (cv && cv !== 'all' && row.getAttribute('data-' + g) !== cv) ok = false;
      });
      Object.keys(selects).forEach(function (g) {
        var sv = selects[g];
        if (sv && sv !== 'all' && row.getAttribute('data-' + g) !== sv) ok = false;
      });
      row.hidden = !ok;
      if (ok) visible++;
    });
    var empty = $('[data-list-empty]', scope);
    if (empty) empty.hidden = visible !== 0;
  }

  /* ------------------------------------------------------------------ */
  /* Shared renderers                                                    */
  /* ------------------------------------------------------------------ */

  function badge(label, tone, dot) {
    return '<span class="badge badge-' + (tone || 'neutral') + '">' + (dot === false ? '' : '<i class="dot"></i>') + esc(label) + '</span>';
  }

  function stars(n) {
    if (!n) return '<span class="faint">—</span>';
    var out = '';
    for (var i = 1; i <= 5; i++) out += iconSvg('star', i <= n ? 'is-on' : '');
    return '<span class="score-stars" aria-label="满意度 ' + n + ' 星">' + out + '</span>';
  }

  var agentStatus = {
    active: { tone: 'success', label: '运行中' },
    inactive: { tone: 'neutral', label: '已停用' },
    draft: { tone: 'info', label: '草稿' }
  };

  /* ------------------------------------------------------------------ */
  /* Page renderers                                                      */
  /* ------------------------------------------------------------------ */

  var RENDERERS = {};

  RENDERERS.index = function () {
    var d = M.dashboard;
    var agentsEl = $('[data-render="topAgents"]');
    if (agentsEl) {
      agentsEl.innerHTML = d.topAgents.map(function (a, idx) {
        return '<div class="rank-row">' +
          '<span class="rank' + (idx < 3 ? ' top' : '') + '">' + (idx + 1) + '</span>' +
          '<div class="rank-main"><div class="rank-name"><a href="agent-detail.html">' + esc(a.name) + '</a></div><div class="rank-meta">' + esc(a.type) + '</div></div>' +
          '<div class="rank-metrics">' +
            '<div class="rank-metric"><div class="m-val">' + a.calls.toLocaleString('en-US') + '</div><div class="m-label">7 日调用</div></div>' +
            '<div class="rank-metric"><div class="m-val">' + esc(a.rate) + '</div><div class="m-label">成功率</div></div>' +
            '<div class="rank-metric"><div class="m-val">' + esc(a.latency) + '</div><div class="m-label">平均延迟</div></div>' +
          '</div>' +
        '</div>';
      }).join('');
    }
    var alertsEl = $('[data-render="alerts"]');
    if (alertsEl) {
      alertsEl.innerHTML = d.alerts.map(function (a) {
        return '<div class="alert-row"><i class="alert-dot ' + a.level + '"></i>' +
          '<div class="alert-msg">' + esc(a.message) + '</div>' +
          '<span class="alert-time">' + esc(a.time) + '</span></div>';
      }).join('');
    }
    var quotasEl = $('[data-render="quotas"]');
    if (quotasEl) {
      quotasEl.innerHTML = d.quotas.map(function (q) {
        return '<div class="quota-item">' +
          '<div class="row-between"><span>' + esc(q.name) + '</span><span class="q-val">' + esc(q.used) + (q.total ? ' / ' + esc(q.total) : '') + '</span></div>' +
          '<div class="progress' + (q.warn ? ' warn' : '') + '"><i style="width:' + q.pct + '%"></i></div>' +
        '</div>';
      }).join('');
    }
  };

  RENDERERS.agents = function () {
    var tbody = $('[data-render="agentsTable"]');
    if (!tbody) return;
    tbody.innerHTML = M.agents.map(function (a) {
      var st = agentStatus[a.status] || agentStatus.inactive;
      return '<tr data-filter-row data-status="' + a.status + '" data-type="' + a.type + '" data-search="' + esc(a.name + ' ' + a.desc + ' ' + a.model + ' ' + a.typeLabel) + '">' +
        '<td><div class="entity"><span class="tile">' + iconSvg(a.icon) + '</span><div><div class="cell-main"><a href="agent-detail.html">' + esc(a.name) + '</a></div><div class="cell-sub truncate">' + esc(a.desc) + '</div></div></div></td>' +
        '<td><span class="badge badge-outline">' + esc(a.typeLabel) + '</span></td>' +
        '<td class="nowrap">' + esc(a.model) + '</td>' +
        '<td>' + badge(st.label, st.tone) + '</td>' +
        '<td class="cell-num">' + a.calls.toLocaleString('en-US') + '</td>' +
        '<td class="cell-num">' + esc(a.rate) + '</td>' +
        '<td><span class="badge badge-outline">' + esc(a.version) + '</span></td>' +
        '<td class="muted nowrap">' + esc(a.updated) + '</td>' +
        '<td class="col-actions">' +
          '<a class="btn-icon" href="agent-test.html" title="在线测试" aria-label="在线测试">' + iconSvg('play') + '</a>' +
          '<a class="btn-icon" href="agent-detail.html" title="查看详情" aria-label="查看详情">' + iconSvg('eye') + '</a>' +
          '<button class="btn-icon" type="button" data-toast="原型演示：更多操作（复制 / 删除等）" aria-label="更多操作">' + iconSvg('more') + '</button>' +
        '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS.models = function () {
    var tbody = $('[data-render="modelsTable"]');
    if (!tbody) return;
    tbody.innerHTML = M.models.map(function (m) {
      return '<tr data-filter-row data-search="' + esc(m.name + ' ' + m.modelId + ' ' + m.provider) + '">' +
        '<td><div class="entity"><span class="tile">' + iconSvg('cpu') + '</span><div><div class="cell-main">' + esc(m.name) + (m.isDefault ? ' <span class="badge badge-info" style="margin-left:4px">默认</span>' : '') + '</div><div class="cell-sub mono">' + esc(m.modelId) + '</div></div></div></td>' +
        '<td class="nowrap">' + esc(m.provider) + '</td>' +
        '<td><div class="cap-list">' + m.caps.map(function (c) { return '<span class="tag">' + esc(c) + '</span>'; }).join('') + '</div></td>' +
        '<td class="cell-num">' + esc(m.context) + '</td>' +
        '<td class="cell-num nowrap">' + esc(m.input) + ' <span class="faint">/</span> ' + esc(m.output) + '</td>' +
        '<td>' + badge(m.statusLabel, 'success') + '</td>' +
        '<td class="col-actions">' +
          '<a class="btn btn-ghost btn-sm" href="model-test.html">' + iconSvg('play') + '测试</a> ' +
          '<a class="btn-icon" href="model-create.html?id=' + m.id + '" title="编辑" aria-label="编辑">' + iconSvg('edit') + '</a>' +
          '<button class="btn-icon" type="button" data-confirm="删除后，引用该模型的 Agent 将无法调用。确定删除模型「' + esc(m.name) + '」吗？" data-confirm-title="删除模型" data-confirm-text="确认删除" aria-label="删除">' + iconSvg('trash') + '</button>' +
        '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS.providers = function () {
    var grid = $('[data-render="providersGrid"]');
    if (!grid) return;
    var toneClass = { blue: '', teal: ' tile-teal', amber: ' tile-amber', cyan: ' tile-cyan', slate: ' tile-slate' };
    var stTone = { connected: 'success', disconnected: 'neutral', error: 'warn' };
    grid.innerHTML = M.providers.map(function (p) {
      return '<div class="kb-card" data-filter-row data-search="' + esc(p.name + ' ' + p.endpoint + ' ' + p.type) + '">' +
        '<div class="kb-head"><span class="tile tile-lg' + (toneClass[p.tone] || '') + '"><span class="mono" style="font-size:12px;font-weight:700">' + esc(p.mark) + '</span></span>' + badge(p.statusLabel, stTone[p.status]) + '</div>' +
        '<div class="kb-name">' + esc(p.name) + '</div>' +
        '<div class="kb-desc">' + esc(p.endpoint) + '</div>' +
        '<div class="kb-stats">' +
          '<div class="kb-stat"><div class="s-val">' + p.modelCount + '</div><div class="s-label">关联模型</div></div>' +
          '<div class="kb-stat"><div class="s-val" style="font-size:14px">' + esc(p.latency) + '</div><div class="s-label">连接延迟</div></div>' +
          '<div class="kb-stat"><div class="s-val" style="font-size:14px">' + esc(p.type) + '</div><div class="s-label">类型</div></div>' +
        '</div>' +
        '<div class="kb-foot"><span class="mono">' + esc(p.key) + '</span>' +
          '<span class="links"><button type="button" class="btn btn-ghost btn-sm" data-toast="正在测试连接…（原型演示）" data-tone="success">' + iconSvg('plug') + '测试连接</button></span>' +
        '</div>' +
      '</div>';
    }).join('') +
    '<button type="button" class="add-card" data-modal="provider">' + iconSvg('plus', 'icon-lg') + '<span>添加模型供应商</span><span class="faint" style="font-size:11.5px">接入 OpenAI / Anthropic / 阿里云 / 本地模型</span></button>';
  };

  RENDERERS.prompts = function () {
    var tbody = $('[data-render="promptsTable"]');
    if (!tbody) return;
    tbody.innerHTML = M.prompts.map(function (p) {
      return '<tr data-filter-row data-category="' + esc(p.category) + '" data-status="' + p.status + '" data-search="' + esc(p.name + ' ' + p.desc + ' ' + p.category + ' ' + p.tags.join(' ')) + '">' +
        '<td><div class="entity"><span class="tile">' + iconSvg('file-text') + '</span><div><div class="cell-main"><a href="prompt-create.html?id=' + p.id + '">' + esc(p.name) + '</a></div><div class="cell-sub truncate">' + esc(p.desc) + '</div></div></div></td>' +
        '<td><span class="badge badge-outline">' + esc(p.category) + '</span></td>' +
        '<td><div class="cap-list">' + p.tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div></td>' +
        '<td class="cell-num">' + p.vars + '</td>' +
        '<td><span class="badge badge-outline">' + esc(p.version) + '</span></td>' +
        '<td>' + badge(p.statusLabel, p.status === 'published' ? 'success' : 'neutral') + '</td>' +
        '<td class="muted nowrap">' + esc(p.updated) + '</td>' +
        '<td class="col-actions">' +
          '<a class="btn-icon" href="prompt-versions.html" title="版本历史" aria-label="版本历史">' + iconSvg('git-branch') + '</a>' +
          '<a class="btn-icon" href="prompt-create.html?id=' + p.id + '" title="编辑" aria-label="编辑">' + iconSvg('edit') + '</a>' +
          '<button class="btn-icon" type="button" data-confirm="确定删除 Prompt「' + esc(p.name) + '」吗？关联的 Agent 将回退到默认提示词。" data-confirm-title="删除 Prompt" data-confirm-text="确认删除" aria-label="删除">' + iconSvg('trash') + '</button>' +
        '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS.knowledge = function () {
    var grid = $('[data-render="kbGrid"]');
    if (!grid) return;
    var stTone = { ready: 'success', indexing: 'info', empty: 'neutral', error: 'warn' };
    grid.innerHTML = M.kbs.map(function (k) {
      var tileTone = k.status === 'indexing' ? ' tile-cyan' : k.status === 'empty' ? ' tile-slate' : '';
      return '<div class="kb-card" data-filter-row data-status="' + k.status + '" data-search="' + esc(k.name + ' ' + k.desc + ' ' + k.embedding) + '">' +
        '<div class="kb-head"><span class="tile tile-lg' + tileTone + '">' + iconSvg(k.icon) + '</span>' + badge(k.statusLabel, stTone[k.status]) + '</div>' +
        '<a class="kb-name" href="knowledge-detail.html">' + esc(k.name) + '</a>' +
        '<div class="kb-desc">' + esc(k.desc) + '</div>' +
        (k.progress ? '<div class="progress" style="margin-top:10px"><i style="width:' + k.progress + '%"></i></div>' : '') +
        '<div class="kb-stats">' +
          '<div class="kb-stat"><div class="s-val">' + k.docs + '</div><div class="s-label">文档</div></div>' +
          '<div class="kb-stat"><div class="s-val">' + esc(k.segs) + '</div><div class="s-label">分段</div></div>' +
          '<div class="kb-stat"><div class="s-val">' + k.agents + '</div><div class="s-label">关联 Agent</div></div>' +
        '</div>' +
        '<div class="kb-foot"><span>' + esc(k.strategy === 'hybrid' ? '混合检索' : '向量检索') + ' · ' + esc(k.updated) + '</span>' +
          '<span class="links"><a href="knowledge-documents.html">文档</a><a href="knowledge-test.html">检索测试</a></span></div>' +
      '</div>';
    }).join('');
  };

  RENDERERS['knowledge-documents'] = function () {
    var tbody = $('[data-render="documentsTable"]');
    if (!tbody) return;
    var stTone = { completed: 'success', processing: 'info', pending: 'neutral', failed: 'warn' };
    var typeTone = { pdf: ' tile-amber', docx: '', txt: ' tile-slate', md: ' tile-slate', html: ' tile-cyan', csv: ' tile-teal', xlsx: ' tile-teal' };
    tbody.innerHTML = M.documents.map(function (d) {
      var action = '';
      if (d.status === 'completed') {
        action += '<a class="btn-icon" href="knowledge-segments.html" title="查看分段" aria-label="查看分段">' + iconSvg('layers') + '</a>';
      }
      if (d.status === 'failed') {
        action += '<button class="btn-icon" type="button" data-toast="已重新提交解析任务（原型演示）" data-tone="success" title="重试" aria-label="重试">' + iconSvg('refresh') + '</button>';
      }
      action += '<button class="btn-icon" type="button" data-confirm="删除文档「' + esc(d.name) + '」将同时删除其在 MinIO 中的对象及所有分段，且不可恢复。" data-confirm-title="删除文档" data-confirm-text="确认删除" title="删除" aria-label="删除">' + iconSvg('trash') + '</button>';
      return '<tr data-filter-row data-status="' + d.status + '" data-search="' + esc(d.name) + '">' +
        '<td><div class="entity"><span class="tile' + (typeTone[d.type] || '') + '">' + iconSvg('file-text') + '</span><div><div class="cell-main">' + esc(d.name) + '</div>' +
          (d.error ? '<div class="cell-sub" style="color:var(--amber)">' + esc(d.error) + '</div>' : '<div class="cell-sub">' + esc(d.type.toUpperCase()) + ' · ' + esc(d.size) + '</div>') +
        '</div></div></td>' +
        '<td>' + badge(d.statusLabel, stTone[d.status]) + '</td>' +
        '<td class="cell-num">' + (d.segs || '—') + '</td>' +
        '<td class="cell-num">' + esc(d.words) + '</td>' +
        '<td class="muted nowrap">' + esc(d.time) + '</td>' +
        '<td>' + esc(d.uploader) + '</td>' +
        '<td class="col-actions">' + action + '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS['knowledge-segments'] = function () {
    var box = $('[data-render="segmentsList"]');
    if (!box) return;
    box.innerHTML = M.segments.map(function (s) {
      return '<div class="list-row" data-filter-row data-search="' + esc(s.content + ' ' + s.doc) + '">' +
        '<span class="seg-index">' + s.pos + '</span>' +
        '<div class="list-main">' +
          '<div class="seg-content">' + esc(s.content) + '</div>' +
          '<div class="result-meta"><span>' + esc(s.doc) + '</span><span class="dot-sep">·</span><span>' + s.words + ' 字</span><span class="dot-sep">·</span><span>' + s.tokens + ' tokens</span><span class="dot-sep">·</span><span>命中 ' + s.hits + ' 次</span></div>' +
        '</div>' +
        '<div class="row" style="flex:none">' +
          '<button class="btn-icon" type="button" data-toast="打开分段编辑器（原型演示）" title="编辑" aria-label="编辑">' + iconSvg('edit') + '</button>' +
          '<button class="btn-icon" type="button" data-confirm="确定删除第 ' + s.pos + ' 个分段吗？删除后向量索引会同步更新。" data-confirm-title="删除分段" data-confirm-text="确认删除" title="删除" aria-label="删除">' + iconSvg('trash') + '</button>' +
        '</div>' +
      '</div>';
    }).join('');
  };

  RENDERERS['knowledge-test'] = function () {
    var box = $('[data-render="retrievalResults"]');
    if (!box) return;
    function draw() {
      box.innerHTML = M.retrievalResults.map(function (r) {
        return '<div class="result-card">' +
          '<div class="result-head"><div class="entity"><span class="tile tile-cyan">' + iconSvg('file-text') + '</span><div><div class="cell-main">' + esc(r.doc) + '</div><div class="cell-sub">分段 #' + r.pos + ' · 混合检索（向量 + 关键词）</div></div></div>' +
          '<span class="result-score"><span class="num">' + r.score.toFixed(2) + '</span><span class="progress bar"><i style="width:' + Math.round(r.score * 100) + '%"></i></span></span></div>' +
          '<div class="result-content">' + r.content + '</div>' +
          '<div class="result-meta"><span>' + esc(iconSvg('clock').replace('<svg', '<svg style="display:inline;width:12px;height:12px;vertical-align:-1px"')) + ' 检索耗时 86 ms</span><span class="dot-sep">·</span><span>top_k = 5</span></div>' +
        '</div>';
      }).join('');
    }
    draw();
    var btn = $('#retrieval-btn');
    if (btn) {
      btn.addEventListener('click', function () {
        var q = $('#retrieval-query');
        if (q && !q.value.trim()) {
          showToast('请输入查询文本', 'warn');
          return;
        }
        btn.disabled = true;
        btn.textContent = '检索中…';
        window.setTimeout(function () {
          draw();
          btn.disabled = false;
          btn.innerHTML = iconSvg('search') + '开始检索';
          showToast('已返回 3 个命中分段（原型演示）', 'success');
        }, 420);
      });
    }
  };

  RENDERERS.tools = function () {
    var tbody = $('[data-render="toolsTable"]');
    if (!tbody) return;
    var typeTone = { http_api: 'info', custom_function: 'neutral', builtin: 'success' };
    tbody.innerHTML = M.tools.map(function (t) {
      return '<tr data-filter-row data-type="' + t.type + '" data-status="' + t.status + '" data-search="' + esc(t.name + ' ' + t.desc + ' ' + t.typeLabel) + '">' +
        '<td><div class="entity"><span class="tile">' + iconSvg(t.icon) + '</span><div><div class="cell-main"><a href="tool-detail.html">' + esc(t.name) + '</a></div><div class="cell-sub truncate">' + esc(t.desc) + '</div></div></div></td>' +
        '<td><span class="badge badge-outline">' + esc(t.typeLabel) + '</span></td>' +
        '<td><button type="button" class="switch' + (t.status === 'enabled' ? ' is-on' : '') + '" data-perm="tool:toggle" role="switch" aria-checked="' + (t.status === 'enabled') + '" aria-label="启用 ' + esc(t.name) + '" data-switch data-switch-name="' + esc(t.name) + '"></button></td>' +
        '<td class="cell-num">' + esc(t.calls) + '</td>' +
        '<td class="cell-num">' + esc(t.rate) + '</td>' +
        '<td class="cell-num">' + esc(t.latency) + '</td>' +
        '<td class="col-actions">' +
          '<a class="btn-icon" href="tool-detail.html" title="详情与测试" aria-label="详情与测试">' + iconSvg('play') + '</a>' +
          '<a class="btn-icon" href="tool-create.html?id=' + t.id + '" data-perm="tool:update" title="编辑" aria-label="编辑">' + iconSvg('edit') + '</a>' +
          '<button class="btn-icon" type="button" data-confirm="确定删除工具「' + esc(t.name) + '」吗？已绑定该工具的 Agent 将无法调用。" data-perm="tool:delete" data-confirm-title="删除工具" data-confirm-text="确认删除" aria-label="删除">' + iconSvg('trash') + '</button>' +
        '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS.conversations = function () {
    var tbody = $('[data-render="conversationsTable"]');
    if (!tbody) return;
    var stTone = { completed: 'success', active: 'info', failed: 'warn' };
    tbody.innerHTML = M.conversations.map(function (c) {
      return '<tr data-filter-row data-status="' + c.status + '" data-agent="' + esc(c.agent) + '" data-search="' + esc(c.id + ' ' + c.agent + ' ' + c.user + ' ' + c.tags.join(' ')) + '">' +
        '<td><a class="cell-main mono" href="conversation-detail.html">' + esc(c.id) + '</a><div class="cell-sub">' + c.tags.map(function (t) { return esc(t); }).join(' · ') + '</div></td>' +
        '<td class="nowrap"><a href="agent-detail.html">' + esc(c.agent) + '</a></td>' +
        '<td class="nowrap">' + esc(c.user) + '</td>' +
        '<td class="cell-num">' + c.turns + '</td>' +
        '<td class="cell-num">' + esc(c.tokens) + '</td>' +
        '<td class="cell-num">' + esc(c.cost) + '</td>' +
        '<td>' + stars(c.satisfaction) + '</td>' +
        '<td>' + badge(c.statusLabel, stTone[c.status]) + (c.error ? '<div class="cell-sub" style="color:var(--amber)">' + esc(c.error) + '</div>' : '') + '</td>' +
        '<td class="muted nowrap">' + esc(c.time) + '</td>' +
        '<td class="col-actions"><a class="btn-icon" href="conversation-detail.html" title="查看详情" aria-label="查看详情">' + iconSvg('eye') + '</a></td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS['conversation-detail'] = function () {
    var box = $('[data-render="traceSteps"]');
    if (box) {
      box.innerHTML = M.traceSteps.map(function (s, i) {
        return '<div class="trace-step' + (s.selected ? ' is-selected' : '') + '" data-trace-step="' + i + '" role="button" tabindex="0">' +
          '<span class="trace-node"></span>' +
          '<div class="t-main"><div class="t-title"><span>' + esc(s.title) + '</span><span class="t-time">' + esc(s.time) + '</span></div>' +
          '<div class="t-desc">' + esc(s.desc) + '</div></div>' +
        '</div>';
      }).join('');
      box.addEventListener('click', function (e) {
        var step = e.target.closest('[data-trace-step]');
        if (!step) return;
        $$('.trace-step', box).forEach(function (s) { s.classList.remove('is-selected'); });
        step.classList.add('is-selected');
        var d = M.traceSteps[Number(step.getAttribute('data-trace-step'))];
        var detail = $('#trace-detail');
        if (detail) {
          detail.innerHTML = '<div class="row-between" style="margin-bottom:8px"><span class="cell-main">' + esc(d.title) + '</span><span class="badge badge-info">' + esc(d.time) + '</span></div>' +
            '<div class="debug-desc" style="margin-bottom:8px">' + esc(d.desc) + '</div>' +
            '<div class="kv" style="grid-template-columns:80px 1fr;font-size:12px"><dt>步骤标识</dt><dd class="mono">' + esc(d.step) + '</dd><dt>Token 数</dt><dd class="num">' + esc(d.tokens) + '</dd></div>';
        }
      });
    }
  };

  RENDERERS['analytics-usage'] = function () {
    var tbody = $('[data-render="usageAgentTable"]');
    if (!tbody) return;
    tbody.innerHTML = M.analytics.usage.byAgent.map(function (a) {
      return '<tr>' +
        '<td class="cell-main">' + esc(a.name) + '</td>' +
        '<td class="cell-num">' + a.calls.toLocaleString('en-US') + '</td>' +
        '<td style="min-width:120px"><div class="row"><div class="progress" style="flex:1"><i style="width:' + a.share + '%"></i></div><span class="num muted" style="font-size:12px">' + a.share + '%</span></div></td>' +
        '<td class="cell-num">' + esc(a.tokens) + '</td>' +
        '<td class="cell-num">' + esc(a.cost) + '</td>' +
        '<td class="cell-num">' + esc(a.rate) + '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS['analytics-costs'] = function () {
    var tbody = $('[data-render="costModelTable"]');
    if (!tbody) return;
    tbody.innerHTML = M.analytics.costs.byModel.map(function (c) {
      return '<tr>' +
        '<td class="cell-main">' + esc(c.name) + '</td>' +
        '<td class="cell-num">' + esc(c.calls) + '</td>' +
        '<td class="cell-num">' + esc(c.cost) + '</td>' +
        '<td style="min-width:140px"><div class="row"><div class="progress" style="flex:1"><i style="width:' + c.pct + '%"></i></div><span class="num muted" style="font-size:12px">' + c.pct + '%</span></div></td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS['analytics-evaluation'] = function () {
    var dims = $('[data-render="evalDims"]');
    if (dims) {
      dims.innerHTML = M.analytics.evaluation.dims.map(function (d) {
        var tone = d.score >= d.target ? '' : ' warn';
        return '<div class="eval-dim"><span class="d-name">' + esc(d.name) + '</span>' +
          '<div class="progress' + tone + '"><i style="width:' + d.score + '%"></i></div>' +
          '<span class="d-val">' + d.score + '</span><span class="d-target">目标 ' + d.target + '</span></div>';
      }).join('');
    }
    var dist = $('[data-render="evalDist"]');
    if (dist) {
      dist.innerHTML = M.analytics.evaluation.distribution.map(function (d) {
        var color = d.star >= 4 ? 'linear-gradient(90deg,#4ea5ff,#1b6fe3)' : d.star === 3 ? 'linear-gradient(90deg,#7fc0e8,#0a9cd6)' : 'linear-gradient(90deg,#f0bc5e,#c98a18)';
        return '<div class="eval-dim"><span class="d-name">' + d.star + ' 星</span>' +
          '<div class="progress"><i style="width:' + d.pct + '%;background:' + color + '"></i></div>' +
          '<span class="d-val">' + d.pct + '%</span></div>';
      }).join('');
    }
  };

  RENDERERS['system-users'] = function () {
    var tbody = $('[data-render="usersTable"]');
    if (!tbody) return;
    tbody.innerHTML = M.users.map(function (u) {
      var initials = u.name.slice(0, 1);
      return '<tr data-filter-row data-status="' + u.status + '" data-search="' + esc(u.username + ' ' + u.name + ' ' + u.email + ' ' + u.dept + ' ' + u.roles.join(' ')) + '">' +
        '<td><div class="entity"><span class="avatar avatar-sm">' + esc(initials) + '</span><div><div class="cell-main">' + esc(u.name) + ' <span class="muted mono" style="font-weight:400">@' + esc(u.username) + '</span></div><div class="cell-sub">' + esc(u.email) + '</div></div></div></td>' +
        '<td><div class="cap-list">' + u.roles.map(function (r) { return '<span class="badge badge-outline">' + esc(r) + '</span>'; }).join('') + '</div></td>' +
        '<td>' + esc(u.dept) + '</td>' +
        '<td>' + badge(u.statusLabel, u.status === 'active' ? 'success' : 'neutral') + '</td>' +
        '<td class="muted nowrap">' + esc(u.lastLogin) + '</td>' +
        '<td class="muted nowrap">' + esc(u.created) + '</td>' +
        '<td class="col-actions">' +
          '<button class="btn-icon" type="button" data-modal="assignRole" data-perm="user:update" title="分配角色" aria-label="分配角色">' + iconSvg('shield') + '</button>' +
          '<button class="btn-icon" type="button" data-toast="打开用户编辑（原型演示）" data-perm="user:update" title="编辑" aria-label="编辑">' + iconSvg('edit') + '</button>' +
          '<button class="btn-icon" type="button" data-confirm="删除用户「' + esc(u.name) + '」后，其角色关联与登录会话将一并失效。" data-perm="user:delete" data-confirm-title="删除用户" data-confirm-text="确认删除" aria-label="删除">' + iconSvg('trash') + '</button>' +
        '</td>' +
      '</tr>';
    }).join('');
  };

  /* ---- System roles ---- */

  var DEVELOPER_PERMS = [
    'user:list', 'role:list', 'permission:list',
    'provider:list', 'provider:create', 'provider:update', 'provider:test_connection',
    'model:list', 'model:create', 'model:update',
    'prompt:list', 'prompt:create', 'prompt:update', 'prompt:publish', 'prompt:rollback',
    'knowledge:list', 'knowledge:create', 'knowledge:update', 'knowledge:upload', 'knowledge:test_retrieval',
    'tool:list', 'tool:create', 'tool:update', 'tool:toggle', 'tool:test',
    'agent:list', 'agent:create', 'agent:update', 'agent:toggle', 'agent:publish',
    'conversation:list'
  ];

  var allPermissionCodes = [];
  M.permissionGroups.forEach(function (g) {
    g.items.forEach(function (it) { allPermissionCodes.push(it.code); });
  });

  function rolePermSet(role) {
    if (role.code === 'admin') return allPermissionCodes.slice();
    if (role.code === 'operator') return M.operatorPermissions.slice();
    if (role.code === 'developer') return DEVELOPER_PERMS.slice();
    if (role.code === 'auditor') return role.perms ? role.perms.slice() : [];
    return [];
  }

  var selectedRoleCode = 'admin';
  var dirtyPerms = null;

  function renderRoleList() {
    var box = $('[data-render="roleList"]');
    if (!box) return;
    var tone = { blue: '', teal: ' tile-teal', cyan: ' tile-cyan', slate: ' tile-slate' };
    box.innerHTML = M.roles.map(function (r) {
      var selected = r.code === selectedRoleCode;
      var count = rolePermSet(r).length;
      return '<button type="button" class="role-card' + (selected ? ' is-selected' : '') + '" data-role-card="' + r.code + '">' +
        '<span class="tile' + (tone[r.color] || '') + '">' + iconSvg(r.code === 'admin' ? 'shield-check' : r.code === 'operator' ? 'user' : r.code === 'developer' ? 'code' : 'eye') + '</span>' +
        '<div class="r-main"><div class="r-name">' + esc(r.name) + ' <span class="code-chip">' + esc(r.code) + '</span></div>' +
        '<div class="r-desc">' + esc(r.desc) + '</div>' +
        '<div class="r-meta"><span>权限 ' + count + ' 项</span><span class="dot-sep">·</span><span>用户 ' + r.users + ' 人</span></div></div>' +
      '</button>';
    }).join('');
  }

  function renderRoleMatrix() {
    var head = $('[data-render="roleHead"]');
    var matrix = $('[data-render="rolePermMatrix"]');
    if (!matrix) return;
    var role = M.roles.filter(function (r) { return r.code === selectedRoleCode; })[0] || M.roles[0];
    var perms = dirtyPerms && dirtyPerms.role === role.code ? dirtyPerms.set : rolePermSet(role);
    var set = {};
    perms.forEach(function (p) { set[p] = true; });
    if (head) {
      head.innerHTML = '<span class="tile">' + iconSvg('shield') + '</span><div><div class="panel-title">' + esc(role.name) + ' <span class="code-chip">' + esc(role.code) + '</span></div><div class="panel-sub">' + esc(role.desc) + '</div></div>';
    }
    var total = 0;
    matrix.innerHTML = M.permissionGroups.map(function (g) {
      var checkedCount = g.items.filter(function (it) { return set[it.code]; }).length;
      total += checkedCount;
      return '<div class="perm-group">' +
        '<div class="perm-group-head"><span class="perm-group-name">' + iconSvg(g.icon) + esc(g.name) + '</span>' +
        '<span class="faint num" style="font-size:11px">' + checkedCount + ' / ' + g.items.length + '</span></div>' +
        '<div class="perm-list">' + g.items.map(function (it) {
          return '<label class="perm-check"><input type="checkbox" data-perm-code="' + it.code + '"' + (set[it.code] ? ' checked' : '') + (hasPerm('role:assign_permissions') ? '' : ' disabled') + '><span class="code-chip">' + it.code + '</span><span class="p-name">' + esc(it.name) + '</span></label>';
        }).join('') + '</div></div>';
    }).join('');
    var countEl = $('#rolePermCount');
    if (countEl) countEl.textContent = total + ' / 58';
  }

  RENDERERS['system-roles'] = function () {
    renderRoleList();
    renderRoleMatrix();
    var list = $('[data-render="roleList"]');
    if (list) {
      list.addEventListener('click', function (e) {
        var card = e.target.closest('[data-role-card]');
        if (!card) return;
        selectedRoleCode = card.getAttribute('data-role-card');
        dirtyPerms = null;
        renderRoleList();
        renderRoleMatrix();
        applyPermissions();
      });
    }
    var matrix = $('[data-render="rolePermMatrix"]');
    if (matrix) {
      matrix.addEventListener('change', function (e) {
        var cb = e.target.closest('[data-perm-code]');
        if (!cb) return;
        var codes = $$('[data-perm-code]', matrix).filter(function (x) { return x.checked; }).map(function (x) { return x.getAttribute('data-perm-code'); });
        dirtyPerms = { role: selectedRoleCode, set: codes };
        var countEl = $('#rolePermCount');
        if (countEl) countEl.textContent = codes.length + ' / 58';
      });
    }
  };

  RENDERERS['system-permissions'] = function () {
    var box = $('[data-render="permissionModules"]');
    if (box) {
      box.innerHTML = M.permissionGroups.map(function (g) {
        return '<div class="perm-module-card">' +
          '<div class="perm-module-head"><span class="tile">' + iconSvg(g.icon) + '</span>' +
            '<div><div class="perm-module-title">' + esc(g.name) + '</div><div class="perm-module-code">' + esc(g.module) + ':' + '</div></div>' +
            '<span class="perm-module-count">' + g.items.length + '</span></div>' +
          '<div class="perm-module-chips">' + g.items.map(function (it) {
            return '<span class="code-chip' + (g.reserved ? ' is-reserved' : '') + '" title="' + esc(it.name) + '">' + esc(it.code) + '</span>';
          }).join('') + '</div>' +
        '</div>';
      }).join('');
    }
    var wild = $('[data-render="wildcards"]');
    if (wild) {
      var mods = M.permissionGroups.filter(function (g) { return !g.reserved && g.module !== 'system'; }).map(function (g) { return g.module + ':*'; });
      wild.innerHTML = mods.map(function (c) { return '<span class="code-chip is-wildcard">' + c + '</span>'; }).join('');
    }
  };

  RENDERERS['system-api-keys'] = function () {
    var tbody = $('[data-render="apiKeysTable"]');
    if (!tbody) return;
    tbody.innerHTML = M.apiKeys.map(function (k) {
      return '<tr data-filter-row data-status="' + k.status + '" data-search="' + esc(k.name + ' ' + k.scope) + '">' +
        '<td><div class="cell-main">' + esc(k.name) + '</div><div class="cell-sub">创建于 ' + esc(k.created) + '</div></td>' +
        '<td><span class="mono cell-main">' + esc(k.prefix) + '••••••••' + esc(k.tail) + '</span> ' +
          '<button class="btn-icon" type="button" data-copy="' + esc(k.prefix + 'demo' + k.tail) + '" title="复制密钥" aria-label="复制密钥" style="width:24px;height:24px">' + iconSvg('copy') + '</button></td>' +
        '<td>' + esc(k.scope) + '</td>' +
        '<td>' + badge(k.statusLabel, k.status === 'active' ? 'success' : 'neutral') + '</td>' +
        '<td class="cell-num">' + esc(k.calls) + '</td>' +
        '<td class="muted nowrap">' + esc(k.limit) + '</td>' +
        '<td class="muted nowrap">' + esc(k.expires) + '</td>' +
        '<td class="col-actions">' +
          '<button class="btn-icon" type="button" data-confirm="' + (k.status === 'active' ? '禁用后，使用该密钥的集成将立即无法调用接口。' : '重新启用后，该密钥可继续调用接口。') + '确定继续吗？" data-confirm-title="' + (k.status === 'active' ? '禁用 API 密钥' : '启用 API 密钥') + '" data-confirm-text="确认" title="' + (k.status === 'active' ? '禁用' : '启用') + '" aria-label="切换状态">' + iconSvg(k.status === 'active' ? 'pause' : 'play') + '</button>' +
          '<button class="btn-icon" type="button" data-confirm="删除后无法恢复，所有使用该密钥的集成将立即失效。" data-confirm-title="删除 API 密钥" data-confirm-text="确认删除" aria-label="删除">' + iconSvg('trash') + '</button>' +
        '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS['system-audit'] = function () {
    var tbody = $('[data-render="auditTable"]');
    if (!tbody) return;
    var tone = { '创建': 'info', '发布': 'info', '上传': 'info', '更新': 'neutral', '分配权限': 'neutral', '删除': 'warn', '回滚': 'warn', '登录': 'success', '导出': 'outline' };
    tbody.innerHTML = M.auditLogs.map(function (l) {
      return '<tr data-filter-row data-module="' + esc(l.module) + '" data-search="' + esc(l.user + ' ' + l.action + ' ' + l.module + ' ' + l.target + ' ' + l.detail) + '">' +
        '<td class="muted nowrap num" style="font-size:12px">' + esc(l.time) + '</td>' +
        '<td><span class="cell-main">' + esc(l.user) + '</span></td>' +
        '<td>' + badge(l.action, tone[l.action] || 'neutral', false) + '</td>' +
        '<td class="nowrap">' + esc(l.module) + '</td>' +
        '<td><div class="cell-main" style="font-weight:500">' + esc(l.target) + '</div><div class="cell-sub">' + esc(l.detail) + '</div></td>' +
        '<td class="mono muted">' + esc(l.ip) + '</td>' +
      '</tr>';
    }).join('');
  };

  RENDERERS['system-alerts'] = function () {
    var box = $('[data-render="alertRulesList"]');
    if (!box) return;
    box.innerHTML = M.alertRules.map(function (r) {
      return '<div class="list-row" data-filter-row data-search="' + esc(r.name + ' ' + r.metric) + '">' +
        '<span class="tile' + (r.levelTone === 'warn' ? ' tile-amber' : r.levelTone === 'info' ? ' tile-cyan' : ' tile-amber') + '">' + iconSvg('bell') + '</span>' +
        '<div class="list-main">' +
          '<div class="row"><span class="list-title">' + esc(r.name) + '</span>' + badge(r.level, r.levelTone === 'amber' ? 'warn' : r.levelTone === 'info' ? 'info' : 'warn') + '</div>' +
          '<div class="list-sub"><span class="mono">' + esc(r.metric + ' ' + r.op + ' ' + r.threshold) + '</span> · 持续 ' + esc(r.duration) + ' · 通知：' + esc(r.channels.join(' / ')) + '</div>' +
        '</div>' +
        '<div class="rank-metric" style="min-width:110px"><div class="m-val" style="font-size:12px">' + esc(r.lastTrigger) + '</div><div class="m-label">最近触发 · 共 ' + r.triggerCount + ' 次</div></div>' +
        '<button type="button" class="switch' + (r.status === 'on' ? ' is-on' : '') + '" role="switch" aria-checked="' + (r.status === 'on') + '" aria-label="启用规则 ' + esc(r.name) + '" data-switch data-switch-name="' + esc(r.name) + '"></button>' +
        '<button class="btn-icon" type="button" data-toast="打开规则编辑（原型演示）" aria-label="编辑">' + iconSvg('edit') + '</button>' +
      '</div>';
    }).join('');
  };

  /* ---- Agent versions ---- */

  var selectedVersion = 0;

  RENDERERS['agent-versions'] = function () {
    var box = $('[data-render="agentVersions"]');
    if (!box) return;
    function draw() {
      box.innerHTML = M.agentVersions.map(function (v, idx) {
        return '<div class="version-card' + (idx === selectedVersion ? ' is-selected' : '') + (v.current ? ' is-current' : '') + '" data-version-idx="' + idx + '" role="button" tabindex="0">' +
          '<span class="v-badge">' + esc(v.version) + '</span>' +
          '<div class="v-main"><div class="v-title">' + esc(v.version) + (v.current ? ' <span class="badge badge-success"><i class="dot"></i>当前版本</span>' : '') + '</div>' +
          '<div class="v-meta">' + esc(v.time) + ' · 发布人 ' + esc(v.author) + '</div>' +
          '<div class="v-note">' + esc(v.note) + '</div></div>' +
        '</div>';
      }).join('');
      var v = M.agentVersions[selectedVersion];
      var cur = M.agentVersions[0];
      var diff = $('#version-diff');
      if (diff && v) {
        var rows = [
          { k: '模型', a: v.model, b: cur.model },
          { k: 'Temperature', a: v.temperature, b: cur.temperature },
          { k: 'Max Tokens', a: v.tokens, b: cur.tokens },
          { k: 'System Prompt', a: v.version === 'v1.0' ? '基础客服提示词' : '含知识库引用与兜底话术', b: '含知识库引用与兜底话术' }
        ];
        diff.innerHTML = '<div class="row-between" style="margin-bottom:10px"><div><div class="panel-title">' + esc(v.version) + ' 配置快照</div><div class="panel-sub">' + esc(v.note) + '</div></div>' +
          (v.current ? '' : '<button type="button" class="btn btn-warn btn-sm" data-confirm="回滚后，Agent 的当前配置将恢复为 ' + esc(v.version) + ' 的内容，并生成一条新的当前版本记录。" data-confirm-title="回滚版本" data-confirm-text="确认回滚"><span>' + iconSvg('rotate-ccw', 'icon-sm') + '</span>回滚到此版本</button>') +
          '</div>' +
          rows.map(function (r) {
            var changed = r.a !== r.b;
            return '<div class="diff-row"><span class="d-key">' + esc(r.k) + '</span>' +
              '<span class="' + (changed ? 'diff-old' : 'diff-new') + '">' + esc(r.a) + '</span>' +
              '<span class="' + (changed ? 'diff-new' : 'diff-new') + '">' + esc(r.b) + '</span></div>';
          }).join('') +
          '<div class="row faint" style="margin-top:10px;font-size:11.5px"><span>左侧为所选版本</span><span class="dot-sep">·</span><span>右侧为当前版本（' + esc(cur.version) + '）</span></div>';
      }
    }
    draw();
    box.addEventListener('click', function (e) {
      var card = e.target.closest('[data-version-idx]');
      if (!card) return;
      selectedVersion = Number(card.getAttribute('data-version-idx'));
      draw();
    });
  };

  /* ---- Prompt editor ---- */

  var varSamples = {
    company: '辰光科技',
    user_type: '新客户',
    knowledge: '【文档 1】退换货政策：签收后 7 天内可申请无理由退换…',
    policy_version: '2026-12',
    product: '辰光 Agent 平台',
    audience: '企业 IT 负责人',
    selling_point: '统一管控与权限隔离',
    period: '2026 年 11 月',
    data: '调用量 125,678 次，环比 +12.5%',
    language: 'TypeScript',
    focus: '安全性与边界条件',
    source_lang: '中文',
    target_lang: '英语',
    tone: '专业',
    schema: 'users(id, username, email, is_active)',
    question: '统计近 7 天活跃用户数',
    dialect: 'MySQL 8',
    role: '客户成功经理',
    sender: '合作方项目负责人',
    intent: '确认交付时间'
  };

  function initPromptEditor() {
    var ta = $('#prompt-content');
    var preview = $('[data-render="promptPreview"]');
    var gutter = $('#editor-gutter');
    var counter = $('#prompt-count');
    if (!ta) return;
    if (!ta.value) ta.value = M.promptContent;

    function update() {
      var val = ta.value;
      if (gutter) {
        var lines = val.split('\n').length;
        var html = '';
        for (var i = 1; i <= lines; i++) html += i + '<br>';
        gutter.innerHTML = html;
      }
      if (counter) counter.textContent = val.length + ' 字符 · ' + val.split('\n').length + ' 行';
      if (preview) {
        var safe = esc(val);
        var rendered = safe.replace(/\{\{\s*([\w]+)\s*\}\}/g, function (all, name) {
          return '<span class="hl">' + esc(varSamples[name] || '{{' + name + '}}') + '</span>';
        });
        preview.innerHTML = rendered;
      }
    }
    ta.addEventListener('input', update);
    update();
  }

  /* ---- Login ---- */

  function initLogin() {
    var box = $('#captcha-box');
    var form = $('#login-form');
    var errorEl = $('#login-error');
    var code = '';

    function genCaptcha() {
      var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      code = '';
      for (var i = 0; i < 4; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
      if (!box) return;
      var lines = '';
      for (var k = 0; k < 4; k++) {
        var x1 = Math.random() * 112, y1 = Math.random() * 42, x2 = Math.random() * 112, y2 = Math.random() * 42;
        lines += '<line x1="' + x1.toFixed(0) + '" y1="' + y1.toFixed(0) + '" x2="' + x2.toFixed(0) + '" y2="' + y2.toFixed(0) + '" stroke="#9EC4EE" stroke-width="1" opacity=".5"/>';
      }
      var text = '';
      for (var j = 0; j < 4; j++) {
        var x = 16 + j * 23 + (Math.random() * 4 - 2);
        var y = 28 + (Math.random() * 6 - 3);
        var rot = Math.random() * 24 - 12;
        text += '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-family="Cascadia Mono, Consolas, monospace" font-size="21" font-weight="700" fill="' + (j % 2 ? '#155FC8' : '#1B6FE3') + '" transform="rotate(' + rot.toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')">' + code.charAt(j) + '</text>';
      }
      box.innerHTML = '<svg viewBox="0 0 112 42" role="img" aria-label="图形验证码">' + lines + text + '</svg>';
    }

    genCaptcha();
    if (box) {
      box.addEventListener('click', function () {
        genCaptcha();
        showToast('验证码已刷新');
      });
    }

    function showError(msg) {
      if (!errorEl) return;
      errorEl.innerHTML = iconSvg('alert-triangle') + '<span>' + esc(msg) + '</span>';
      errorEl.classList.add('is-visible');
    }

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (errorEl) errorEl.classList.remove('is-visible');
        var u = ($('#login-username') || {}).value || '';
        var p = ($('#login-password') || {}).value || '';
        var c = ($('#login-captcha') || {}).value || '';
        if (!u.trim() || !p) return showError('请输入用户名和密码');
        if (!c.trim()) return showError('请输入验证码');
        if (c.trim().toUpperCase() !== code) {
          showError('验证码错误，请重新输入');
          genCaptcha();
          var ci = $('#login-captcha');
          if (ci) ci.value = '';
          return;
        }
        var btn = $('#login-submit');
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = '登录中…';
        }
        window.setTimeout(function () {
          window.location.href = 'index.html';
        }, 520);
      });
    }
  }

  /* ---- Chat console (agent test) ---- */

  function initAgentTest() {
    var form = $('#chat-form');
    var input = $('#chat-input');
    var log = $('#chat-log');
    if (!form || !input || !log) return;

    function append(role, text, cite) {
      var wrap = document.createElement('div');
      wrap.className = 'msg ' + role;
      if (role === 'user') {
        wrap.innerHTML = '<span class="msg-avatar">管</span><div><div class="msg-bubble">' + esc(text) + '</div></div>';
      } else {
        wrap.innerHTML = '<span class="msg-avatar">' + iconSvg('bot') + '</span><div><div class="msg-bubble">' + text + '</div>' +
          (cite ? '<div class="msg-cite">' + cite + '</div>' : '') +
          '<div class="msg-meta"><span>GPT-4o</span><span>·</span><span>1.2s</span><span>·</span><span>316 tokens</span></div></div>';
      }
      log.appendChild(wrap);
      log.scrollTop = log.scrollHeight;
    }

    function send(text) {
      var q = text.trim();
      if (!q) return;
      append('user', q);
      input.value = '';
      window.setTimeout(function () {
        append('assistant', '已为您查询到售后工单 <b>#TK-20261218-042</b>，当前状态为「已签收，等待退款审核」。根据退换货政策，签收后 7 天内可申请无理由退换，预计退款将在审核通过后 1–3 个工作日内原路退回。',
          '<b>引用来源</b>：知识库《客服问答库》· 分段 #12（相似度 0.92） · 调用工具：工单查询');
        showToast('已生成模拟回复', 'success');
      }, 480);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      send(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send(input.value);
      }
    });
    $$('[data-quick-question]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (input) input.value = btn.getAttribute('data-quick-question');
        send(btn.getAttribute('data-quick-question'));
      });
    });
  }

  /* ---- Model / tool fake runners ---- */

  function fakeRun(btn, opts) {
    if (!btn) return;
    var original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = opts.running || '执行中…';
    window.setTimeout(function () {
      btn.disabled = false;
      btn.innerHTML = original;
      if (opts.onDone) opts.onDone();
      showToast(opts.toast || '执行完成', 'success');
    }, 460);
  }

  function initModelTest() {
    var btn = $('#model-run');
    if (!btn) return;
    btn.addEventListener('click', function () {
      fakeRun(btn, {
        running: '生成中…',
        toast: '模型响应完成（原型演示）',
        onDone: function () {
          var out = $('#model-output');
          if (out) {
            out.innerHTML = '<div class="msg-bubble" style="background:#f7fbff;border-color:#dbe8f6;color:var(--ink-2)">辰光 Agent 平台支持按「用户 → 角色 → 权限」链路进行细粒度访问控制，所有受保护接口统一挂载 <code>require_permission</code>；认证失败返回 HTTP 401，无权限返回 HTTP 403，并在前端隐藏无权限入口。</div>' +
              '<div class="msg-meta"><span>首字延迟 420 ms</span><span>·</span><span>总耗时 1.32 s</span><span>·</span><span>输入 286 tokens</span><span>·</span><span>输出 112 tokens</span></div>';
          }
        }
      });
    });
  }

  function initToolDetail() {
    var btn = $('#tool-run');
    if (!btn) return;
    btn.addEventListener('click', function () {
      fakeRun(btn, {
        running: '调用中…',
        toast: '工具调用成功（原型演示）',
        onDone: function () {
          var out = $('#tool-output');
          if (out) {
            out.innerHTML = '<span class="code-dim">// HTTP 200 · 320 ms</span>\n{\n  <span class="code-key">"city"</span>: <span class="code-str">"上海"</span>,\n  <span class="code-key">"date"</span>: <span class="code-str">"2026-12-18"</span>,\n  <span class="code-key">"condition"</span>: <span class="code-str">"晴"</span>,\n  <span class="code-key">"temperature"</span>: <span class="code-str">"8°C ~ 15°C"</span>,\n  <span class="code-key">"aqi"</span>: 42\n}';
          }
          var badgeEl = $('#tool-latency');
          if (badgeEl) badgeEl.textContent = '320 ms';
        }
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Charts                                                              */
  /* ------------------------------------------------------------------ */

  var COLORS = ['#1B6FE3', '#4EA5FF', '#0A9CD6', '#0C9880', '#A9C6E8', '#7FC4E8'];

  var CHART_SPECS = {
    dashboardTrend: function (el) {
      var t = M.dashboard.trend;
      Charts.line(el, {
        labels: t.labels,
        height: 238,
        series: [
          { name: '本周调用', values: t.current, color: '#1B6FE3', area: true, width: 2.4 },
          { name: '上周调用', values: t.previous, color: '#A9C6E8', dashed: true, width: 1.7, dots: false }
        ]
      });
    },
    agentSuccessTrend: function (el) {
      Charts.line(el, {
        labels: ['12-12', '12-13', '12-14', '12-15', '12-16', '12-17', '12-18'],
        height: 158,
        min: 96,
        max: 100,
        padLeft: 34,
        legend: false,
        yTicks: 4,
        yFormat: function (v) { return v.toFixed(0) + '%'; },
        series: [{ name: '成功率', values: [97.1, 97.4, 97.0, 97.8, 98.2, 98.3, 98.5], color: '#0C9880', area: true }]
      });
    },
    monitorCalls: function (el) {
      Charts.bars(el, {
        labels: ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'],
        height: 208,
        legend: false,
        padLeft: 38,
        series: [{ name: '调用量', values: [420, 310, 260, 380, 860, 1280, 1120, 1460, 1320, 1180, 920, 640], color: '#2E82F2' }]
      });
    },
    monitorLatency: function (el) {
      Charts.line(el, {
        labels: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'],
        height: 208,
        padLeft: 38,
        yFormat: function (v) { return v.toFixed(1) + 's'; },
        yTicks: 4,
        series: [
          { name: 'P50', values: [0.9, 0.8, 1.0, 1.1, 1.2, 1.0], color: '#1B6FE3', area: true },
          { name: 'P95', values: [2.1, 2.0, 2.6, 3.2, 3.8, 2.7], color: '#0A9CD6', dashed: true, dots: false }
        ]
      });
    },
    usageTrend: function (el) {
      var u = M.analytics.usage;
      Charts.line(el, {
        labels: u.dailyLabels,
        height: 244,
        legend: false,
        maxLabels: 7,
        series: [{ name: '调用量', values: u.dailyCalls, color: '#1B6FE3', area: true, width: 2.4 }]
      });
    },
    usageDonut: function (el) {
      Charts.donut(el, {
        items: M.analytics.usage.modelShare,
        centerValue: '45.68M',
        centerLabel: 'Token 用量',
        size: 164,
        thickness: 17
      });
    },
    costTrend: function (el) {
      var c = M.analytics.costs;
      Charts.bars(el, {
        labels: c.dailyLabels,
        height: 236,
        stacked: true,
        padLeft: 42,
        yFormat: function (v) { return '¥' + Math.round(v); },
        series: [
          { name: '模型调用', values: c.dailyModel, color: '#1B6FE3' },
          { name: '工具调用', values: c.dailyTool, color: '#4EA5FF' },
          { name: '存储与其他', values: c.dailyStorage, color: '#8FD0EA' }
        ]
      });
    },
    costDonut: function (el) {
      var c = M.analytics.costs;
      Charts.donut(el, {
        items: c.byModel.map(function (m, i) { return { label: m.name, value: m.pct, color: COLORS[i % COLORS.length] }; }),
        centerValue: '¥1,235',
        centerLabel: '本月费用',
        size: 164,
        thickness: 17
      });
    },
    evalRadar: function (el) {
      var e = M.analytics.evaluation;
      Charts.radar(el, {
        size: 268,
        axes: e.radarAxes,
        series: [
          { name: '当前评分', values: e.radarCurrent, color: '#1B6FE3', fill: 'rgba(27,111,227,0.18)' },
          { name: '目标基线', values: e.radarTarget, color: '#0C9880', fill: 'rgba(12,152,128,0.05)', dashed: true, dots: false }
        ]
      });
    },
    evalTrend: function (el) {
      var e = M.analytics.evaluation;
      Charts.line(el, {
        labels: e.trendLabels,
        height: 208,
        min: 4.0,
        max: 5.0,
        legend: false,
        padLeft: 34,
        yFormat: function (v) { return v.toFixed(1); },
        series: [{ name: '平均满意度', values: e.trendValues, color: '#1B6FE3', area: true }]
      });
    }
  };

  function initCharts() {
    $$('[data-chart]').forEach(function (el) {
      var key = el.getAttribute('data-chart');
      if (CHART_SPECS[key]) {
        try { CHART_SPECS[key](el); } catch (e) { /* keep page usable */ }
      }
    });
    $$('[data-spark]').forEach(function (el) {
      var key = el.getAttribute('data-spark');
      var vals = (M.dashboard.spark || {})[key];
      if (vals) Charts.spark(el, { values: vals, color: el.getAttribute('data-color') || '#1B6FE3', w: 78, h: 28 });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Modals registry                                                     */
  /* ------------------------------------------------------------------ */

  function fieldHtml(label, placeholder, span2) {
    return '<div class="field' + (span2 ? ' span-2' : '') + '"><label class="label">' + label + '</label><input class="input" type="text" placeholder="' + placeholder + '"></div>';
  }

  var MODALS = {
    user: {
      title: '新建用户',
      confirmText: '创建用户',
      body: '<div class="form-grid">' +
        fieldHtml('用户名 <span class="req">*</span>', '请输入登录用户名') +
        fieldHtml('姓名', '请输入真实姓名') +
        fieldHtml('邮箱 <span class="req">*</span>', 'name@example.com', true) +
        fieldHtml('初始密码 <span class="req">*</span>', '至少 6 位字符') +
        '<div class="field"><label class="label">角色</label><select class="select"><option>运营人员</option><option>开发者</option><option>管理员</option><option>审计员</option></select></div>' +
        '</div><div class="callout" style="margin-top:12px">' + iconSvg('info') + '<span>新用户默认启用，首次登录后建议修改密码。</span></div>',
      toast: '用户已创建（原型演示）'
    },
    apikey: {
      title: '生成 API 密钥',
      confirmText: '生成密钥',
      body: '<div class="form-grid">' + fieldHtml('密钥名称 <span class="req">*</span>', '例如：生产环境集成', true) +
        '<div class="field"><label class="label">权限范围</label><select class="select"><option>Agent 调用 + 只读</option><option>对话日志只读</option><option>全部（沙箱）</option></select></div>' +
        '<div class="field"><label class="label">限流</label><select class="select"><option>120 次/分</option><option>60 次/分</option><option>20 次/分</option></select></div>' +
        fieldHtml('有效期至', '2027-06-30', true) + '</div>' +
        '<div class="callout callout-warn" style="margin-top:12px">' + iconSvg('alert-triangle') + '<span>密钥仅在创建时完整展示一次，请妥善保存。</span></div>',
      toast: 'API 密钥已生成（原型演示）'
    },
    provider: {
      title: '添加模型供应商',
      confirmText: '保存供应商',
      body: '<div class="form-grid">' +
        fieldHtml('供应商名称 <span class="req">*</span>', '例如：OpenAI', true) +
        '<div class="field"><label class="label">类型</label><select class="select"><option>openai</option><option>anthropic</option><option>aliyun</option><option>azure</option><option>local</option><option>custom</option></select></div>' +
        fieldHtml('服务端点', 'https://api.example.com/v1') +
        fieldHtml('API Key', 'sk-...', true) + '</div>',
      toast: '供应商已添加（原型演示）'
    },
    assignRole: {
      title: '分配角色',
      confirmText: '保存角色',
      body: '<div class="stack-sm">' + M.roles.map(function (r) {
        return '<label class="perm-check" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px"><input type="checkbox"' + (r.code === 'operator' ? ' checked' : '') + '><span class="cell-main" style="font-size:13px">' + esc(r.name) + '</span><span class="code-chip">' + esc(r.code) + '</span></label>';
      }).join('') + '</div>',
      toast: '角色分配已保存（原型演示）'
    },
    rule: {
      title: '新建告警规则',
      confirmText: '创建规则',
      body: '<div class="form-grid">' + fieldHtml('规则名称 <span class="req">*</span>', '例如：Agent 错误率过高', true) +
        '<div class="field"><label class="label">监控指标</label><select class="select"><option>agent_error_rate</option><option>llm_p95_latency</option><option>token_quota_usage</option><option>daily_cost</option></select></div>' +
        '<div class="field"><label class="label">阈值</label><input class="input" placeholder="例如：10%"></div>' +
        fieldHtml('持续时长', '例如：5 分钟') +
        '<div class="field"><label class="label">通知渠道</label><select class="select"><option>邮件</option><option>钉钉</option><option>站内信</option></select></div>' +
        '</div>',
      toast: '告警规则已创建（原型演示）'
    }
  };

  /* ------------------------------------------------------------------ */
  /* Global event binding                                                */
  /* ------------------------------------------------------------------ */

  function bindGlobalEvents() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.closest) return;

      var toastBtn = t.closest('[data-toast]');
      if (toastBtn) {
        showToast(toastBtn.getAttribute('data-toast'), toastBtn.getAttribute('data-tone') || '');
      }

      var copyBtn = t.closest('[data-copy]');
      if (copyBtn) {
        var text = copyBtn.getAttribute('data-copy');
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
        } catch (err) { /* ignore */ }
        showToast('密钥已复制到剪贴板', 'success');
      }

      var confirmBtn = t.closest('[data-confirm]');
      if (confirmBtn) {
        confirmModal(
          confirmBtn.getAttribute('data-confirm-title') || '确认操作',
          confirmBtn.getAttribute('data-confirm'),
          confirmBtn.getAttribute('data-confirm-text') || '确认',
          function () { showToast('操作已执行（原型演示）', 'success'); }
        );
      }

      var modalBtn = t.closest('[data-modal]');
      if (modalBtn) {
        var mod = MODALS[modalBtn.getAttribute('data-modal')];
        if (mod) {
          openModal({
            title: mod.title, body: mod.body, confirmText: mod.confirmText,
            onConfirm: function () { showToast(mod.toast, 'success'); }
          });
        }
      }

      var sw = t.closest('[data-switch]');
      if (sw) {
        sw.classList.toggle('is-on');
        var on = sw.classList.contains('is-on');
        sw.setAttribute('aria-checked', String(on));
        showToast((sw.getAttribute('data-switch-name') || '状态') + (on ? ' 已启用' : ' 已停用'), on ? 'success' : '');
      }

      var roleBtn = t.closest('[data-role-switch]');
      if (roleBtn) {
        var role = roleBtn.getAttribute('data-role-switch');
        if (role === getRole()) return;
        setRole(role);
        var bodyPerm = document.body.getAttribute('data-required-perm');
        if (bodyPerm && !hasPerm(bodyPerm)) {
          window.location.href = 'forbidden.html';
          return;
        }
        renderShell(document.body.getAttribute('data-page'));
        applyPermissions();
        showToast(role === 'operator' ? '已切换为运营人员（只读视图）' : '已切换为管理员（全部权限）', 'success');
      }

      var navToggle = t.closest('[data-nav-toggle]');
      if (navToggle) {
        document.body.classList.toggle('nav-open');
      }

      var chipBtn = t.closest('[data-list-chip]');
      if (chipBtn) {
        var group = chipBtn.getAttribute('data-list-chip-group');
        $$('[data-list-chip-group="' + group + '"]', chipBtn.closest('[data-list-scope]') || document).forEach(function (c) {
          c.classList.remove('is-active');
        });
        chipBtn.classList.add('is-active');
        filterScope(chipBtn.closest('[data-list-scope]'));
      }

      var settingsBtn = t.closest('[data-settings-nav]');
      if (settingsBtn) {
        $$('[data-settings-nav]').forEach(function (b) { b.classList.remove('is-active'); });
        settingsBtn.classList.add('is-active');
        var target = settingsBtn.getAttribute('data-settings-nav');
        var section = $('#' + target);
        if (section && section.scrollIntoView) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    document.addEventListener('input', function (e) {
      var t = e.target;
      if (t.matches && (t.matches('[data-list-search]') || t.matches('[data-list-select]'))) {
        filterScope(t.closest('[data-list-scope]'));
      }
      if (t.matches && t.matches('.range')) {
        var min = Number(t.min || 0), max = Number(t.max || 100), val = Number(t.value);
        t.style.setProperty('--fill', ((val - min) / (max - min) * 100) + '%');
        var out = t.getAttribute('data-range-output');
        if (out) {
          var target = $(out);
          if (target) target.textContent = t.getAttribute('data-range-suffix') ? val + t.getAttribute('data-range-suffix') : val;
        }
      }
    });

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (t.matches && t.matches('[data-list-select]')) filterScope(t.closest('[data-list-scope]'));
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  function debounce(fn, wait) {
    var timer;
    return function () {
      clearTimeout(timer);
      timer = setTimeout(fn, wait);
    };
  }

  document.addEventListener('DOMContentLoaded', function () {
    var body = document.body;
    var page = body.getAttribute('data-page') || '';

    if (body.getAttribute('data-layout') === 'auth') {
      hydrateIcons(document);
      initLogin();
      return;
    }

    var required = body.getAttribute('data-required-perm');
    if (required && !hasPerm(required)) {
      window.location.replace('forbidden.html');
      return;
    }

    renderShell(page);
    if (RENDERERS[page]) {
      try { RENDERERS[page](); } catch (e) { console.error('render error:', page, e); }
    }
    hydrateIcons(document);
    applyPermissions();
    bindGlobalEvents();

    if (page === 'prompt-create') initPromptEditor();
    if (page === 'agent-test') initAgentTest();
    if (page === 'model-test') initModelTest();
    if (page === 'tool-detail') initToolDetail();

    var qs = window.location.search || '';
    var isEdit = qs.indexOf('mode=edit') !== -1 || qs.indexOf('id=') !== -1;
    if (isEdit) {
      var h1 = $('.page-head h1');
      if (h1 && h1.textContent.indexOf('新建') !== -1) h1.textContent = h1.textContent.replace('新建', '编辑');
      if (page === 'prompt-create' && document.title.indexOf('新建') !== -1) document.title = document.title.replace('新建', '编辑');
      $$('[data-edit-only]').forEach(function (el) { el.hidden = false; });
    } else if (page === 'prompt-create') {
      $$('[data-edit-only]').forEach(function (el) { el.hidden = true; });
    }

    initCharts();
    window.addEventListener('resize', debounce(function () { initCharts(); }, 180));

    $$('.range').forEach(function (r) {
      var min = Number(r.min || 0), max = Number(r.max || 100), val = Number(r.value);
      r.style.setProperty('--fill', ((val - min) / (max - min) * 100) + '%');
    });
  });
})();
