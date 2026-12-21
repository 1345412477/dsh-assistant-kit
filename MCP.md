# MCP 接入现状与去重（2026-12-21 整理）

> 适用 DSH **0.3.0-rc.4** · desktop profile · `cordis.patch.yml` 的 `mcp-manager` 条目。
> 结论：**每台服务只留一条接入**；三台 MCP 全部改为**按需加载**（`toolLoading: on-demand`）。

## 1. 保留的 MCP（唯一接入）

| serverName | 连接方式 | 工具数 | 加载方式 | 鉴权 |
|---|---|---|---|---|
| `feishu` | stdio：`npx -y @larksuiteoapi/lark-mcp mcp --token-mode user_access_token -t <白名单>` | 55 | on-demand | env `APP_ID`/`APP_SECRET`/`USER_ACCESS_TOKEN` ← `${credential:FEISHU_*}`
| `tencent-docs` | streamable-http：`https://docs.qq.com/openapi/mcp` | 257 | on-demand | header `Authorization: ${credential:TENCENT_DOCS_TOKEN}`（**无 Bearer 前缀**）
| `github` | stdio：`~/.dsh/bin/github-mcp-server stdio --toolsets all` | 77 | on-demand | env `GITHUB_PERSONAL_ACCESS_TOKEN` ← `${credential:GITHUB_TOKEN}`

## 2. 去掉了哪些重合（2026-12-21）

| 重合项 | 处理 | 原因 |
|---|---|---|
| `@deepseek-ai/dsh-feishu`（官方连接器，lark-cli） | 插件仍装着，但 `cordis.patch.yml` 加 `- id: feishu / disabled: true` | 与 `feishu` MCP 完全重合；且 lark-cli 未配置（`auth status` = not_configured）。一条飞书线只留 MCP |
| `@deepseek-ai/dsh-tencent-docs`（官方连接器，OAuth） | `- id: tencent-docs / disabled: true` | 与 `tencent-docs` MCP 完全重合，且未授权。**两者不能同时启用**：插件会注册同名 server `tencent-docs`，名字冲突会加载失败 |
| `@local/mcp-hub` 插件 | 2026-12-14 已卸载，仓库源码已删除 | DSH 0.3 已内置 MCP 管理 / 设置页，不需要自研面板 |
| `@deepseek-ai/dsh-tencent-meeting`（tmeet） | **保留** | 无重合；本机已登录（access token 过期待自动刷新，refresh 有效） |
| `@deepseek-ai/dsh-wecom`（wecom-cli） | **保留** | 无重合；已装、当前未授权（授权入口在插件页） |

> 如果以后想改走官方连接器：在插件页连接 `@deepseek-ai/dsh-tencent-docs`（OAuth）/ `@deepseek-ai/dsh-feishu`（lark-cli 登录），同时**删掉** `mcp-manager` 里同名的 server（或停用），并在 `cordis.patch.yml` 删掉对应的 `disabled: true` 行。二选一，不要双开。

## 3. 按需加载（省上下文的关键改动）

`mcp-manager.servers.<name>.toolLoading: on-demand`（DSH `dsh-mcp-client` 原生能力）。

实测（2026-12-21，改前 → 改后，`Tool.listTools`）：

- 工具表：**429 → 45**（其中 MCP 常驻工具 **387 → 0**，只剩 3 个 `load_tools`）
  - tencent-docs 257、github 77、feishu 55 → 0 常驻
- 工具 schema JSON：**612,916 → 51,259 bytes**（约 **-92%**）
- 系统提示词多了三份按需目录（原始工具名 + 一句话说明），仍比全量 schema 小得多。

### 怎么用

1. 先看系统提示词里 `On-demand tools from MCP server <name>` 的目录，挑本任务要用的**原始工具名**（不带前缀）。
2. 调 `mcp__<server>__load_tools`，参数 `{"tools": ["原始工具名", ...]}`：
   - 例：`mcp__feishu__load_tools {"tools":["drive_v1_file_list","docx_v1_documentBlock_list"]}`
   - 例：`mcp__tencent-docs__load_tools {"tools":["smartsheet.list_tables"]}`
   - 例：`mcp__github__load_tools {"tools":["get_me"]}`
3. 加载后按 `mcp__<server>__<原始工具名>` 正常调用。
4. `load_tools` 只对**当前 agent** 生效；子 agent / fork / 恢复的新会话要重新加载。

### 2026-12-21 顺手补回的两个工具

现行 `-t` 白名单比 12-02 快照少了两个日报配图链路依赖的工具，已补回：

- `docx.v1.documentBlockChildren.create`
- `docx.v1.documentBlockDescendant.create`

## 4. 配置在哪

- 活跃配置：`~/.dsh/profiles/desktop/cordis.patch.yml` → `- id: mcp-manager` → `config.servers`
- 本机完整快照：`config/snapshots/TerrydeMacBook-Air.cordis.patch.yml`
- 可照抄的段：`config/mcp-manager-entry.yml`（整段顶层 list item）/ `config/mcp-manager-servers.template.yml`（仅 servers 的 map）

新机注意：

- `command` 必须是**绝对路径**且该文件存在（本机：`/Users/terrytang/.dsh/bin/npx`、`/Users/terrytang/.dsh/bin/github-mcp-server`）。换机器/换用户名要改。
- `~/.dsh/bin/npx` 是本机包装（本地 node + npmmirror 镜像），内容见 `INSTALL-MAC.md`。
- gh 代理：本机 github server 没写 proxy env（直连成功）；如需代理，可加 `HTTPS_PROXY`/`HTTP_PROXY` 到 github.env。
- 凭证只存 ref 名：`FEISHU_APP_ID` / `FEISHU_APP_SECRET` / `FEISHU_USER_ACCESS_TOKEN` / `FEISHU_USER_REFRESH_TOKEN` / `TENCENT_DOCS_TOKEN` / `GITHUB_TOKEN`。

## 5. 为什么不是官方连接器

- 现行 `feishu-docs` 技能与整本手册（48 KB，含大量实测 API 坑）都是按 `mcp__feishu__*` / `mcp__tencent-docs__*` 工具名写的；换 lark-cli / OAuth 插件等于重写全部经验，收益只有"少配一个 token"，不是这次"整理去重"该做的事。
- 官方 `dsh-tencent-docs` 确实自带 on-demand，但需要浏览器里重新 OAuth；保留现有个人 token MCP 并开 on-demand 可零重授权达到同等上下文效果。
- 将来若要换官方连接器：按 §2 的「二选一」步骤，先连接成功再停旧 MCP。
