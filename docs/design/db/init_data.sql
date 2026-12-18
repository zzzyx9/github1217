-- =============================================================================
-- 辰光 Agent 平台 · 初始化数据脚本（MySQL 8.4）
-- 文件：docs/design/db/init_data.sql
-- 前置：先执行 script.sql 建库建表；本脚本幂等（全部 INSERT IGNORE），可重复执行。
-- 内容：权限 67 条（58 必选 + 9 通配）、角色 2 个、演示账号 2 个、认证关联、
--       供应商 5、模型 10、Prompt 4 + 版本 4、知识库 3 + 文档 4 + 分段 8、
--       工具 4、Agent 4 + 版本 4。
-- 说明：演示数据中的 api_key 均为 demo 占位串，切勿用于生产；生产请改用加密存储。
-- 演示账号（仅开发演示环境）：admin / 123456（超管），zhangsan / 123456（operator 角色）。
-- 与 init_data.py 差异：init_data.py 在 SQLite 下幂等补齐（只增不删、保留历史 role:assign）；
-- 本脚本面向 MySQL 全新建库，写入 67 条新清单；旧库迁移见文末「历史码迁移」注释块。
-- =============================================================================

SET NAMES utf8mb4;
USE `chenguang`;

-- -----------------------------------------------------------------------------
-- 1. 权限（67 条：58 必选 + 9 通配）
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `permissions` (`code`, `name`, `description`) VALUES
  ('user:list', '查看用户', '用户列表与详情查询'),
  ('user:create', '创建用户', '创建新用户'),
  ('user:update', '修改用户', '更新用户信息'),
  ('user:delete', '删除用户', '删除用户'),
  ('user:assign_roles', '分配角色', '为用户分配角色'),
  ('role:list', '查看角色', '角色列表与详情查询'),
  ('role:create', '创建角色', '创建新角色'),
  ('role:update', '修改角色', '更新角色信息'),
  ('role:delete', '删除角色', '删除角色'),
  ('role:assign_permissions', '分配权限', '为角色分配权限'),
  ('permission:list', '查看权限', '权限列表与详情查询'),
  ('permission:create', '创建权限', '创建新权限'),
  ('permission:update', '修改权限', '更新权限信息'),
  ('permission:delete', '删除权限', '删除权限'),
  ('provider:list', '查看供应商', '模型供应商列表与详情查询'),
  ('provider:create', '创建供应商', '创建模型供应商'),
  ('provider:update', '修改供应商', '更新供应商配置'),
  ('provider:delete', '删除供应商', '删除供应商'),
  ('provider:test_connection', '测试供应商连接', '测试供应商端点连通性'),
  ('model:list', '查看模型', '模型列表与详情查询'),
  ('model:create', '创建模型', '创建新模型'),
  ('model:update', '修改模型', '更新模型信息'),
  ('model:delete', '删除模型', '删除模型'),
  ('prompt:list', '查看Prompt', 'Prompt 列表与详情查询'),
  ('prompt:create', '创建Prompt', '创建新 Prompt'),
  ('prompt:update', '修改Prompt', '更新 Prompt 内容'),
  ('prompt:delete', '删除Prompt', '删除 Prompt'),
  ('prompt:publish', '发布Prompt', '发布 Prompt 版本'),
  ('prompt:rollback', '回滚Prompt', '回滚 Prompt 到历史版本'),
  ('knowledge:list', '查看知识库', '知识库列表与详情查询'),
  ('knowledge:create', '创建知识库', '创建新知识库'),
  ('knowledge:update', '修改知识库', '更新知识库配置'),
  ('knowledge:delete', '删除知识库', '删除知识库'),
  ('knowledge:upload', '上传文档', '上传知识库文档'),
  ('knowledge:test_retrieval', '测试检索', '测试知识库检索效果'),
  ('tool:list', '查看工具', '工具列表与详情查询'),
  ('tool:create', '创建工具', '创建新工具'),
  ('tool:update', '修改工具', '更新工具配置'),
  ('tool:delete', '删除工具', '删除工具'),
  ('tool:toggle', '启停工具', '启用/禁用工具'),
  ('tool:test', '测试工具', '测试工具调用'),
  ('agent:list', '查看Agent', 'Agent 列表与详情查询'),
  ('agent:create', '创建Agent', '创建新 Agent'),
  ('agent:update', '修改Agent', '更新 Agent 配置'),
  ('agent:delete', '删除Agent', '删除 Agent'),
  ('agent:toggle', '启停Agent', '启用/禁用 Agent'),
  ('agent:publish', '发布Agent', '发布 Agent 版本'),
  ('agent:rollback', '回滚Agent', '回滚 Agent 到历史版本'),
  ('conversation:list', '查看对话日志', '对话日志列表查询（预留）'),
  ('conversation:detail', '查看对话详情', '对话详情查询（预留）'),
  ('conversation:export', '导出对话日志', '导出对话日志（预留）'),
  ('conversation:annotate', '标注对话', '标注对话日志（预留）'),
  ('analytics:view', '查看数据统计', '数据统计查看（预留）'),
  ('analytics:export', '导出数据统计', '数据统计导出（预留）'),
  ('system:api_keys', 'API Key 管理', 'API Key 管理页面（预留）'),
  ('system:audit', '审计日志', '审计日志页面（预留）'),
  ('system:alerts', '告警规则', '告警规则页面（预留）'),
  ('system:settings', '系统配置', '系统配置页面（预留）'),
  ('user:*', '用户管理', '用户模块全部权限（通配）'),
  ('role:*', '角色管理', '角色模块全部权限（通配）'),
  ('permission:*', '权限管理', '权限模块全部权限（通配）'),
  ('provider:*', '供应商管理', '供应商模块全部权限（通配）'),
  ('model:*', '模型管理', '模型模块全部权限（通配）'),
  ('prompt:*', 'Prompt管理', 'Prompt 模块全部权限（通配）'),
  ('knowledge:*', '知识库管理', '知识库模块全部权限（通配）'),
  ('tool:*', '工具管理', '工具模块全部权限（通配）'),
  ('agent:*', 'Agent管理', 'Agent 模块全部权限（通配）');

-- -----------------------------------------------------------------------------
-- 2. 角色（2 条）
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `roles` (`code`, `name`, `description`) VALUES
  ('admin', '管理员', '系统管理员,拥有全部权限'),
  ('operator', '运营人员', '日常业务操作人员')
;

-- -----------------------------------------------------------------------------
-- 3. 角色-权限关联：admin 授权全部 67 条；operator 授权 12 条只读权限
--    （operator 只读清单不含 system:* 页面码与任何写操作码，见 PRD 4.8）
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `roles` r JOIN `permissions` p ON p.`code` IN ('agent:*', 'agent:create', 'agent:delete', 'agent:list', 'agent:publish', 'agent:rollback', 'agent:toggle', 'agent:update', 'analytics:export', 'analytics:view', 'conversation:annotate', 'conversation:detail', 'conversation:export', 'conversation:list', 'knowledge:*', 'knowledge:create', 'knowledge:delete', 'knowledge:list', 'knowledge:test_retrieval', 'knowledge:update', 'knowledge:upload', 'model:*', 'model:create', 'model:delete', 'model:list', 'model:update', 'permission:*', 'permission:create', 'permission:delete', 'permission:list', 'permission:update', 'prompt:*', 'prompt:create', 'prompt:delete', 'prompt:list', 'prompt:publish', 'prompt:rollback', 'prompt:update', 'provider:*', 'provider:create', 'provider:delete', 'provider:list', 'provider:test_connection', 'provider:update', 'role:*', 'role:assign_permissions', 'role:create', 'role:delete', 'role:list', 'role:update', 'system:alerts', 'system:api_keys', 'system:audit', 'system:settings', 'tool:*', 'tool:create', 'tool:delete', 'tool:list', 'tool:test', 'tool:toggle', 'tool:update', 'user:*', 'user:assign_roles', 'user:create', 'user:delete', 'user:list', 'user:update')
WHERE r.`code` = 'admin';

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `roles` r JOIN `permissions` p ON p.`code` IN ('user:list', 'role:list', 'permission:list', 'provider:list', 'model:list', 'prompt:list', 'knowledge:list', 'tool:list', 'agent:list', 'conversation:list', 'conversation:detail', 'analytics:view')
WHERE r.`code` = 'operator';

-- -----------------------------------------------------------------------------
-- 4. 演示账号（bcrypt 哈希，明文密码均为 123456）
--    admin：is_superuser=1，绑定 admin 角色；zhangsan：is_superuser=0，绑定 operator 角色
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `users` (`username`, `email`, `hashed_password`, `is_active`, `is_superuser`, `last_login`) VALUES
  ('admin', 'admin@example.com', '$2b$12$LURigUBRojN7IiNOsDhWSOSn2rcNiYfgz3CW1eJA9O7H9SJmBn26G', 1, 1, '2026-12-16 16:58:34'),
  ('zhangsan', 'zhangsan@163.com', '$2b$12$c/DpLLLTz9OWhL93a4aBU.U14I65mGulecIubF.rCnJe2cN14zuFe', 1, 0, '2026-10-15 10:39:51')
;

INSERT IGNORE INTO `user_roles` (`user_id`, `role_id`)
SELECT u.`id`, r.`id` FROM `users` u JOIN `roles` r ON r.`code` = 'admin' WHERE u.`username` = 'admin';
INSERT IGNORE INTO `user_roles` (`user_id`, `role_id`)
SELECT u.`id`, r.`id` FROM `users` u JOIN `roles` r ON r.`code` = 'operator' WHERE u.`username` = 'zhangsan';

-- 5. 模型供应商（5 条）
INSERT IGNORE INTO `model_providers` (`id`, `name`, `type`, `status`, `endpoint`, `api_key`, `description`) VALUES
  (1, 'OpenAI', 'openai', 'connected', 'https://api.openai.com/v1', 'sk-demo-openai-key', 'OpenAI 官方 API，支持 GPT-4o 等模型'),
  (2, 'Anthropic', 'anthropic', 'connected', 'https://api.anthropic.com', 'sk-ant-demo-key', 'Anthropic Claude 系列模型'),
  (3, '阿里云通义千问', 'aliyun', 'connected', 'https://dashscope.aliyuncs.com/compatible-mode/v1', 'sk-demo-aliyun-key', '阿里云通义千问大模型服务'),
  (4, '智谱AI', 'custom', 'connected', 'https://open.bigmodel.cn/api/paas/v4', 'sk-demo-zhipu-key', '智谱 AI GLM 系列模型'),
  (5, 'DeepSeek', 'custom', 'connected', 'https://api.deepseek.com', 'sk-demo-deepseek-key', '深度求索 DeepSeek 大模型');

-- 6. 模型（10 条，关联供应商）
INSERT IGNORE INTO `models` (`id`, `name`, `model_id`, `provider_id`, `capabilities`, `context_length`, `status`, `input_price`, `output_price`, `currency`, `is_default`, `description`) VALUES
  (1, 'GPT-4o', 'gpt-4o', 1, 'function_call,vision,streaming', 128000, 'available', 5, 15, 'USD', 1, 'OpenAI 旗舰多模态模型，支持视觉与工具调用'),
  (2, 'GPT-4o Mini', 'gpt-4o-mini', 1, 'function_call,streaming', 128000, 'available', 0.15, 0.6, 'USD', 0, '轻量高效，适合日常对话与简单任务'),
  (3, 'Claude 3.5 Sonnet', 'claude-3-5-sonnet-20241022', 2, 'function_call,streaming', 200000, 'available', 3, 15, 'USD', 0, 'Anthropic 新一代主力模型，长上下文表现优秀'),
  (4, 'Claude 3.5 Haiku', 'claude-3-5-haiku-20241022', 2, 'streaming', 200000, 'available', 0.8, 4, 'USD', 0, 'Anthropic 轻量快速模型'),
  (5, '通义千问 Qwen-Max', 'qwen-max', 3, 'function_call,streaming', 32000, 'available', 0.8, 2, 'USD', 0, '阿里云旗舰推理模型'),
  (6, '通义千问 Qwen-Plus', 'qwen-plus', 3, 'function_call,streaming', 128000, 'available', 0.28, 0.92, 'USD', 0, '通义千问高性价比模型'),
  (7, '智谱 GLM-4', 'glm-4', 4, 'function_call,streaming', 128000, 'available', 1, 1, 'USD', 0, '智谱 AI 通用大模型'),
  (8, '智谱 GLM-4-Flash', 'glm-4-flash', 4, 'streaming', 128000, 'available', 0.05, 0.05, 'USD', 0, '智谱免费轻量模型'),
  (9, 'DeepSeek Chat', 'deepseek-chat', 5, 'function_call,streaming', 64000, 'available', 0.05, 0.28, 'USD', 0, 'DeepSeek 通用对话模型'),
  (10, 'DeepSeek Coder', 'deepseek-coder', 5, 'function_call,streaming', 128000, 'available', 0.14, 0.28, 'USD', 0, 'DeepSeek 代码生成专用模型');

-- 7. Prompt（4 条）与版本快照（4 条）
INSERT IGNORE INTO `prompts` (`id`, `name`, `description`, `category`, `tags`, `content`, `variables`, `version`, `status`, `created_by`) VALUES
  (1, '智能客服助手', '通用智能客服系统提示词', 'customer_service', '["客服", "问答", "通用"]', '你是一位专业、耐心的智能客服助手。
请遵循以下原则：
1. 始终使用礼貌、友好的语气回复用户。
2. 当不确定答案时，诚实告知并建议联系人工客服。
3. 优先使用知识库中的信息回答，不要编造事实。
4. 回复简洁明了，避免长篇大论。

用户问题：{{question}}', '[{"name": "question", "description": "用户提出的问题", "type": "string"}]', 'v1.0', 'published', 'admin'),
  (2, '代码审查专家', '对代码进行专业审查并给出改进建议', 'development', '["代码", "审查", "开发"]', '你是一位资深代码审查专家。请对以下代码进行审查：

代码：
```{{language}}
{{code}}
```

请从以下维度分析：
1. 正确性：是否存在逻辑错误或边界问题
2. 性能：是否有可优化的空间
3. 安全性：是否存在潜在安全隐患
4. 可读性：命名、结构是否清晰
5. 给出具体改进建议', '[{"name": "language", "description": "编程语言", "type": "string"}, {"name": "code", "description": "待审查的代码", "type": "text"}]', 'v1.0', 'published', 'admin'),
  (3, '文案润色助手', '润色和优化中文文案', 'writing', '["文案", "润色", "中文"]', '你是一位资深中文文案编辑。请对以下文案进行润色优化：

原文：
{{text}}

要求：
- 保持原意不变
- 语言更流畅、专业
- 突出核心卖点
- 控制在 {{max_length}} 字以内', '[{"name": "text", "description": "原始文案", "type": "text"}, {"name": "max_length", "description": "最大字数", "type": "number"}]', 'v1.0', 'published', 'admin'),
  (4, '多语言翻译', '将文本翻译为指定语言', 'translation', '["翻译", "多语言"]', '你是一位专业翻译。请将以下文本翻译为 {{target_language}}。
要求：
- 准确传达原意
- 符合目标语言表达习惯
- 保留专业术语

原文：
{{text}}', '[{"name": "target_language", "description": "目标语言", "type": "string"}, {"name": "text", "description": "待翻译文本", "type": "text"}]', 'v1.0', 'draft', 'admin');

INSERT IGNORE INTO `prompt_versions` (`id`, `prompt_id`, `version`, `content`, `changelog`, `is_current`, `published_by`, `published_at`) VALUES
  (1, 1, 'v1.0', '你是一位专业、耐心的智能客服助手。
请遵循以下原则：
1. 始终使用礼貌、友好的语气回复用户。
2. 当不确定答案时，诚实告知并建议联系人工客服。
3. 优先使用知识库中的信息回答，不要编造事实。
4. 回复简洁明了，避免长篇大论。

用户问题：{{question}}', '初始版本', 1, 'admin', '2026-10-13 13:30:02.005328'),
  (2, 2, 'v1.0', '你是一位资深代码审查专家。请对以下代码进行审查：

代码：
```{{language}}
{{code}}
```

请从以下维度分析：
1. 正确性：是否存在逻辑错误或边界问题
2. 性能：是否有可优化的空间
3. 安全性：是否存在潜在安全隐患
4. 可读性：命名、结构是否清晰
5. 给出具体改进建议', '初始版本', 1, 'admin', '2026-10-13 13:30:02.008606'),
  (3, 3, 'v1.0', '你是一位资深中文文案编辑。请对以下文案进行润色优化：

原文：
{{text}}

要求：
- 保持原意不变
- 语言更流畅、专业
- 突出核心卖点
- 控制在 {{max_length}} 字以内', '初始版本', 1, 'admin', '2026-10-13 13:30:02.013790'),
  (4, 4, 'v1.0', '你是一位专业翻译。请将以下文本翻译为 {{target_language}}。
要求：
- 准确传达原意
- 符合目标语言表达习惯
- 保留专业术语

原文：
{{text}}', '初始版本', 1, 'admin', '2026-10-13 13:30:02.016708');

-- 8. 知识库（3 条）、文档（4 条）、分段（8 条）
INSERT IGNORE INTO `knowledge_bases` (`id`, `name`, `description`, `status`, `document_count`, `segment_count`, `embedding_model`, `chunk_method`, `chunk_size`, `chunk_overlap`, `retrieval_strategy`, `top_k`, `similarity_threshold`, `created_by`) VALUES
  (1, '产品帮助中心', '产品使用文档、常见问题与操作指南', 'ready', 2, 4, 'text-embedding-ada-002', 'paragraph', 500, 50, 'hybrid', 5, 0.7, 'admin'),
  (2, '公司规章制度', '公司内部制度、考勤、报销等规范文档', 'ready', 1, 2, 'text-embedding-ada-002', 'fixed', 500, 50, 'vector', 3, 0.75, 'admin'),
  (3, '技术知识库', '研发团队技术文档、架构设计与最佳实践', 'indexing', 1, 2, 'text-embedding-ada-002', 'sentence', 300, 30, 'hybrid', 5, 0.7, 'admin');

INSERT IGNORE INTO `documents` (`id`, `knowledge_base_id`, `file_name`, `file_type`, `file_size`, `minio_path`, `status`, `segment_count`, `word_count`, `error_message`, `uploaded_by`, `processed_at`) VALUES
  (1, 1, '快速入门指南.md', 'md', '4.2 KB', '1/快速入门指南.md', 'completed', 2, 320, NULL, 'admin', '2026-10-13 13:30:02.019442'),
  (2, 1, '常见问题FAQ.md', 'md', '2.8 KB', '1/常见问题FAQ.md', 'completed', 2, 280, NULL, 'admin', '2026-10-13 13:30:02.019442'),
  (3, 2, '员工考勤制度.pdf', 'pdf', '156 KB', '2/员工考勤制度.pdf', 'completed', 2, 410, NULL, 'admin', '2026-10-13 13:30:02.019442'),
  (4, 3, '后端架构设计.md', 'md', '6.5 KB', '3/后端架构设计.md', 'completed', 2, 580, NULL, 'admin', '2026-10-13 13:30:02.019442');

INSERT IGNORE INTO `segments` (`id`, `knowledge_base_id`, `document_id`, `position`, `content`, `word_count`, `token_count`, `hit_count`) VALUES
  (1, 1, 1, 1, '辰光Agent平台是一个一站式 AI Agent 管理平台，支持模型管理、Prompt 编排、知识库 RAG、工具调用和 Agent 版本发布。登录后，管理员可在左侧导航栏进入各模块。', 92, 46, 7),
  (2, 1, 1, 2, '快速创建第一个 Agent：进入「Agent 管理」点击「新建」，填写名称、选择绑定模型和知识库，配置系统提示词后保存即可。发布版本后可在对话测试中体验效果。', 79, 39, 4),
  (3, 1, 2, 1, '如何重置密码？管理员可在「用户管理」中对指定用户执行重置密码操作，重置后密码为 123456，建议用户首次登录后修改。', 59, 29, 7),
  (4, 1, 2, 2, '知识库支持哪些文件格式？目前支持 TXT、Markdown、PDF、DOCX、HTML、CSV 六种格式，单个文件建议不超过 10MB。', 68, 34, 4),
  (5, 2, 3, 1, '公司实行标准工时制，工作日为周一至周五，上午 9:00 至下午 18:00，午休 12:00-13:30。迟到 30 分钟以内扣半天年假，超过 30 分钟计旷工半天。', 83, 41, 7),
  (6, 2, 3, 2, '报销流程：员工在 OA 系统提交报销单，附发票原件照片，经部门主管审批后转交财务复核，一般 5 个工作日内到账。单次报销超过 5000 元需总监加签。', 75, 37, 4),
  (7, 3, 4, 1, '后端采用 FastAPI + SQLAlchemy 2.0 异步架构，按模块划分 model/schema/repository/service/api 五层结构。数据库支持 MySQL 8.4，缓存使用 Redis，对象存储使用 MinIO。', 122, 61, 7),
  (8, 3, 4, 2, '认证采用 JWT Bearer Token，登录态与验证码存储于 Redis。接口统一返回 ResponseSchema 结构 {code, message, data}，业务异常通过 BizException 抛出。', 109, 54, 4);

-- 9. 工具（4 条）
INSERT IGNORE INTO `tools` (`id`, `name`, `description`, `type`, `status`, `config`, `function_definition`, `call_count_7d`, `success_rate`, `avg_latency`, `created_by`) VALUES
  (1, '天气查询', '查询指定城市的实时天气信息', 'http_api', 'enabled', '{"method": "GET", "url": "https://api.weather.example.com/current", "headers": {"X-API-Key": "demo-key"}}', '{"name": "get_weather", "description": "查询指定城市的天气", "parameters": {"type": "object", "properties": {"city": {"type": "string", "description": "城市名称，如 北京"}}, "required": ["city"]}}', 128, 98.5, 230, 'admin'),
  (2, '网络搜索', '调用搜索引擎获取最新信息', 'http_api', 'enabled', '{"method": "POST", "url": "https://api.search.example.com/v1/search"}', '{"name": "web_search", "description": "搜索互联网信息", "parameters": {"type": "object", "properties": {"query": {"type": "string", "description": "搜索关键词"}, "num": {"type": "integer", "description": "返回结果数", "default": 5}}, "required": ["query"]}}', 356, 95.2, 480, 'admin'),
  (3, '计算器', '执行数学表达式计算', 'builtin', 'enabled', '{"precision": 10}', '{"name": "calculator", "description": "计算数学表达式", "parameters": {"type": "object", "properties": {"expression": {"type": "string", "description": "数学表达式，如 2+3*4"}}, "required": ["expression"]}}', 89, 99.8, 12, 'admin'),
  (4, '代码执行器', '在沙箱环境中执行 Python 代码并返回结果', 'builtin', 'disabled', '{"timeout": 30, "memory_limit": "512M"}', '{"name": "run_code", "description": "执行 Python 代码", "parameters": {"type": "object", "properties": {"code": {"type": "string", "description": "Python 代码"}}, "required": ["code"]}}', 0, 0, 0, 'admin');

-- 10. Agent（4 条）与版本快照（4 条）
INSERT IGNORE INTO `agents` (`id`, `name`, `description`, `type`, `status`, `model_id`, `config`, `success_rate`, `call_count_7d`, `version`, `created_by`) VALUES
  (1, '智能客服助手', '基于知识库的智能客服，回答产品使用问题', 'conversation', 'active', 1, '{"system_prompt": "你是辰光Agent平台的智能客服助手，请基于知识库回答用户问题。", "temperature": 0.7, "max_tokens": 2048, "knowledge_base": "产品帮助中心"}', 96.8, 1240, 'v1.2', 'admin'),
  (2, '代码审查助手', '自动审查代码质量并给出改进建议', 'analysis', 'active', 9, '{"system_prompt": "你是资深代码审查专家，从正确性、性能、安全、可读性维度审查代码。", "temperature": 0.3, "max_tokens": 4096}', 92.3, 568, 'v1.0', 'admin'),
  (3, '营销文案生成器', '根据产品信息生成营销推广文案', 'creative', 'active', 6, '{"system_prompt": "你是资深营销文案编辑，擅长撰写吸引人的产品推广文案。", "temperature": 0.9, "max_tokens": 1500}', 88.5, 320, 'v1.1', 'admin'),
  (4, '数据分析助手', '帮助分析数据并生成可视化报告建议', 'analysis', 'draft', 3, '{"system_prompt": "你是数据分析专家，能够解读数据并给出业务洞察。", "temperature": 0.5, "max_tokens": 3000}', 0, 0, 'v0.1', 'admin');

INSERT IGNORE INTO `agent_versions` (`id`, `agent_id`, `version`, `config`, `changelog`, `is_current`, `published_by`, `published_at`) VALUES
  (1, 1, 'v1.2', '{"system_prompt": "你是辰光Agent平台的智能客服助手，请基于知识库回答用户问题。", "temperature": 0.7, "max_tokens": 2048, "knowledge_base": "产品帮助中心"}', '初始发布版本', 1, 'admin', '2026-10-13 13:30:02.064003'),
  (2, 2, 'v1.0', '{"system_prompt": "你是资深代码审查专家，从正确性、性能、安全、可读性维度审查代码。", "temperature": 0.3, "max_tokens": 4096}', '初始发布版本', 1, 'admin', '2026-10-13 13:30:02.064003'),
  (3, 3, 'v1.1', '{"system_prompt": "你是资深营销文案编辑，擅长撰写吸引人的产品推广文案。", "temperature": 0.9, "max_tokens": 1500}', '初始发布版本', 1, 'admin', '2026-10-13 13:30:02.064003'),
  (4, 4, 'v0.1', '{"system_prompt": "你是数据分析专家，能够解读数据并给出业务洞察。", "temperature": 0.5, "max_tokens": 3000}', '初始发布版本', 1, 'admin', '2026-10-13 13:30:02.064003');

-- -----------------------------------------------------------------------------
-- 11. 校验（可选，执行后输出各表行数用于核对）
-- -----------------------------------------------------------------------------
-- SELECT 'permissions' AS tbl, COUNT(*) AS cnt FROM `permissions`
-- UNION ALL SELECT 'roles', COUNT(*) FROM `roles`
-- UNION ALL SELECT 'users', COUNT(*) FROM `users`
-- UNION ALL SELECT 'role_permissions(admin)', COUNT(*) FROM `role_permissions` rp JOIN `roles` r ON r.id=rp.role_id WHERE r.code='admin'
-- UNION ALL SELECT 'role_permissions(operator)', COUNT(*) FROM `role_permissions` rp JOIN `roles` r ON r.id=rp.role_id WHERE r.code='operator'

-- -----------------------------------------------------------------------------
-- 12. 旧库（开发期 SQLite 升级到 MySQL）迁移说明：
--   * 旧权限码 role:assign 对应新码 role:assign_permissions：
--     UPDATE role_permissions SET permission_id = (SELECT id FROM permissions WHERE code='role:assign_permissions')
--       WHERE permission_id = (SELECT id FROM permissions WHERE code='role:assign');
--     DELETE FROM permissions WHERE code='role:assign';   -- 仅在确认迁移完成后执行
--   * 旧库中已有通配码（user:* 等）保留，不删除；本脚本 67 条清单已含全部通配码。
--   * 自定义角色/自定义权限关联不受影响：INSERT IGNORE 不会覆盖已有行。
-- -----------------------------------------------------------------------------
