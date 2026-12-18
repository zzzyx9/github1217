/* 辰光 Agent · Prototype mock data (pure front-end, no network) */
(function () {
  'use strict';

  var OPERATOR_PERMISSIONS = [
    'user:list', 'role:list', 'permission:list', 'provider:list', 'model:list',
    'prompt:list', 'knowledge:list', 'tool:list', 'agent:list',
    'conversation:list', 'conversation:detail', 'analytics:view'
  ];

  var dashboard = {
    stats: {
      calls: 12847,
      callsTrend: 12.5,
      tokens: '2.3M',
      tokensTrend: 8.3,
      cost: '1,234',
      costTrend: 5.2,
      activeAgents: 6,
      totalAgents: 8
    },
    trend: {
      labels: ['12-12', '12-13', '12-14', '12-15', '12-16', '12-17', '12-18'],
      current: [10234, 11456, 9876, 12345, 11234, 13456, 12847],
      previous: [9430, 10820, 10240, 11080, 10560, 12110, 11890]
    },
    spark: {
      calls: [9, 10, 10.5, 9.8, 11.2, 11.8, 12.8],
      tokens: [1.8, 1.9, 2.05, 1.95, 2.1, 2.2, 2.3],
      cost: [980, 1020, 1080, 1040, 1120, 1180, 1234],
      agents: [7, 7, 8, 8, 8, 9, 8]
    },
    quotas: [
      { name: 'Token 月度配额', used: '780K', total: '1,000K', pct: 78, warn: true },
      { name: '对象存储空间', used: '6.2 GB', total: '10 GB', pct: 62, warn: false },
      { name: '并发连接数', used: '40 / 100', total: '', pct: 40, warn: false },
      { name: '知识库数量', used: '6 个', total: '20 个', pct: 30, warn: false }
    ],
    topAgents: [
      { id: '1', name: '智能客服 Agent', type: '对话型', calls: 12847, rate: '98.5%', latency: '1.2s' },
      { id: '2', name: '代码审查 Agent', type: '工具型', calls: 8234, rate: '97.1%', latency: '3.5s' },
      { id: '3', name: '数据分析 Agent', type: '分析型', calls: 5632, rate: '95.2%', latency: '5.8s' },
      { id: '6', name: '翻译助手 Agent', type: '对话型', calls: 4521, rate: '99.1%', latency: '0.8s' },
      { id: '4', name: '内容创作 Agent', type: '创作型', calls: 3876, rate: '92.8%', latency: '2.1s' }
    ],
    alerts: [
      { id: 'a1', level: 'warn', message: '邮件处理 Agent 错误率超过 10%', time: '14:32', status: 'active' },
      { id: 'a2', level: 'warn', message: 'Token 月度配额已使用 78%', time: '13:15', status: 'active' },
      { id: 'a3', level: 'info', message: '产品文档知识库 RAG 索引更新完成', time: '12:00', status: 'resolved' },
      { id: 'a4', level: 'info', message: '数据分析 Agent 连接超时，已自动重试恢复', time: '11:30', status: 'resolved' },
      { id: 'a5', level: 'ok', message: '系统自动备份完成（chenguang.db）', time: '10:45', status: 'resolved' }
    ]
  };

  var agents = [
    { id: '1', name: '智能客服 Agent', desc: '7×24 小时处理售前售后咨询，融合知识库检索与工单工具', type: 'conversation', typeLabel: '对话型', model: 'GPT-4o', status: 'active', statusLabel: '运行中', calls: 12847, rate: '98.5%', latency: '1.2s', version: 'v1.2', updated: '12-18 14:30', icon: 'message' },
    { id: '2', name: '代码审查 Agent', desc: '自动检查代码质量、安全隐患与团队规范符合度', type: 'tool', typeLabel: '工具型', model: 'Claude 3.5 Sonnet', status: 'active', statusLabel: '运行中', calls: 8234, rate: '97.1%', latency: '3.5s', version: 'v2.0', updated: '12-18 11:02', icon: 'code' },
    { id: '3', name: '数据分析 Agent', desc: '读取业务数据表并生成可视化分析结论与周报', type: 'analysis', typeLabel: '分析型', model: 'GPT-4o', status: 'active', statusLabel: '运行中', calls: 5632, rate: '95.2%', latency: '5.8s', version: 'v1.4', updated: '12-17 17:45', icon: 'chart' },
    { id: '4', name: '内容创作 Agent', desc: '根据品牌语调生成营销文案、社媒内容与活动方案', type: 'creative', typeLabel: '创作型', model: 'Qwen-72B-Chat', status: 'active', statusLabel: '运行中', calls: 3876, rate: '92.8%', latency: '2.1s', version: 'v1.1', updated: '12-17 15:20', icon: 'sparkles' },
    { id: '5', name: '工单流转 Agent', desc: '识别工单意图并自动分派至对应处理队列与负责人', type: 'workflow', typeLabel: '工作流', model: 'GPT-4o', status: 'active', statusLabel: '运行中', calls: 3214, rate: '96.4%', latency: '1.8s', version: 'v1.0', updated: '12-16 09:40', icon: 'workflow' },
    { id: '6', name: '翻译助手 Agent', desc: '支持 32 种语言互译，保留术语表与行文风格', type: 'conversation', typeLabel: '对话型', model: 'GPT-3.5 Turbo', status: 'active', statusLabel: '运行中', calls: 4521, rate: '99.1%', latency: '0.8s', version: 'v1.3', updated: '12-15 18:10', icon: 'globe' },
    { id: '7', name: '邮件处理 Agent', desc: '自动归类、摘要客户邮件并生成回复草稿', type: 'workflow', typeLabel: '工作流', model: 'Claude 3.5 Haiku', status: 'inactive', statusLabel: '已停用', calls: 2342, rate: '91.6%', latency: '2.4s', version: 'v1.0', updated: '12-14 10:12', icon: 'mail' },
    { id: '8', name: '合同审阅 Agent', desc: '提取合同关键条款并标注潜在风险点（草稿）', type: 'analysis', typeLabel: '分析型', model: 'GPT-4 Turbo', status: 'draft', statusLabel: '草稿', calls: 0, rate: '—', latency: '—', version: 'v0.9', updated: '12-13 16:55', icon: 'file-text' }
  ];

  var agentVersions = [
    { version: 'v1.2', current: true, time: '2026-12-18 14:30', author: 'admin', note: '优化售后场景回答策略，新增工单查询工具与转人工兜底话术。', model: 'GPT-4o', temperature: '0.7', tokens: '2048' },
    { version: 'v1.1', current: false, time: '2026-12-10 11:05', author: 'zhangsan', note: '绑定《客服问答库》，开启混合检索；补充推荐问题。', model: 'GPT-4o', temperature: '0.7', tokens: '2048' },
    { version: 'v1.0', current: false, time: '2026-12-01 09:20', author: 'admin', note: '首次发布：接入 GPT-4o 与基础系统提示词。', model: 'GPT-4 Turbo', temperature: '0.8', tokens: '1024' }
  ];

  var models = [
    { id: 'm1', name: 'GPT-4o', modelId: 'gpt-4o', provider: 'OpenAI', caps: ['function_call', 'vision', 'streaming'], context: '128K', input: '$2.50', output: '$10.00', isDefault: true, status: 'available', statusLabel: '可用' },
    { id: 'm2', name: 'GPT-4 Turbo', modelId: 'gpt-4-turbo', provider: 'OpenAI', caps: ['function_call', 'vision', 'streaming'], context: '128K', input: '$10.00', output: '$30.00', isDefault: false, status: 'available', statusLabel: '可用' },
    { id: 'm3', name: 'Claude 3.5 Sonnet', modelId: 'claude-3-5-sonnet', provider: 'Anthropic', caps: ['function_call', 'vision', 'streaming'], context: '200K', input: '$3.00', output: '$15.00', isDefault: false, status: 'available', statusLabel: '可用' },
    { id: 'm4', name: 'Claude 3.5 Haiku', modelId: 'claude-3-5-haiku', provider: 'Anthropic', caps: ['function_call', 'streaming'], context: '200K', input: '$0.80', output: '$4.00', isDefault: false, status: 'available', statusLabel: '可用' },
    { id: 'm5', name: 'Qwen-72B-Chat', modelId: 'qwen-72b-chat', provider: '阿里云', caps: ['function_call', 'streaming'], context: '32K', input: '¥2.00', output: '¥6.00', isDefault: false, status: 'available', statusLabel: '可用' },
    { id: 'm6', name: 'text-embedding-3', modelId: 'text-embedding-3-large', provider: 'OpenAI', caps: ['embedding'], context: '8K', input: '$0.13', output: '—', isDefault: false, status: 'available', statusLabel: '可用' }
  ];

  var providers = [
    { id: 'p1', name: 'OpenAI', type: 'openai', mark: 'OA', tone: 'blue', status: 'connected', statusLabel: '已连接', endpoint: 'https://api.openai.com/v1', latency: '182 ms', modelCount: 3, key: 'sk-••••••••••••7f2a' },
    { id: 'p2', name: 'Anthropic', type: 'anthropic', mark: 'AN', tone: 'teal', status: 'connected', statusLabel: '已连接', endpoint: 'https://api.anthropic.com', latency: '214 ms', modelCount: 2, key: 'sk-ant-••••••••c41d' },
    { id: 'p3', name: '阿里云百炼', type: 'aliyun', mark: 'AL', tone: 'amber', status: 'connected', statusLabel: '已连接', endpoint: 'https://dashscope.aliyuncs.com/api/v1', latency: '96 ms', modelCount: 1, key: 'sk-••••••••••••9b3e' },
    { id: 'p4', name: 'Azure OpenAI', type: 'azure', mark: 'AZ', tone: 'cyan', status: 'disconnected', statusLabel: '未连接', endpoint: 'https://chenguang-east.openai.azure.com', latency: '—', modelCount: 0, key: '••••••••••••••••' },
    { id: 'p5', name: '本地部署（vLLM）', type: 'local', mark: 'VL', tone: 'slate', status: 'error', statusLabel: '连接异常', endpoint: 'http://10.12.8.40:8000/v1', latency: '超时', modelCount: 0, key: '—' }
  ];

  var prompts = [
    { id: 'p1', name: '客服对话模板', desc: '面向售前售后咨询的多轮对话系统提示词', category: '客服', tags: ['客服', '多轮'], vars: 4, version: 'v2.3', status: 'published', statusLabel: '已发布', updated: '12-18 10:20', excerpt: '你是一名专业、耐心的客服顾问。请基于 {{knowledge}} 回答用户关于 {{product}} 的问题…' },
    { id: 'p2', name: '代码审查提示词', desc: '按安全、性能、可维护性三个维度审查代码变更', category: '开发', tags: ['研发', '代码'], vars: 4, version: 'v1.4', status: 'published', statusLabel: '已发布', updated: '12-17 16:40', excerpt: '你是资深代码审查专家，请审查以下 {{language}} 代码，重点关注 {{focus}}…' },
    { id: 'p3', name: '文案生成模板', desc: '根据产品卖点与目标人群生成营销文案', category: '营销', tags: ['营销', '创意'], vars: 5, version: 'v2.1', status: 'published', statusLabel: '已发布', updated: '12-17 09:15', excerpt: '为 {{product}} 撰写一段面向 {{audience}} 的推广文案，突出 {{selling_point}}…' },
    { id: 'p4', name: '数据分析提示', desc: '解读指标波动并输出可执行的业务建议', category: '分析', tags: ['数据', '报表'], vars: 4, version: 'v1.2', status: 'published', statusLabel: '已发布', updated: '12-16 14:08', excerpt: '以下是 {{period}} 的业务指标数据：{{data}}。请分析变化原因并给出 3 条建议…' },
    { id: 'p5', name: '翻译助手', desc: '保留术语与格式的多语言翻译提示词', category: '工具', tags: ['翻译'], vars: 3, version: 'v1.0', status: 'published', statusLabel: '已发布', updated: '12-15 11:32', excerpt: '将以下 {{source_lang}} 内容翻译为 {{target_lang}}，保持 {{tone}} 语气…' },
    { id: 'p6', name: 'SQL 生成助手', desc: '根据业务问题生成可执行 SQL 并解释', category: '开发', tags: ['研发', '数据库'], vars: 4, version: 'v1.6', status: 'published', statusLabel: '已发布', updated: '12-14 17:22', excerpt: '根据表结构 {{schema}}，为问题「{{question}}」编写 {{dialect}} 查询语句…' },
    { id: 'p7', name: '邮件回复模板', desc: '根据来信内容与身份生成得体的邮件回复', category: '工具', tags: ['办公'], vars: 4, version: 'v1.1', status: 'published', statusLabel: '已发布', updated: '12-13 10:05', excerpt: '以 {{role}} 的身份回复来自 {{sender}} 的邮件，语气 {{tone}}，核心诉求：{{intent}}…' },
    { id: 'p8', name: '会议纪要模板', desc: '将会议记录整理为决议与待办清单', category: '工具', tags: ['办公', '摘要'], vars: 3, version: 'v0.9', status: 'draft', statusLabel: '草稿', updated: '12-12 15:48', excerpt: '请将以下会议记录整理为：会议结论、待办事项（负责人/截止时间）、风险点…' }
  ];

  var promptVersions = [
    { version: 'v2.3', current: true, time: '2026-12-18 10:20', author: 'admin', note: '增加「无法回答时引导转人工」约束，优化变量默认值说明。' },
    { version: 'v2.2', current: false, time: '2026-12-08 15:12', author: 'zhangsan', note: '引入 {{knowledge}} 检索上下文占位符，调整回答长度限制。' },
    { version: 'v2.1', current: false, time: '2026-11-26 09:40', author: 'admin', note: '补充多轮对话记忆说明，统一敬语风格。' },
    { version: 'v2.0', current: false, time: '2026-11-10 14:05', author: 'admin', note: '重构模板结构：角色设定 / 约束 / 输出格式三段式。' }
  ];

  var promptContent = '你是一名专业、耐心的客服顾问，代表 {{company}} 为用户提供服务。\n\n## 角色与语气\n- 使用礼貌、简洁的中文回答，避免使用内部术语\n- 面对 {{user_type}} 用户时，调整解释的详细程度\n\n## 回答约束\n1. 优先依据以下知识库内容回答：\n{{knowledge}}\n2. 若知识库中没有相关信息，请明确说明并引导用户转人工客服\n3. 涉及价格、退款、时效等敏感信息时，必须核对 {{policy_version}} 后再回答\n\n## 输出格式\n- 先给出直接结论，再补充必要步骤\n- 步骤不超过 5 条，使用有序列表\n- 结尾询问用户是否还有其他问题';

  var kbs = [
    { id: 'kb1', name: '产品文档知识库', desc: '产品技术文档、用户手册与 API 文档，支撑售前与实施问答', status: 'ready', statusLabel: '就绪', docs: 156, segs: '3,420', embedding: 'text-embedding-3-large', strategy: 'hybrid', updated: '12-18 11:20', agents: 3, icon: 'book' },
    { id: 'kb2', name: '客服问答库', desc: '客户高频问题与标准答案，覆盖退换货、发票、售后流程', status: 'ready', statusLabel: '就绪', docs: 89, segs: '1,567', embedding: 'text-embedding-3-large', strategy: 'hybrid', updated: '12-17 16:45', agents: 2, icon: 'message' },
    { id: 'kb3', name: '技术支持知识库', desc: '故障排查、部署指南与最佳实践，正在全量重建向量索引', status: 'indexing', statusLabel: '索引中 72%', docs: 234, segs: '5,678', embedding: 'text-embedding-3-large', strategy: 'hybrid', updated: '12-18 14:10', agents: 1, icon: 'wrench', progress: 72 },
    { id: 'kb4', name: '销售话术库', desc: '产品报价、竞品对比与异议处理话术', status: 'ready', statusLabel: '就绪', docs: 64, segs: '980', embedding: 'text-embedding-3-large', strategy: 'vector', updated: '12-16 09:30', agents: 1, icon: 'target' },
    { id: 'kb5', name: '制度与流程库', desc: '人事、财务、采购等内部制度与审批流程说明', status: 'ready', statusLabel: '就绪', docs: 42, segs: '742', embedding: 'text-embedding-3-large', strategy: 'hybrid', updated: '12-15 14:12', agents: 0, icon: 'folder' },
    { id: 'kb6', name: '行业研究资料', desc: '新建知识库，尚未上传文档', status: 'empty', statusLabel: '空', docs: 0, segs: '0', embedding: 'text-embedding-3-large', strategy: 'hybrid', updated: '12-14 10:00', agents: 0, icon: 'globe' }
  ];

  var documents = [
    { id: 'd1', name: 'API 接口文档 v2.0.pdf', type: 'pdf', size: '2.4 MB', status: 'completed', statusLabel: '已完成', segs: 128, words: '24,560', time: '12-18 11:20', uploader: 'admin' },
    { id: 'd2', name: '用户操作手册.docx', type: 'docx', size: '1.8 MB', status: 'completed', statusLabel: '已完成', segs: 96, words: '18,230', time: '12-18 10:42', uploader: 'admin' },
    { id: 'd3', name: '常见问题解答.txt', type: 'txt', size: '420 KB', status: 'completed', statusLabel: '已完成', segs: 54, words: '8,120', time: '12-17 16:05', uploader: 'zhangsan' },
    { id: 'd4', name: '故障排查指南.pdf', type: 'pdf', size: '3.1 MB', status: 'processing', statusLabel: '解析中', segs: 0, words: '—', time: '12-18 14:12', uploader: 'admin' },
    { id: 'd5', name: '产品需求文档 PRD.docx', type: 'docx', size: '2.6 MB', status: 'completed', statusLabel: '已完成', segs: 112, words: '22,940', time: '12-16 09:30', uploader: 'lisi' },
    { id: 'd6', name: '发布说明 v3.2.md', type: 'md', size: '86 KB', status: 'pending', statusLabel: '等待处理', segs: 0, words: '—', time: '12-18 14:28', uploader: 'admin' },
    { id: 'd7', name: '旧版接口文档.pdf', type: 'pdf', size: '1.2 MB', status: 'failed', statusLabel: '解析失败', segs: 0, words: '—', time: '12-15 15:10', uploader: 'zhangsan', error: '文件解析超时，请重试' }
  ];

  var segments = [
    { id: 's1', pos: 1, doc: 'API 接口文档 v2.0.pdf', content: '所有接口统一返回 {code, message, data} 结构。成功时 code 为 200；认证失败返回 HTTP 401 且 code 为 401；授权失败返回 HTTP 403 且 code 为 403。', words: 86, tokens: 112, hits: 342, time: '12-18 11:24' },
    { id: 's2', pos: 2, doc: 'API 接口文档 v2.0.pdf', content: '列表接口统一使用 page 与 page_size 参数分页，page_size 默认 10、最大 100；响应中的 PageResult 包含 items、total、page、page_size 四个字段。', words: 74, tokens: 98, hits: 286, time: '12-18 11:24' },
    { id: 's3', pos: 3, doc: 'API 接口文档 v2.0.pdf', content: '认证采用 JWT Bearer Token，有效期 30 分钟。请求头格式为 Authorization: Bearer <token>；token 过期或无效时统一返回 401，不区分具体原因。', words: 69, tokens: 91, hits: 251, time: '12-18 11:24' },
    { id: 's4', pos: 4, doc: 'API 接口文档 v2.0.pdf', content: '权限码格式为「模块:操作」，例如 agent:list、agent:create。后端原样返回角色关联的权限码，支持「模块:*」通配码；超管（is_superuser）绕过权限校验。', words: 82, tokens: 104, hits: 198, time: '12-18 11:24' },
    { id: 's5', pos: 5, doc: '用户操作手册.docx', content: '在「知识库」页面点击「新建知识库」，填写名称与描述，选择 Embedding 模型与分段策略后保存。创建完成后进入详情页上传文档。', words: 67, tokens: 88, hits: 174, time: '12-18 10:45' },
    { id: 's6', pos: 6, doc: '用户操作手册.docx', content: '文档上传后按列队顺序进入解析流程：解析文本 → 按策略分段 → 向量化入库。处理失败的文档可在文档列表中点击「重试」重新处理。', words: 71, tokens: 92, hits: 156, time: '12-18 10:45' }
  ];

  var retrievalResults = [
    { id: 'r1', doc: 'API 接口文档 v2.0.pdf', pos: 4, score: 0.92, content: '权限码格式为「<mark>模块:操作</mark>」，例如 agent:list、agent:create。后端原样返回角色关联的权限码，支持「模块:*」通配码；超管（is_superuser）绕过权限校验。' },
    { id: 'r2', doc: 'API 接口文档 v2.0.pdf', pos: 3, score: 0.86, content: '认证采用 JWT Bearer Token，有效期 30 分钟。请求头格式为 Authorization: Bearer &lt;token&gt;；token 过期或无效时统一返回 401，不区分具体原因。' },
    { id: 'r3', doc: 'API 接口文档 v2.0.pdf', pos: 1, score: 0.81, content: '所有接口统一返回 {code, message, data} 结构。成功时 code 为 200；认证失败返回 HTTP 401 且 code 为 401；授权失败返回 HTTP 403 且 code 为 403。' }
  ];

  var tools = [
    { id: 't1', name: '天气查询', desc: '按城市与日期查询天气与空气质量', type: 'http_api', typeLabel: 'HTTP API', status: 'enabled', calls: '15,678', rate: '99.2%', latency: '320 ms', icon: 'cloud' },
    { id: 't2', name: '数据库查询', desc: '在只读副本上执行受控 SQL 查询', type: 'custom_function', typeLabel: '自定义函数', status: 'enabled', calls: '8,934', rate: '98.7%', latency: '180 ms', icon: 'database' },
    { id: 't3', name: '邮件发送', desc: '按模板发送业务通知与营销邮件', type: 'http_api', typeLabel: 'HTTP API', status: 'enabled', calls: '23,456', rate: '99.5%', latency: '540 ms', icon: 'mail' },
    { id: 't4', name: '网页抓取', desc: '提取指定 URL 的正文与元数据', type: 'custom_function', typeLabel: '自定义函数', status: 'enabled', calls: '6,789', rate: '96.3%', latency: '1,240 ms', icon: 'globe' },
    { id: 't5', name: '图片识别', desc: '识别图片中的文字与物体标签', type: 'http_api', typeLabel: 'HTTP API', status: 'enabled', calls: '2,341', rate: '97.8%', latency: '860 ms', icon: 'eye' },
    { id: 't6', name: '代码执行', desc: '在隔离沙箱中执行 Python 代码片段', type: 'custom_function', typeLabel: '自定义函数', status: 'disabled', calls: '1,024', rate: '94.1%', latency: '710 ms', icon: 'terminal' },
    { id: 't7', name: '工单创建', desc: '在工单系统中创建并分派服务工单', type: 'http_api', typeLabel: 'HTTP API', status: 'enabled', calls: '4,562', rate: '98.9%', latency: '410 ms', icon: 'inbox' }
  ];

  var conversations = [
    { id: 'conv-20261218-001', agent: '智能客服 Agent', agentId: '1', user: '陈晓', turns: 5, tokens: '1,234', cost: '¥0.23', satisfaction: 5, status: 'completed', statusLabel: '已完成', time: '2026-12-18 14:32', duration: '45s', tags: ['售后', '退款'] },
    { id: 'conv-20261218-002', agent: '数据分析 Agent', agentId: '3', user: '李明', turns: 8, tokens: '2,456', cost: '¥0.47', satisfaction: 4, status: 'completed', statusLabel: '已完成', time: '2026-12-18 13:58', duration: '120s', tags: ['数据', '报表'] },
    { id: 'conv-20261218-003', agent: '智能客服 Agent', agentId: '1', user: '王芳', turns: 3, tokens: '876', cost: '¥0.17', satisfaction: 0, status: 'active', statusLabel: '进行中', time: '2026-12-18 13:41', duration: '—', tags: ['产品', '咨询'] },
    { id: 'conv-20261218-004', agent: '代码审查 Agent', agentId: '2', user: '张伟', turns: 12, tokens: '3,456', cost: '¥0.66', satisfaction: 3, status: 'completed', statusLabel: '已完成', time: '2026-12-18 11:26', duration: '180s', tags: ['技术', '安全'] },
    { id: 'conv-20261218-005', agent: '工单流转 Agent', agentId: '5', user: '赵敏', turns: 2, tokens: '456', cost: '¥0.09', satisfaction: 0, status: 'failed', statusLabel: '失败', time: '2026-12-18 10:52', duration: '15s', tags: ['工单'], error: '模型调用超时' },
    { id: 'conv-20261218-006', agent: '翻译助手 Agent', agentId: '6', user: '刘洋', turns: 4, tokens: '1,120', cost: '¥0.21', satisfaction: 5, status: 'completed', statusLabel: '已完成', time: '2026-12-18 10:15', duration: '32s', tags: ['翻译'] },
    { id: 'conv-20261218-007', agent: '内容创作 Agent', agentId: '4', user: '周雪', turns: 6, tokens: '1,890', cost: '¥0.36', satisfaction: 4, status: 'completed', statusLabel: '已完成', time: '2026-12-18 09:40', duration: '96s', tags: ['营销', '文案'] }
  ];

  var traceSteps = [
    { step: 'receive', title: '接收请求', desc: '用户消息入队，校验会话上下文与配额', time: '24 ms', tokens: '0', selected: false },
    { step: 'retrieval', title: '知识库检索', desc: '命中《客服问答库》3 个分段，最高相似度 0.92', time: '86 ms', tokens: '642', selected: true },
    { step: 'tool_call', title: '工具调用 · 工单查询', desc: 'POST /tickets/query → 返回 1 条售后工单', time: '132 ms', tokens: '128', selected: false },
    { step: 'prompt_build', title: 'Prompt 构建', desc: '模板「客服对话模板 v2.3」+ 检索结果 + 工具结果', time: '12 ms', tokens: '1,486', selected: false },
    { step: 'llm_call', title: '模型调用 · GPT-4o', desc: 'temperature 0.7，输出 316 tokens，首字延迟 420 ms', time: '1,320 ms', tokens: '316', selected: false },
    { step: 'response', title: '响应返回', desc: '流式输出完成，写入对话日志与费用记录', time: '18 ms', tokens: '0', selected: false }
  ];

  var analytics = {
    usage: {
      totalCalls: '125,678',
      totalTokens: '45.68M',
      totalCost: '¥1,234.56',
      avgLatency: '1.2s',
      successRate: '98.5%',
      dailyLabels: ['12-05', '12-06', '12-07', '12-08', '12-09', '12-10', '12-11', '12-12', '12-13', '12-14', '12-15', '12-16', '12-17', '12-18'],
      dailyCalls: [7850, 8120, 7640, 8930, 9210, 8760, 9450, 10234, 11456, 9876, 12345, 11234, 13456, 12847],
      modelShare: [
        { label: 'GPT-4o', value: 45, color: '#1B6FE3' },
        { label: 'GPT-4 Turbo', value: 22, color: '#4EA5FF' },
        { label: 'Claude 3.5 Sonnet', value: 18, color: '#0A9CD6' },
        { label: 'Qwen-72B-Chat', value: 10, color: '#0C9880' },
        { label: '其他', value: 5, color: '#A9C6E8' }
      ],
      byAgent: [
        { name: '智能客服 Agent', calls: 45678, share: 36.3, tokens: '12.35M', cost: '¥456.78', rate: '98.9%' },
        { name: '代码审查 Agent', calls: 23456, share: 18.7, tokens: '6.79M', cost: '¥234.56', rate: '98.2%' },
        { name: '数据分析 Agent', calls: 18765, share: 14.9, tokens: '5.43M', cost: '¥187.65', rate: '99.1%' },
        { name: '内容创作 Agent', calls: 12345, share: 9.8, tokens: '3.46M', cost: '¥123.45', rate: '97.8%' },
        { name: '翻译助手 Agent', calls: 9876, share: 7.9, tokens: '2.88M', cost: '¥98.76', rate: '98.5%' }
      ]
    },
    costs: {
      total: '¥1,234.56',
      modelCost: '¥987.65',
      toolCost: '¥123.45',
      storageCost: '¥98.76',
      otherCost: '¥24.70',
      budget: 2000,
      budgetUsed: 1234.56,
      dailyLabels: ['12-12', '12-13', '12-14', '12-15', '12-16', '12-17', '12-18'],
      dailyModel: [126, 148, 120, 165, 152, 182, 170],
      dailyTool: [16, 19, 15, 21, 20, 23, 22],
      dailyStorage: [12, 13, 12, 14, 14, 15, 14],
      byModel: [
        { name: 'GPT-4o', cost: '¥612.40', pct: 49.6, calls: '56,789' },
        { name: 'GPT-4 Turbo', cost: '¥296.30', pct: 24.0, calls: '24,456' },
        { name: 'Claude 3.5 Sonnet', cost: '¥211.05', pct: 17.1, calls: '21,344' },
        { name: 'Qwen-72B-Chat', cost: '¥88.19', pct: 7.1, calls: '15,208' },
        { name: '其他', cost: '¥26.62', pct: 2.2, calls: '7,881' }
      ]
    },
    evaluation: {
      satisfaction: '4.6',
      completion: '96.2%',
      successRate: '98.5%',
      avgTurns: '4.2',
      radarAxes: ['准确性', '相关性', '完整性', '响应速度', '易用性'],
      radarCurrent: [92, 89, 86, 94, 90],
      radarTarget: [90, 90, 90, 88, 88],
      dims: [
        { name: '准确性', score: 92, target: 90 },
        { name: '相关性', score: 89, target: 90 },
        { name: '完整性', score: 86, target: 90 },
        { name: '响应速度', score: 94, target: 88 },
        { name: '易用性', score: 90, target: 88 }
      ],
      trendLabels: ['12-12', '12-13', '12-14', '12-15', '12-16', '12-17', '12-18'],
      trendValues: [4.3, 4.4, 4.4, 4.5, 4.5, 4.6, 4.6],
      distribution: [
        { star: 5, pct: 68 },
        { star: 4, pct: 22 },
        { star: 3, pct: 7 },
        { star: 2, pct: 2 },
        { star: 1, pct: 1 }
      ]
    }
  };

  var users = [
    { id: 'u1', username: 'admin', name: '系统管理员', email: 'admin@example.com', roles: ['admin'], dept: '技术部', status: 'active', statusLabel: '启用', lastLogin: '2026-12-18 14:20', created: '2026-11-01' },
    { id: 'u2', username: 'zhangsan', name: '张三', email: 'zhangsan@example.com', roles: ['developer'], dept: '研发部', status: 'active', statusLabel: '启用', lastLogin: '2026-12-18 09:15', created: '2026-11-05' },
    { id: 'u3', username: 'lisi', name: '李四', email: 'lisi@example.com', roles: ['operator'], dept: '运营部', status: 'active', statusLabel: '启用', lastLogin: '2026-12-18 11:46', created: '2026-11-12' },
    { id: 'u4', username: 'wangwu', name: '王五', email: 'wangwu@example.com', roles: ['operator'], dept: '产品部', status: 'active', statusLabel: '启用', lastLogin: '2026-12-17 17:20', created: '2026-11-18' },
    { id: 'u5', username: 'zhaoliu', name: '赵六', email: 'zhaoliu@example.com', roles: ['developer'], dept: '研发部', status: 'inactive', statusLabel: '禁用', lastLogin: '2026-12-10 10:08', created: '2026-11-20' },
    { id: 'u6', username: 'chenxiao', name: '陈晓', email: 'chenxiao@example.com', roles: ['operator'], dept: '客服中心', status: 'active', statusLabel: '启用', lastLogin: '2026-12-18 13:52', created: '2026-12-02' },
    { id: 'u7', username: 'sunqi', name: '孙琪', email: 'sunqi@example.com', roles: ['auditor'], dept: '财务部', status: 'active', statusLabel: '启用', lastLogin: '2026-12-16 15:30', created: '2026-12-06' }
  ];

  var permissionGroups = [
    { module: 'user', name: '用户', icon: 'users', reserved: false, items: [
      { code: 'user:list', name: '查看用户列表' }, { code: 'user:create', name: '创建用户' }, { code: 'user:update', name: '更新用户' }, { code: 'user:delete', name: '删除用户' }, { code: 'user:assign_roles', name: '分配角色' }
    ] },
    { module: 'role', name: '角色', icon: 'shield', reserved: false, items: [
      { code: 'role:list', name: '查看角色列表' }, { code: 'role:create', name: '创建角色' }, { code: 'role:update', name: '更新角色' }, { code: 'role:delete', name: '删除角色' }, { code: 'role:assign_permissions', name: '分配权限' }
    ] },
    { module: 'permission', name: '权限', icon: 'key', reserved: false, items: [
      { code: 'permission:list', name: '查看权限列表' }, { code: 'permission:create', name: '创建权限' }, { code: 'permission:update', name: '更新权限' }, { code: 'permission:delete', name: '删除权限' }
    ] },
    { module: 'provider', name: '模型供应商', icon: 'plug', reserved: false, items: [
      { code: 'provider:list', name: '查看供应商' }, { code: 'provider:create', name: '创建供应商' }, { code: 'provider:update', name: '更新供应商' }, { code: 'provider:delete', name: '删除供应商' }, { code: 'provider:test_connection', name: '测试连接' }
    ] },
    { module: 'model', name: '模型', icon: 'cpu', reserved: false, items: [
      { code: 'model:list', name: '查看模型' }, { code: 'model:create', name: '创建模型' }, { code: 'model:update', name: '更新模型' }, { code: 'model:delete', name: '删除模型' }
    ] },
    { module: 'prompt', name: 'Prompt', icon: 'file-text', reserved: false, items: [
      { code: 'prompt:list', name: '查看 Prompt' }, { code: 'prompt:create', name: '创建 Prompt' }, { code: 'prompt:update', name: '更新 Prompt' }, { code: 'prompt:delete', name: '删除 Prompt' }, { code: 'prompt:publish', name: '发布版本' }, { code: 'prompt:rollback', name: '版本回滚' }
    ] },
    { module: 'knowledge', name: '知识库', icon: 'database', reserved: false, items: [
      { code: 'knowledge:list', name: '查看知识库' }, { code: 'knowledge:create', name: '创建知识库' }, { code: 'knowledge:update', name: '更新知识库' }, { code: 'knowledge:delete', name: '删除知识库' }, { code: 'knowledge:upload', name: '上传文档' }, { code: 'knowledge:test_retrieval', name: '检索测试' }
    ] },
    { module: 'tool', name: '工具', icon: 'wrench', reserved: false, items: [
      { code: 'tool:list', name: '查看工具' }, { code: 'tool:create', name: '注册工具' }, { code: 'tool:update', name: '更新工具' }, { code: 'tool:delete', name: '删除工具' }, { code: 'tool:toggle', name: '启用/禁用' }, { code: 'tool:test', name: '测试工具' }
    ] },
    { module: 'agent', name: 'Agent', icon: 'bot', reserved: false, items: [
      { code: 'agent:list', name: '查看 Agent' }, { code: 'agent:create', name: '创建 Agent' }, { code: 'agent:update', name: '更新 Agent' }, { code: 'agent:delete', name: '删除 Agent' }, { code: 'agent:toggle', name: '启停 Agent' }, { code: 'agent:publish', name: '发布版本' }, { code: 'agent:rollback', name: '版本回滚' }
    ] },
    { module: 'conversation', name: '对话日志（预留）', icon: 'message', reserved: true, items: [
      { code: 'conversation:list', name: '查看对话列表' }, { code: 'conversation:detail', name: '查看对话详情' }, { code: 'conversation:export', name: '导出对话' }, { code: 'conversation:annotate', name: '对话标注' }
    ] },
    { module: 'analytics', name: '数据统计（预留）', icon: 'chart', reserved: true, items: [
      { code: 'analytics:view', name: '查看统计' }, { code: 'analytics:export', name: '导出报表' }
    ] },
    { module: 'system', name: '系统管理（预留）', icon: 'settings', reserved: true, items: [
      { code: 'system:api_keys', name: 'API 密钥页面' }, { code: 'system:audit', name: '审计日志页面' }, { code: 'system:alerts', name: '告警规则页面' }, { code: 'system:settings', name: '系统配置页面' }
    ] }
  ];

  var roleDefs = [
    { id: 'r1', code: 'admin', name: '管理员', desc: '拥有平台全部权限，可管理用户、角色与系统配置', color: 'blue', perms: 'all', users: 1 },
    { id: 'r2', code: 'operator', name: '运营人员', desc: '只读查看各业务模块，用于日常运营与数据跟踪', color: 'teal', perms: OPERATOR_PERMISSIONS, users: 3 },
    { id: 'r3', code: 'developer', name: '开发者', desc: '可创建与管理 Agent、Prompt、知识库与工具', color: 'cyan', perms: null, permsCount: 31, users: 2 },
    { id: 'r4', code: 'auditor', name: '审计员', desc: '查看审计日志、对话记录与统计数据，用于合规审计', color: 'slate', perms: ['user:list', 'role:list', 'permission:list', 'conversation:list', 'conversation:detail', 'conversation:export', 'analytics:view', 'analytics:export', 'system:audit'], users: 1 }
  ];

  var apiKeys = [
    { id: 'k1', name: '生产环境集成', prefix: 'sk-cg-prod-', tail: '3f9a', scope: 'Agent 调用 + 只读', status: 'active', statusLabel: '启用', calls: '128,450', limit: '120 次/分', created: '2026-10-12', expires: '2027-06-30' },
    { id: 'k2', name: '数据同步服务', prefix: 'sk-cg-sync-', tail: 'b71c', scope: '对话日志只读', status: 'active', statusLabel: '启用', calls: '45,220', limit: '60 次/分', created: '2026-11-03', expires: '2027-03-31' },
    { id: 'k3', name: 'CI/CD 流水线', prefix: 'sk-cg-ci-', tail: 'e208', scope: 'Agent 发布', status: 'disabled', statusLabel: '已禁用', calls: '2,104', limit: '30 次/分', created: '2026-09-20', expires: '2026-12-31' },
    { id: 'k4', name: '测试环境', prefix: 'sk-cg-test-', tail: '0d6f', scope: '全部（沙箱）', status: 'active', statusLabel: '启用', calls: '9,872', limit: '120 次/分', created: '2026-12-01', expires: '2027-12-01' },
    { id: 'k5', name: '合作方接入', prefix: 'sk-cg-partner-', tail: 'a54e', scope: '指定 Agent 调用', status: 'active', statusLabel: '启用', calls: '18,640', limit: '20 次/分', created: '2026-12-08', expires: '2027-01-31' }
  ];

  var auditLogs = [
    { time: '2026-12-18 14:32:08', user: 'admin', action: '更新', module: '角色管理', target: '角色「运营人员」', detail: '为角色新增权限 analytics:view', ip: '10.12.8.31' },
    { time: '2026-12-18 14:05:41', user: 'admin', action: '发布', module: 'Agent 管理', target: '智能客服 Agent v1.2', detail: '发布新版本，模型 GPT-4o', ip: '10.12.8.31' },
    { time: '2026-12-18 13:58:12', user: 'lisi', action: '登录', module: '认证', target: '用户 lisi', detail: '登录成功，IP 归属内网', ip: '10.12.9.77' },
    { time: '2026-12-18 11:24:36', user: 'admin', action: '上传', module: '知识库', target: '产品文档知识库 / API 接口文档 v2.0.pdf', detail: '触发解析任务，共 128 个分段', ip: '10.12.8.31' },
    { time: '2026-12-18 10:42:19', user: 'zhangsan', action: '创建', module: 'Prompt', target: '会议纪要模板', detail: '创建草稿版本 v0.9', ip: '10.12.9.42' },
    { time: '2026-12-17 17:30:52', user: 'admin', action: '分配权限', module: '角色管理', target: '角色「开发者」', detail: '更新 31 项权限配置', ip: '10.12.8.31' },
    { time: '2026-12-17 16:45:03', user: 'lisi', action: '更新', module: '系统配置', target: '默认模型', detail: '默认对话模型调整为 GPT-4o', ip: '10.12.9.77' },
    { time: '2026-12-17 09:20:11', user: 'admin', action: '删除', module: '工具管理', target: '语音合成', detail: '移除未使用的工具配置', ip: '10.12.8.31' },
    { time: '2026-12-16 15:12:44', user: 'sunqi', action: '导出', module: '数据统计', target: '11 月费用报表', detail: '导出 CSV，共 1,284 行', ip: '10.12.10.15' },
    { time: '2026-12-16 09:30:27', user: 'admin', action: '回滚', module: 'Agent 管理', target: '数据分析 Agent v1.4', detail: '回滚至 v1.3 后重新发布', ip: '10.12.8.31' }
  ];

  var alertRules = [
    { id: 'al1', name: 'Agent 错误率过高', metric: 'agent_error_rate', op: '>', threshold: '10%', duration: '5 分钟', level: '严重', levelTone: 'warn', channels: ['邮件', '钉钉'], status: 'on', lastTrigger: '2026-12-18 14:32', triggerCount: 3 },
    { id: 'al2', name: 'Token 月度配额预警', metric: 'token_quota_usage', op: '>', threshold: '80%', duration: '即时', level: '警告', levelTone: 'amber', channels: ['邮件'], status: 'on', lastTrigger: '2026-12-18 13:15', triggerCount: 1 },
    { id: 'al3', name: '模型响应延迟过高', metric: 'llm_p95_latency', op: '>', threshold: '5,000 ms', duration: '10 分钟', level: '警告', levelTone: 'amber', channels: ['钉钉'], status: 'on', lastTrigger: '2026-12-15 11:30', triggerCount: 2 },
    { id: 'al4', name: '知识库索引失败', metric: 'kb_failed_documents', op: '>', threshold: '3 个', duration: '即时', level: '严重', levelTone: 'warn', channels: ['邮件'], status: 'on', lastTrigger: '2026-12-15 15:10', triggerCount: 1 },
    { id: 'al5', name: '日费用超支提醒', metric: 'daily_cost', op: '>', threshold: '¥120', duration: '即时', level: '提示', levelTone: 'info', channels: ['站内信'], status: 'off', lastTrigger: '—', triggerCount: 0 }
  ];

  var settings = {
    systemName: '辰光 Agent 平台',
    platformUrl: 'https://agent.chenguang.example.com',
    defaultModel: 'GPT-4o',
    defaultTemperature: 0.7,
    maxTokens: 2048,
    sessionMinutes: 30,
    lockThreshold: 5,
    smtpHost: 'smtp.chenguang.example.com',
    smtpPort: 465,
    smtpUser: 'noreply@chenguang.example.com',
    smtpFrom: '辰光 Agent <noreply@chenguang.example.com>'
  };

  window.MOCK = {
    operatorPermissions: OPERATOR_PERMISSIONS,
    dashboard: dashboard,
    agents: agents,
    agentVersions: agentVersions,
    models: models,
    providers: providers,
    prompts: prompts,
    promptVersions: promptVersions,
    promptContent: promptContent,
    kbs: kbs,
    documents: documents,
    segments: segments,
    retrievalResults: retrievalResults,
    tools: tools,
    conversations: conversations,
    traceSteps: traceSteps,
    analytics: analytics,
    users: users,
    permissionGroups: permissionGroups,
    roles: roleDefs,
    apiKeys: apiKeys,
    auditLogs: auditLogs,
    alertRules: alertRules,
    settings: settings
  };
})();
