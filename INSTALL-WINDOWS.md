# Windows 新机安装指南（2026-12-21 版 · DSH 0.3.0-rc.4）

从零把「飞书 / 腾讯文档 / GitHub / 腾讯会议」助手部署到一台 Windows 电脑。预计 15–20 分钟。

## 前置

| 依赖 | 用途 | 安装 |
|---|---|---|
| DeepSeek Harness（DSH）| 运行环境（登录账号）| 官网下载桌面版 |
| Git | 拉仓库 | git-scm.com 或 `winget install Git.Git` |
| Node.js ≥ 18 | 飞书 MCP（npx 启动）| nodejs.org 或 `winget install OpenJS.NodeJS.LTS` |
| Python ≥ 3.9 | 令牌刷新 / 授权脚本 | python.org |
| 代理（可选）| GitHub 网络通道 | 默认混合端口 7897 |

## 第 1 步：拉仓库 + 一键脚本

```powershell
cd $env:USERPROFILE
git clone https://github.com/1345412477/dsh-assistant-kit.git dsh-assistant-kit
cd dsh-assistant-kit
powershell -ExecutionPolicy Bypass -File setup-windows.ps1
```

脚本会：复制手册/技能/脚本 → 写凭证 → 飞书 OAuth → 注册每小时刷新 → 注册每 2 小时同步。剩余手动步骤按下面继续。

> Mac 的自动同步因仓库放在 `~/Documents` 被 TCC 挡住而失败过——Windows 无此问题，但为了两边一致，仓库路径统一放 `%USERPROFILE%\dsh-assistant-kit`（`sync/dsh-kit-sync.ps1` 的 `$KIT_DIR` 已改）。

## 第 2 步：凭证

`python %USERPROFILE%\.dsh\scripts\setup-credentials.py`，按提示填：

- `FEISHU_APP_ID` / `FEISHU_APP_SECRET`
- `TENCENT_DOCS_TOKEN`（https://docs.qq.com/open/auth/mcp.html）
- `GITHUB_TOKEN`（细粒度 PAT：All repositories + Contents/Issues/PRs 读写 + Account read）
- `DEEPSEEK_API_KEY`（可选）

然后一次性飞书用户授权：

```powershell
python "$env:USERPROFILE\.dsh\scripts\feishu-bootstrap-oauth.py"
```

脚本监听 3000 端口回调，浏览器点授权后自动写 USER_ACCESS_TOKEN / REFRESH_TOKEN。之后由计划任务每小时刷新。

## 第 3 步：GitHub MCP 二进制

1. github.com/github/github-mcp-server/releases 下载 `github-mcp-server_Windows_x86_64.zip`
2. 解压 `github-mcp-server.exe` 到 `%USERPROFILE%\.dsh\bin\`
3. 第 4 步配置的 `github.command` 填它的完整路径（用正斜杠或双反斜杠）

## 第 4 步：MCP 配置

把 `config\mcp-manager-entry.yml` 的 `- id: mcp-manager` 段合进
`%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml`（顶层 YAML 列表）。

- 把 `/Users/terrytang` 替换成你的 `%USERPROFILE%`（正斜杠：`C:/Users/你的名字`）
- `github.command` 填 `...\github-mcp-server.exe` 完整路径
- 若已有 `- id: mcp-manager` 段：改它的 `config.servers`，**不要重复追加**
- 三台 MCP 都是 `toolLoading: on-demand`：先 `mcp__<server>__load_tools` 再调用（`MCP.md`）
- 凭证已用 `${credential:REF}` 引用；保存后 DSH 自动重载
- 需要代理时在 github.env 加 `HTTPS_PROXY` / `HTTP_PROXY`

## 第 5 步：安装 DSH 插件（插件页手动，清单见 PLUGINS.md）

- npm：`dshmarket`、`dsh-memory-evolve`、`dsh-notify-me`、`dsh-whale-widget`
- 官方连接器：`@deepseek-ai/dsh-tencent-meeting`、`@deepseek-ai/dsh-wecom`
- **不要装** `@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-tencent-docs`（与 MCP 重合；要换官方路线见 `MCP.md` §2，必须二选一）
- 安装时出现「待处理构建脚本」→ 允许这些脚本并重试（`@tencentcloud/tmeet` 需要）。
- 装完 **dsh-memory-evolve** 后必跑：

```powershell
python "$env:USERPROFILE\dsh-assistant-kit\scripts\apply-memory-evolve-patch.py"
```

（DSH 0.3.x 不补会 `ctx.root` 报错 → memory / dtodo / skill_manage 全部消失。）

Windows 桌面端通知由宿主发原生 Toast（审批带「同意 / 拒绝」按钮），**不需要**编译 macOS 的通知助手。

## 第 6 步：验证

完全重启 DSH，新会话说「看下我的飞书」（模型会先 `mcp__feishu__load_tools`）。
检查计划任务：`schtasks /Query /TN DshKitSync` 与 token 刷新任务。日志：`%USERPROFILE%\.dsh\scripts\kit-sync.log`。

## 常见问题

- **memory / dtodo 工具消失** → 跑 `apply-memory-evolve-patch.py`，重启 DSH。
- **MCP 工具不见了** → 预期（on-demand）；先 `mcp__<server>__load_tools`。
- **飞书 99991677** → `python %USERPROFILE%\.dsh\scripts\feishu-refresh-token.py`；refresh token 失效就重跑 bootstrap OAuth。
- 更多：`handbooks/feishu-assistant.md` §0、§6、§10、§12。
