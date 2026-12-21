# macOS 换机指南（2026-12-21 版 · DSH 0.3.0-rc.4）

把本机助手体系迁到另一台 Apple Silicon Mac。预计 10–15 分钟。

## 前置

- DeepSeek Harness 0.3.x 已装并登录账号（账号只同步模型调用身份，**不**同步插件/MCP/经验）
- Git、Node.js ≥ 18、Python ≥ 3；能访问 GitHub（需要代理时自备，默认 7897）
- 新机 profile 是 **desktop**（`~/.dsh/profiles/desktop/`）

## 第 1 步：拉仓库到 `~/dsh-assistant-kit`

```bash
git clone https://github.com/1345412477/dsh-assistant-kit.git ~/dsh-assistant-kit
cd ~/dsh-assistant-kit
bash setup-mac.sh
```

⚠️ **不要放 `~/Documents`**。macOS TCC 会挡住 launchd 的 git（日志 `Unable to read current working directory: Operation not permitted`），自动同步会静默全失败——之前的仓库就是这样从 12-02 起没再同步过。放到家目录 `~/dsh-assistant-kit`。
如果已经放错：`mv` 过去，并把 `~/.dsh/scripts/dsh-kit-sync.sh` 的 `KIT_DIR` 改成 `$HOME/dsh-assistant-kit`，再 `launchctl kickstart -k gui/$(id -u)/com.terrytang.dsh-kit-sync`。

脚本会：复制手册/技能/脚本 → 交互式写凭证 → 飞书用户 OAuth → 注册 launchd（每小时令牌刷新 + 每 2 小时同步）。剩下的按下面继续。

## 第 2 步：凭证（脚本会引导）

`python3 ~/.dsh/scripts/setup-credentials.py`，凭证 ref 共 6 项：

| ref | 说明 |
|---|---|
| `FEISHU_APP_ID` / `FEISHU_APP_SECRET` | 飞书自建应用 |
| `FEISHU_USER_ACCESS_TOKEN` / `FEISHU_USER_REFRESH_TOKEN` | `feishu-bootstrap-oauth.py` 写入，自动每小时刷新 |
| `TENCENT_DOCS_TOKEN` | https://docs.qq.com/open/auth/mcp.html 取；过期报 400006 就重取 |
| `GITHUB_TOKEN` | 细粒度 PAT（All repos + Contents/Issues/PRs 读写 + Account read）|
| `DEEPSEEK_API_KEY`（可选）| 另装的直连 key；DSH 账号登录不用它 |

`python3 ~/.dsh/scripts/feishu-bootstrap-oauth.py` 跑飞书 OAuth（监听 3000 回调，浏览器点授权）。

## 第 3 步：装 DSH 插件（插件页手动）

侧边栏 **插件** → 装（清单和注意事项见 `PLUGINS.md`）：

- npm：`dshmarket`、`dsh-memory-evolve`、`dsh-notify-me`、`dsh-whale-widget`
- 官方连接器：`@deepseek-ai/dsh-tencent-meeting`、`@deepseek-ai/dsh-wecom`
- **不要**装 `@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-tencent-docs`：和现有飞书/腾讯文档 MCP 重合（要换官方路线看 `MCP.md` §2，必须二选一）
- 出现「待处理构建脚本」时允许并重试（`@tencentcloud/tmeet` 需要它才能出可执行文件）

装完立刻做两件事（详见 `PLUGINS.md`）：

```bash
python3 ~/dsh-assistant-kit/scripts/apply-memory-evolve-patch.py   # 不做则 memory/dtodo 工具全消失
bash ~/.dsh/profiles/desktop/node_modules/dsh-notify-me/macos/build.sh
```

## 第 4 步：MCP 配置

活跃文件 `~/.dsh/profiles/desktop/cordis.patch.yml`（顶层 YAML 列表）。把 `config/mcp-manager-entry.yml` 的这一段 `- id: mcp-manager` 合进去（没有旧段就追加）：

```bash
mkdir -p ~/.dsh/backups
cp ~/.dsh/profiles/desktop/cordis.patch.yml ~/.dsh/backups/cordis.patch.yml.bak-$(date +%Y%m%d-%H%M%S)
echo >> ~/.dsh/profiles/desktop/cordis.patch.yml   # 补一个换行，避免上一行末尾没换行
sed "s|/Users/terrytang|$HOME|g" ~/dsh-assistant-kit/config/mcp-manager-entry.yml >> ~/.dsh/profiles/desktop/cordis.patch.yml
```

- 如果文件里**已有** `- id: mcp-manager` 段：**不要重复追加**，把它的 `config.servers` 替换成模板内容（或只改 servers 下的三台）。
- `command` 必须写**绝对路径**且文件存在：`~/.dsh/bin/npx`（包装：本地 node + npmmirror，见下）与 `~/.dsh/bin/github-mcp-server`。
- 三台 MCP 都是 `toolLoading: on-demand`：先 `mcp__<server>__load_tools` 再用（`MCP.md` §3）。
- 凭证引用 `${credential:REF}` 已写在模板里，不需要明文。
- 保存后 DSH 会自动重载（Loader watch）。不需要重启。

`~/.dsh/bin/npx` 本机包装内容（新机可照抄；`node-dist` 用 npmmirror 下载 node）：

```sh
#!/bin/sh
NB="$HOME/.dsh/bin/node-dist/bin"
export PATH="$NB:$PATH"
export npm_config_registry=https://registry.npmmirror.com
exec "$NB/npx" "$@"
```

GitHub MCP 二进制：从 github.com/github/github-mcp-server/releases 下载 `github-mcp-server_Darwin_arm64.tar.gz` 解压到 `~/.dsh/bin/github-mcp-server`（`chmod +x`）。本机试过直连可用，模板没有写 proxy env；需要就自己加 `HTTPS_PROXY`/`HTTP_PROXY`。

## 第 5 步：验证

1. 完全退出 DSH 再开。
2. 新会话：「列出我的 GitHub 仓库」→ 应先 `mcp__github__load_tools`，再调 `list_repositories` 类工具；「看下我的飞书」同理（先 `mcp__feishu__load_tools`）。
3. 工具条里没有 387 个 MCP 工具，只有 3 个 `load_tools`。

```bash
launchctl list | grep terrytang      # 有 com.terrytang.feishu-token-refresh 和 com.terrytang.dsh-kit-sync
tail -20 ~/.dsh/scripts/kit-sync.log # 最近一轮结尾应是 ---- 本轮结束 ----
```

## 常见问题

- **自动同步没跑**：多半是 TCC（仓库在 Documents 或 launchd 没文件访问权限）。把仓库搬到 `~/dsh-assistant-kit`；或给 `/bin/bash` 完全磁盘访问权限（系统设置 → 隐私与安全性 → 完全磁盘访问）。
- **memory / dtodo 工具消失**：跑 `apply-memory-evolve-patch.py`，重启 DSH。
- **MCP 工具不见了**：这是 on-demand 的预期——先 `mcp__<server>__load_tools`；`cordis.patch.yml` 里的 `toolLoading` 别删。
- **飞书 99991677 / 令牌过期**：`python3 ~/.dsh/scripts/feishu-refresh-token.py`；refresh token 失效就重跑 bootstrap OAuth。
- 更多：`handbooks/feishu-assistant.md` §0 令牌管线、§6 权限、§10 GitHub、§12 换机。
