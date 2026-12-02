# Windows 新机器安装指南

从零把「飞书/腾讯文档/GitHub 助手」部署到一台 Windows 电脑。预计 20 分钟。

## ⚡ 快速安装（推荐：一条命令完成大半）

前置依赖装好后（见下表），在仓库目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File setup-windows.ps1
```

脚本会自动完成：复制手册/技能/脚本 → 交互式写凭证 → 飞书授权引导 → 注册每小时刷新任务。剩余手动步骤（GitHub 二进制、MCP 配置合并、插件安装）脚本结束时会在屏幕上列出。
下面是各步骤的手动细节。

## 前置依赖

| 依赖 | 用途 | 安装 |
|---|---|---|
| DeepSeek Harness（DSH）| 助手运行环境 | 官网下载安装 |
| Git | 拉取本仓库 | git-scm.com 或 `winget install Git.Git` |
| Node.js ≥ 18 | 飞书 MCP（npx 启动）| nodejs.org 或 `winget install OpenJS.NodeJS.LTS` |
| Python ≥ 3.9 | 令牌刷新/授权脚本 | python.org 或 `winget install Python.Python.3.12`（勾选 Add to PATH）|
| 代理（可选）| GitHub 网络通道 | clash 类工具，默认混合端口 7897 |

## 第 1 步：拉取本仓库

```powershell
cd $env:USERPROFILE
git clone https://github.com/1345412477/dsh-assistant-kit.git
```
（私有仓库：浏览器登录 GitHub 后也可直接下载 ZIP 解压）

## 第 2 步：复制资产到 DSH 目录

```powershell
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.dsh\handbooks", "$env:USERPROFILE\.dsh\skills\feishu-docs", "$env:USERPROFILE\.dsh\scripts"
Copy-Item dsh-assistant-kit\handbooks\feishu-assistant.md "$env:USERPROFILE\.dsh\handbooks\" -Force
Copy-Item dsh-assistant-kit\skills\feishu-docs\SKILL.md "$env:USERPROFILE\.dsh\skills\feishu-docs\" -Force
Copy-Item dsh-assistant-kit\scripts\*.* "$env:USERPROFILE\.dsh\scripts\" -Force
```

## 第 3 步：配置 MCP 服务器连接

编辑 `%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml`（没有就新建），加入以下内容（来自 `config/mcp-manager-servers.template.yml`）：

```yaml
- id: mcp-manager
  name: "@deepseek-ai/dsh-mcp-manager"
  config:
    servers:
      feishu:
        transport: stdio
        startupTimeoutMs: 90000
        command: npx
        args: ["-y", "@larksuiteoapi/lark-mcp", "mcp", "--token-mode", "user_access_token", "-t", "<工具集串，见模板文件>"]
        env:
          APP_ID: "${credential:FEISHU_APP_ID}"
          APP_SECRET: "${credential:FEISHU_APP_SECRET}"
          USER_ACCESS_TOKEN: "${credential:FEISHU_USER_ACCESS_TOKEN}"
      tencent-docs:
        transport: streamable-http
        url: "https://docs.qq.com/openapi/mcp"
        headers:
          Authorization: "${credential:TENCENT_DOCS_TOKEN}"
      github:
        transport: stdio
        startupTimeoutMs: 60000
        command: "<github-mcp-server.exe 完整路径>"
        args: ["stdio", "--toolsets", "all"]
        env:
          GITHUB_PERSONAL_ACCESS_TOKEN: "${credential:GITHUB_TOKEN}"
          HTTPS_PROXY: "http://127.0.0.1:7897"
          HTTP_PROXY: "http://127.0.0.1:7897"
```

注意：
- Windows 下 `command` 路径用正斜杠或双反斜杠
- 代理端口 7897 按新机器代理实际端口修改（无代理则删除这两行 GitHub 走直连）
- `<工具集串>` 从模板文件原样复制

## 第 4 步：写入凭证

```powershell
python "$env:USERPROFILE\.dsh\scripts\setup-credentials.py"
```

按提示填入：飞书 App ID / App Secret、腾讯文档 Token（docs.qq.com/open/auth/mcp.html）、GitHub PAT。
GitHub PAT 需要在 github.com/settings/personal-access-tokens 新建（All repositories + 全部仓库权限读写 + Account 读）。

## 第 5 步：飞书用户令牌授权（一次性）

```powershell
python "$env:USERPROFILE\.dsh\scripts\feishu-bootstrap-oauth.py"
```

浏览器会弹出授权页（60 秒内点击授权）。完成后 user_access_token + refresh_token 自动写入凭证库。

## 第 6 步：GitHub MCP 服务器二进制

1. 打开 github.com/github/github-mcp-server/releases
2. 下载 `github-mcp-server_Windows_x86_64.zip`（走代理）
3. 解压 `github-mcp-server.exe` 到 `%USERPROFILE%\.dsh\bin\`
4. 确认第 3 步配置里 `command` 指向该 exe 的完整路径

## 第 7 步：注册每小时令牌刷新计划任务

```powershell
powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.dsh\scripts\setup-windows-task.ps1"
```

## 第 8 步：安装 MCP 管理面板插件

1. 重启 DeepSeek Harness（或等 HMR 重载）
2. 侧边栏 **插件** → **Add plugin**：
   - 本地目录 `dsh-assistant-kit\plugin-mcp-hub`（MCP 管理面板）
   - npm 包名逐个安装：`dsh-notify-me`、`dsh-memory-evolve`、`dshmarket`
3. Windows 桌面端通知由宿主发原生 Toast（审批带「同意/拒绝」按钮），无需额外助手
4. 设置 → 通知提醒 里打开「启用提醒」；设置 → 内置插件 里可看到 MCP 管理 插件运行中

## 第 9 步：验证

新开会话，说：「看下我的飞书」「列出我的 GitHub 仓库」——全部正常即部署完成。

## 常见问题

| 现象 | 处置 |
|---|---|
| MCP 工具调用 401/Token 过期 | `python %USERPROFILE%\.dsh\scripts\feishu-refresh-token.py`；refresh 失效则重跑第 5 步 |
| GitHub 调用 TLS 超时 | 网络间歇问题，切代理节点后重试 |
| 管理面板标签不出现 | 确认第 3 步配置已保存且 DSH 已重启/重载 |
