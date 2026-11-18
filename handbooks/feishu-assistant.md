# 飞书文档助手手册

> 维护：lead 会话 2026-11-15 建立并通过实测验证。使用前先通读。飞书 MCP 的 serverName 是 `feishu`，工具名形如 `mcp__feishu__bitable_v1_appTableRecord_search`。

## 0. 连接与令牌管线

- MCP：`@larksuiteoapi/lark-mcp` 0.5.1，stdio，`--token-mode user_access_token`，配置在 `~/.dsh/profiles/desktop/cordis.patch.yml` 的 `mcp-manager` 条目（servers.feishu）。
- 凭证：`~/.dsh/.credentials.yaml` refs：`FEISHU_APP_ID` / `FEISHU_APP_SECRET` / `FEISHU_USER_ACCESS_TOKEN` / `FEISHU_USER_REFRESH_TOKEN`。
- 令牌直通：env `USER_ACCESS_TOKEN` 引用凭证；**每小时刷新由 macOS launchd 后台执行**（`~/Library/LaunchAgents/com.terrytang.feishu-token-refresh.plist`，uid 502，StartInterval 3600 + RunAtLoad，完全静默不占会话；`launchctl kickstart gui/502/com.terrytang.feishu-token-refresh` 可手动触发；卸载用 `launchctl bootout gui/502/com.terrytang.feishu-token-refresh`）；凭证变更自动触发 MCP 连接重建。
- 令牌失效自救：运行 `python3 ~/.dsh/scripts/feishu-refresh-token.py`；若 refresh_token 失效（约 30 天不活动），需重新走 OAuth 授权（监听 3000 端口收回调，授权 URL 用 accounts.feishu.cn/open-apis/authen/v1/authorize，scope 见 §6）。
- lark-mcp 0.5.1 的 stdio 模式**不会**用 refresh_token 自动续期（loadFromStorage 直接清过期令牌），所以必须走上述管线，别删定时任务。

## 1. 工具暴露情况（实测 2026-11-15）

-t 列表请求 + 已授权 scope 共同决定实际暴露集，观察结果比 -t 更宽：
- **bitable.v1 全域暴露**（46 个：record 全套、field 全套、view、role、form、workflow、dashboard、appTable batch/patch/delete）
- **docx.v1 全域暴露**（documentBlock 全套、descendant、convert、document.create/get、chatAnnouncement 块）
- **sheets.v3 全域暴露**（电子表格：query/find/replace/filter 视图等，未请求但出现了）
- drive：file.createFolder/move/delete/copy/list、media 上传/下载、exportTask、permissionMember/permissionPublic
- wiki：spaceNode.create/list/copy/move/moveDocsToWiki、getNode、v1 search（**space.list 未暴露**，需时验证）
- **im 仅 chat.list/chatMembers.get**（message.create 被 scope 过滤——需 im:message:send_as_user / im:message）
- **contact.v3.user.batchGetId 未暴露**（需 contact:user.employee_id:readonly 之类）
- 规律：用时先确认工具存在；缺则「后台补 scope + 调整 -t 列表 + 等重载」。未启用的大域（hire/corehr/mail/vc/calendar 等 1000+ 工具）按需再加。

## 2. 多维表格 Bitable ⭐

### 2.1 模型
App(app_token, URL /base/xxx) → Table(table_id, tbl…) → View(view_id, vew…) / Field / Record(record_id, rec…)。记录 fields 的 key 是**字段名**（不是 field_id）。

### 2.2 字段类型（appTable.create / appTableField.create）
| type | 含义 | property / ui_type 要点 |
|---|---|---|
| 1 | 文本 | ui_type Text/Email/Barcode；无 property |
| 2 | 数字 | formatter："0"/"0.00"/"¥0.00"；**百分比格式（"0%"）必须 ui_type:"Progress"**（会自动加 min:0,max:1）——纯 Number 用 "0%" 报 1254001（实测） |
| 3/4 | 单选/多选 | property.options:[{name}]，color 自动分配；记录里传**新选项名会自动创建选项**（实测确认） |
| 5 | 日期 | date_formatter（yyyy/MM/dd 等）；值=13位毫秒时间戳（秒级报 1254064） |
| 7/13/15 | 复选框/电话/超链接 | 无 property |
| 11 | 人员 | property.multiple；值=[{id}]，配 user_id_type（open_id 默认） |
| 17 | 附件 | 值=[{file_token}]，token 须先经 drive media 上传（parent_type=bitable_image 等） |
| 18/21 | 单/双向关联 | property.table_id 必填；值=record_id 数组；**读取时是 {link_record_ids:[…]}，写时是数组**（不对称！） |
| 20 | 公式 | formula_expression；**不可写** |
| 22 | 地理位置 | input_type；写=“经度,纬度”字符串 |
| 1001-1005 | 创建/修改时间、创建/修改人、自动编号 | 自动生成不可写 |

首列（is_primary）只支持 1/2/5/13/15/20/22。字段名**逐字符精确匹配**（1254045），lead 曾连错三次「截止日期」——写 JSON 用 Unicode 转义（截=\u622a 止=\u6b62）规避。

### 2.3 记录值格式（写）
```json
{"文本": "纯字符串", "数字": 10, "单选": "选项名", "多选": ["a","b"],
 "日期": 1794931200000, "复选框": true, "人员": [{"id":"ou_…"}],
 "电话": "130…", "超链接": {"text":"显示字","link":"https://…"},
 "附件": [{"file_token":"…"}], "关联": ["rec…"], "位置": "116.39,39.90"}
```
读取形态差异：文本恒为 segment 数组 [{type:"text",text:…}]（取 [0].text 或拼接）；单选=string；多选=string[]；人员=含 name/email 对象数组；关联={link_record_ids:[…]}；自动编号=string。

### 2.4 查询（record.search / list）
- search body：{view_id?, field_names?[], sort:[{field_name,desc}], filter:{conjunction:"and"|"or", conditions:[{field_name,operator,value:[…]}]}, automatic_fields?}；page_size≤500+page_token。
- **view_id 与 filter/sort 同用时视图被忽略**。
- operator 矩阵：文本/数字/单选/多选/人员/关联 → is,isNot,contains,doesNotContain,isGreater,IsLess,isGreaterEqual,isLessEqual；数字条件值传**字符串**（"10000.0"）；**日期仅 is/isEmpty/isNotEmpty/isGreater/isLess**，is 需 ["ExactDate","毫秒戳"] 或 ["Today"]；复选框仅 is(["true"])；附件仅 isEmpty/isNotEmpty(value:[])；**like/in 未支持**；公式/查找引用不可筛。
- ⚠️ 当前**不可用**：应用缺 bitable:app / bitable:app:readonly / base:record:retrieve，search/list/get 全部 99991679，需用户后台补权限（§6）。

### 2.5 坑清单（全部实测或官方错误码佐证）
1. 同表写接口**不支持并发**（1254291）：批量写串行 + 间隔 ~1s，或带 client_token 幂等。
2. 字段名不匹配 1254045；人员 ID 类型不符 1254066（ou_ 配 open_id）；数字传字符串 1254015；日期秒级 1254064。
3. app.create 自带默认表「数据表」含一条空记录，正式使用前删。
4. 容量：记录≤2万/表、批量≤1000/次、单格文本≤10万字符。
5. 频率：create 50/s、search 20/s；并发写冲突可重试。
6. 练习场：app_token `<BASE_APP_TOKEN>`（"AI助手练习场（可随时删除）"），试验田 <BASE_TABLE_ID> 覆盖 8 种字段类型。

## 3. 云文档 docx

### 3.1 块模型
块树根=page(block_type=1, block_id==document_id)。常用：2 text、3-11 heading1-9、12 bullet、13 ordered、17 todo(style.done)、14 code(style.language)、15 quote、19 callout(emoji_id+背景色)、22 divider(传{})、27 image(token 只读)、31/32 table/table_cell(row_size/column_size/header_row)、18 bitable、24/25 grid 分栏。文本元素：text_run(bold/italic/strikethrough/inline_code/link 需 urlencode/颜色)、mention_user、mention_doc、equation(KaTeX)。

### 3.2 markdown 导入（docx.builtin.import）
支持：标题1-9、粗斜删/行内代码/链接、有序无序**待办**(- [ ])、代码块(语言)、引用、表格、分割线、图片(仅 upload 后引用，本地路径不解析)。
不支持/降级：callout、分栏、公式块（$$ 降级为文本）、HTML、脚注、嵌套引用。**导入落点=云空间根目录**；file_name 即文档名（≤27 字符）；无需 markdown 里写 H1（会与标题重复）。
底层：media 上传(parent_type=ccm_import_open, file_token 5 分钟有效) → import_task.create(type=docx) → 轮询 get。

### 3.3 编辑已有文档
- 读结构：documentBlock.list（分页）；rawContent 只有纯文本（表格/图片/样式全丢）——机器读结构必须 block.list。
- 插入：documentBlockChildren.create（单层，index=-1 追加）；**documentBlockDescendant.create**（一次插嵌套块树，≤1000 块，临时 ID 经 block_id_relations 映射，根操作 block_id 填 document_id）。
- 改删：documentBlock.patch / batchUpdate（replace_image 换图）；children.batchDelete。
- md→块再插入：document.convert 拿块树 → descendant.create；图片 patch replace_image。
- 写权限 scope：docx:document / docx:document:write_only（未授权时补，见 §6）。
- **实测（2026-11-15）**：自有文档在 docx:document:readonly 下即可块写入——descendant.create 验证通过（heading2+bullet 插入成功，临时 ID 经 block_id_relations 映射回真实 ID，index=-1 为末尾追加）；drive file.delete 验证通过（**返回空体 {} 即成功**，文件进回收站）。markdown 导入的块映射实测：H1→页面标题（file_name 即标题，勿再写 H1）、##→heading2、---→divider(22)、- →bullet(12)、嵌套列表→children 树、**粗体**→text_run.bold。

### 3.4 图片与素材
drive media upload：form-data（file_name, parent_type=docx_image/docx_file/ccm_import_open/bitable_image, parent_node, size≤20MB 超限分片）→ file_token（boxcn…）→ image 块/附件块；下载 batchGetTmpDownloadUrl（24h）。

## 4. 权限与文件管理

- permissionMember.create：path token+query type(doc/docx/sheet/bitable/folder…)；body member_type(email/openid/…) + member_id + perm(view/edit/full_access)。
- permissionPublic.patch：链接分享范围（组织内可读/可编辑）。
- 文件夹：file.createFolder(name, folder_token=root 传空)；file.move(type=docx/explorer, folder_token)；file.delete。
- 应用身份创建的文档在「应用云空间」，用户看不见——要用 user 身份或加协作者。
- 应用不能直接加为文件夹协作者（无效）；文件夹共享走群机器人。

## 5. 知识库 Wiki

- space.list 列空间；spaceNode.list 列节点（含 has_child）；spaceNode.create（obj_type=docx，space_id，father_node_token？空=顶级，title）；spaceNode.move / moveDocsToWiki（云文档入知识库）；getNode 换 token（wiki URL → obj_token）。
- 已知空间：示例知识库 <WIKI_SPACE_ID_示例知识库>；软件开发全流程（培训）<WIKI_SPACE_ID_软件开发全流程>；新人入职指北 <WIKI_SPACE_ID_新人入职指北>。

## 6. 权限现状

- ✅ **已全部打通**（2026-11-16）：用户后台开通并发布 `base:record:retrieve` + `bitable:app:readonly`，重新授权后 record search/list/get 实测可用（练习场 3 条记录查询验证 ✓）。
- 当前用户令牌授权范围（23 项，重授权时以此为准）：offline_access, space:document:retrieve, docx:document:readonly, docs:document.content:read, docs:document.media:download, drive:drive.metadata:readonly, drive:file:download, drive:file:view_record:readonly, search:docs:read, wiki:space:retrieve, wiki:node:retrieve, wiki:node:read, sheets:spreadsheet:read, sheets:spreadsheet.meta:read, base:app:read, base:table:read, base:record:read, base:record:retrieve, bitable:app:readonly, im:message:readonly, im:chat:read, contact:user.basic_profile:readonly, auth:user.id:read
- 未来可能要补（用到时再走「后台开通→发布→重新授权」流程）：docx:document（块编辑写权限，自有文档实测已可用）、drive:drive（文件删移动）、sheets 写、im:message:send_as_user（发消息）、contact:user.employee_id:readonly（解锁 contact.v3.user.batchGetId 工具）。
- 实测规律：写接口（create/update）在缺对应写 scope 时也可能成功；读接口（search/list/get）严格要求 retrieve/readonly 类——飞书权限命名细节务必以报错为准。

## 7. 用户上下文

- 租户：<公司名>（<租户>.feishu.cn）；用户 open_id：<OWNER_OPEN_ID>（<用户>）。
- 周报惯例：标题「11月2周 | 姓名」，三大块 1️⃣Hiring-System 2️⃣Team-Building（标题行带漏斗数字）3️⃣学习；不写署名行（标题已有名字）。
- 多维表格实战案例：「Interview Question Bank」招聘面试题库（知识库节点 <WIKI_NODE_INTERVIEW_BANK>）。

## 8. 飞书模板设计语言（写文档/建表前先对照）⭐

研究来源：官方模板库帮助中心、团队工作周报/OKR周报/招聘实践/项目管理系统等官方模板（详见 lead 会话 2026-11-15 模板研究报告）。

### 8.1 周报骨架（官方标准，<用户> 的三段式完全兼容）
- 头部元信息：部门、时间区间、@成员（2-3 行）
- ① 本周总结/已完成：**按项目分块**（项目名+@负责人），条目=做了什么→结果（数据说话），完成项用待办打勾
- ② 风险同步：描述→影响→推进方案/需谁决策，用引用块或 ⚠️
- ③ 下周计划：每条 = @负责人 + 截止时间（可转待办）
- 进阶：关键指标表（指标/数值/环比）置顶；OKR 达成用 红(低于)/黄(符合)/绿(超出) 三色标注

### 8.2 招聘多维表格标准设计（一表串全流程）
主表「招聘进度总表」字段：候选人姓名(文本)、岗位名称(**关联岗位表**)、来源渠道(单选：内推/BOSS/官网)、当前状态(单选配色：📄简历待筛→🗣初试→💬复试→💼Offer→✅已入职→❌已淘汰)、投递/预计入职时间(日期)、简历附件(附件)、面试官(人员·多选)、面试评价(富文本)、评分(数字/评分)。
配套表：面试记录表(轮次/提问/表现/评分)、入职管理表(入职日期+试用期+到期提醒)。
视图：表格(按岗位分组)、**看板按「当前状态」分组(=招聘漏斗)**、面试官个人视图、表单视图(候选人自填)。
自动化：状态变更→通知面试官；进 Offer→自动建拟入职记录。
**<用户> 场景适配**：试岗追踪复用入职管理表；现有 57→8→5→2→3 漏斗就是看板分组的现实数据。

### 8.3 项目管理标准结构（4 表 + 2 自动化 + 1 仪表盘）
「项目维度表」(项目/进度/起止)、「工作计划表」(任务/优先级/执行人/进展，**关联项目表**)、「进度同步汇总」、「项目人员信息」；自动化：周五进度提醒、进展变更同步。
视图公式：表格按项目/优先级/状态分组；看板=未开始/进行中/已完成/已停滞；甘特按起止日期；表单视图周期收集。
Bug/需求管理同构：需求表(状态+优先级+负责人)、Bug 表(严重程度单选配色+复现步骤富文本)。

### 8.4 会议纪要骨架
基本信息(主题/时间/参会人)→决策事项→各方观点→最终结论→待办行动项。三要素=**结论、行动项(@人+截止日)、争议点**。

### 8.5 入职指南骨架
「XXX，欢迎加入我们！」→一、公司及部门介绍→二、新人任务(按周拆，@人+截止)→三、必读资料(制度/知识库/常用群)。

### 8.6 设计语言七原则
1. **Emoji 即章节导航**（1️⃣2️⃣3️⃣、💡提示、⚠️风险、✅完成、❌淘汰）
2. **@ 一切**：@人=责任人、@文档=引用；待办必带 @人+截止时间
3. **单选字段=红黄绿语义色**（绿正常/黄风险/红滞后），周报与看板共用色彩语义
4. **Callout**：💡使用说明开头、📌关键结论；字段化数据内嵌表格
5. 表格 vs 列表：要筛选/分组/统计→多维表格；叙述进展→文档列表；元数据→开头元信息块
6. 标题 ≤3 级，每级一个主题；条目数据结果导向
7. **状态驱动自动化**：流程表配「状态变更→通知/建记录/提醒」；周期收集用表单视图，汇总用仪表盘

## 9. 腾讯文档 MCP（2026-11-17 接入）

- 官方端点 `https://docs.qq.com/openapi/mcp`（Streamable HTTP），serverName `tencent-docs`，工具前缀 `mcp__tencent-docs__*`
- 鉴权：Header `Authorization: <个人Token>`（**无 Bearer 前缀**）。Token 来自 https://docs.qq.com/open/auth/mcp.html（QQ/微信登录后复制），存于凭证 ref `TENCENT_DOCS_TOKEN`
- **Token 过期表现：错误码 400006** → 让用户重新访问授权页复制新 Token，更新凭证 ref 即可（无自动续期；个人 token 有效期官方未注明，实测长期稳定）
- **错误码 400007 = 需要腾讯文档超级会员**（部分高级操作），告知用户升级链接 https://docs.qq.com/vip?immediate_buy=1
- **频率限制**：免费 2000 次/天，超级会员 2 万/天，Plus 4 万/天
- **工具 227 个**，常用域：
  - `create_smartcanvas_by_mdx`（⭐创建智能文档，MDX 格式；图片须先 `upload_image` 拿 image_id）——注意实际工具名是 **_by_mdx** 不是 _by_markdown
  - `doc_create_with_markdown`（创建 Word 类在线文档 DOC）、`doc_*`（DOC 文档块级读写全套：insert_text/replace_text/表格/批注/页眉页脚/书签等，能力比飞书 MCP 的块工具更细）
  - `smartsheet.*`（智能表格 = 腾讯文档版多维表格：list_tables/add_fields/add_records/update_records/list_records/add_view 等，入口先 `smartsheet_list_tables` 拿 sheet_id）
  - `sheet_*`（在线表格 Excel 类读写）、`slide_*`（幻灯片全套）、`create_mind_by_markdown`（思维导图）、`create_flowchart_by_mermaid`（流程图，mermaid 须英文）
  - `manage.*`（空间/文件管理：create_file/folder_list/search_file/rename/delete/move/copy/export、recent_online_file）
  - `scrape_url`+`scrape_progress`（网页剪藏→智能文档，轮询至 status=2）、`ocr_extract/ocr_toexcel/ocr_toword`（图片 OCR）
  - `get_user_info`（验证鉴权）、`get_content`（读文档纯文本）
- 工作流：创建优先 smartcanvas；编辑已有智能文档先 `smartcanvas_find` 定位元素再 `smartcanvas_edit`；智能表格先 `smartsheet_list_tables`
- 与飞书 MCP 并存互不干扰；用户腾讯文档账号昵称 <腾讯文档昵称>（user_id <TENCENT_DOCS_USER_ID>，微信登录）

## 10. GitHub MCP（2026-11-17 接入）

- 官方本地版服务器 `~/.dsh/bin/github-mcp-server`（v2.2.0，从 github releases 下载的 Darwin arm64 二进制），stdio 模式，serverName `github`，工具前缀 `mcp__github__*`
- 鉴权：env `GITHUB_PERSONAL_ACCESS_TOKEN`（凭证 ref `GITHUB_TOKEN`，细粒度 PAT，用户 2026-11-17 创建：Contents/Issues/PRs 读写）
- **网络依赖**：GitHub API（api.github.com / api.githubcopilot.com）在该网络环境间歇性可达；服务器进程注入 `HTTPS_PROXY/HTTP_PROXY=http://127.0.0.1:7897`（clash 混合端口）走代理。代理节点到 GitHub 的路由本身也会间歇中断——工具调用报 TLS handshake timeout / 000 时，先 curl 走代理重试，仍不通则提示用户在 clash 里切换节点，恢复后无需改配置直接可用
- 工具 46 个（default toolset）：get_me、repos（读写）、issues、pull_requests（创建/合并/评审）、get_file_contents、push_files、list_commits、code search 等
- ✅ **已全通**（2026-11-17）：PAT 验证通过，get_me 实测返回用户身份。账号：login `1345412477`（Magicer丶，user_id 149931268，公开仓库 11 个）。注意 GitHub 网络间歇性可达——调用失败先按下方网络依赖排查，网络恢复后无需改配置
- ✅ **权限已升级全量 + 全工具集**（2026-11-18）：PAT 改为 All repositories + 全部仓库权限读写 + Account 读；服务器加 `--toolsets all`（Actions/Projects/代码安全/Dependabot/通知等全部工具集已挂载）。实测：Actions 列工作流 ✓、仓库搜索含私有 ✓
- ⚠️ **通知接口（list_notifications）对细粒度 Token 恒为 403**——GitHub 已知限制：通知 API 只支持经典 Token。需要通知功能时：另建 Classic Token（勾 notifications + repo scope）发给我加为备用连接，或忽略此限制
- 仓库级 403 带有「disabled for this repository」字样 = 权限正常、该仓库未开启对应功能（如 Dependabot alerts），不是 Token 问题
- Token 失效表现：401/Invalid token → 让用户重新生成 PAT 并更新凭证 ref `GITHUB_TOKEN`
- 升级方式：从 github.com/github/github-mcp-server/releases 下载新版替换 ~/.dsh/bin/github-mcp-server（走代理下载，大文件用 curl -C - --retry 断点续传）

## 12. 换机迁移（✅ 已完成，2026-11-18）

- 迁移方案：私有仓库 `dsh-assistant-kit`（github.com/1345412477/dsh-assistant-kit，Private）+ 新机为 **Windows**
- 套件已推送：手册/技能/脚本/MCP管理面板插件源码/INSTALL-WINDOWS.md/INSTALL-MAC.md/config 模板/launchd plist（20 文件，main 分支）
- **新机部署**：登录 GitHub → 打开仓库 → Code → Download ZIP（或 git clone）→ 按 `INSTALL-WINDOWS.md` 逐步执行（含凭证重新授权：setup-credentials.py + feishu-bootstrap-oauth.py）
- **经验同步机制**：以后任何一台机器的会话学到新经验/改了配置，把变更 commit 到这个仓库；另一台机器 git pull 即同步。**手册是唯一权威来源，改动必回写**
- Windows 差异已备好：setup-windows-task.ps1（每小时定时刷新）、github-mcp-server_Windows_x86_64、脚本跨平台兼容、代理端口注释
- 仓库地址含 Token 的 remote 已从本地 .git/config 移除（安全）

## 13. Codex CLI（2026-11-18 修复记录）

本机有两套 Codex CLI：Homebrew/npm 全局（属用户 justinblue，/opt/homebrew/bin/codex）与 ChatGPT 桌面应用内置版（/Applications/ChatGPT.app/.../codex，版本更新）。两者共用 ~/.codex/config.toml。

- **教训 1**：DSH 的 subagent_codex 按 PATH 解析 `codex`，PATH 里解析到哪个版本就用哪个——版本过旧会报 product-error（turn 阶段失败，无详细原因）
- **教训 2**：ChatGPT 桌面应用会把 `model = "gpt-6.2-sol"`、`model_reasoning_effort = "ultra"` 写进 config.toml——旧版 CLI（≤0.137）不认识这些值：ultra 报 config 加载错误；gpt-6.2-sol 被服务端以 model_not_found 拒绝；且旧版连模型列表响应都解析不了（unknown variant `max`，非致命）
- **修复**：npm 全局目录属 justinblue 不可写 → 改用用户前缀安装 0.169.1（`npm install -g --prefix ~/.npm-global @openai/codex@0.169.1`）→ 替换 PATH 符号链接 `/opt/homebrew/bin/codex → ~/.npm-global/bin/codex`（terrytang 在 admin 组，可操作）→ config 里 model 行注释掉（CLI 走账号默认模型），reasoning effort 用 xhigh
- **现状**：codex 0.169.1 全链路可用（DSH 委派实测 ✓）。注意：ChatGPT 桌面应用以后可能把 model 行改回它自己的选择——若 CLI 再报 model_not_found，检查 config.toml 的 model 行是否被应用改写，注释掉即可
- **账号可用模型目录**（chatgpt.com/backend-api/codex/models?client_version=<版本>，Bearer 用 auth.json 的 tokens.access_token，Header 带 ChatGPT-Account-Id；2026-11-18 查询）：gpt-6.2-sol（默认主力）、gpt-6.2-astra（最强复杂编码）、gpt-6.1-terra（视觉/高效）、gpt-reserve（轻量代理编码）、gpt-6.1-sol、gpt-6-astra、gpt-6-sol、gpt-6-luna、gpt-5.6-sol/terra/luna（legacy）、codex-auto-review。推理档：low/medium/high/xhigh/max/ultra（部分模型到 max 为止）。⚠️ gpt-5.1-codex-max 已不在目录中（ChatGPT 账号通道报 model_not_found）

## 11. DSH 插件开发经验（mcp-hub 实战，2026-11-17/18）

做「设置/插件页里的管理界面」类 UI 插件时的完整教训。插件源码：工作区 `dsh-mcp-hub/`（安装后链接此目录，文件改动即时生效，浏览器硬刷新拿新 client.js）。

### 11.1 界面位置（先分清三个入口）
- **侧边栏「插件」页**（ui-plugin-manager）：官方插件卡片（Web search、**MCP 管理** 等）+ 实验性插件 + 已安装插件。带配置页的官方插件：卡片点击 → 进入其配置页面（页面自绘标题/图标/crumb）
- **设置 → 内置插件**：只读清单（插件卡片 + 运行状态），**没有任何服务器开关**——不要在这里找管理界面
- `plugins.item` 槽位注册的页面 = 侧边栏插件页里的官方插件页面；`settings.plugins.tab` = 设置内置插件区块里的标签页（两套并存）

### 11.2 ⭐ inject() face 的格式（血泪教训）
- 槽位注册的 `inject: () => <face>` 里，face 必须是**对象**，成员绑定为组件 props：`hooks: { views: store }` → 组件拿到 `props.useViews()`（hooks 成员 = store {getSnapshot, subscribe}，渲染器生成 use<Name> hook）
- **face 返回数组 = 服务绑定失败 = 组件渲染崩溃 = 页面空白**（无任何错误提示）——第一版就是这么失败的
- **最稳方案：组件完全不依赖注入绑定**——在 apply(ctx) 作用域里捕获服务引用（`const form = ctx.configForms.get(ENTRY_ID)`、`const mgr = () => ctx.remote.mcpManager`），组件以闭包访问；inject face 返回空对象或不传
- 渲染兜底：`SafeXxxTab(props)` 包装 try/catch，崩溃时渲染红色错误文字而不是白屏

### 11.3 数据获取的稳健姿势
- 服务器列表**优先用 `mgr().list()`**（启动加载 + 定时轮询兜底），watch 流作为增强（async iterator 或 promise 都要兼容）
- 配置读取用 `configForms.get(ENTRY_ID).getSnapshot()`（status: loading/ready/unavailable；value = schema 解析后的完整配置，含 servers）
- Volatile 配置字段在 settings describe 里的暴露**未完全验证**——组件数据源不要单一依赖 describe 快照

### 11.4 写入
- 开关写法：`form.mutate([{op:'set', path:['servers', name, 'enabled'], value: next}])`（path 是**段数组**；原子、revision 防冲突；对 Volatile 字段实测有效）
- 写入立即生效（manager 自动重建连接实例），并持久化到 profile 配置

### 11.5 其他教训
- 设置对话框里能看到的分区（账号/通用/模型/内置插件/Agent 预设）是各客户端模块注册的；新增分区走 `settings.section`，插件页标签走 `plugins.item`
- 插件清单页（内置插件）搜索过滤只作用于清单卡片；官方配置页卡片在「官方」分组，搜索词不含其标题时会被过滤掉——别把过滤后的视图当成"页面不存在"
- bundle 详情页标题用 meta.title；DETAIL.md 读取失败会显示原因 + Retry
- 安装：`plugin_manager install_bundle` + 工作区绝对路径；本地目录安装是**链接**，改文件即改插件；卸载用 remove_bundle
