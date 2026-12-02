# macOS 迁移指南（本机 → 另一台 Mac）

把本机的助手体系完整迁移到另一台 Apple Silicon Mac。预计 15 分钟。

## ⚡ 快速安装（推荐：一条命令完成大半）

```bash
bash setup-mac.sh
```

脚本自动完成：复制手册/技能/脚本 → 交互式凭证 → 飞书授权引导 → 注册 launchd 定时刷新。剩余手动步骤（MCP 配置合并、插件安装）脚本结束时列出。
下面是各步骤的手动细节。

## 前置依赖

- DeepSeek Harness（DSH）
- Git、Node.js ≥ 18、Python ≥ 3.9
- 代理工具（GitHub 通道用，默认混合端口 7897）

## 第 1 步：拉取本仓库

```bash
cd ~
git clone https://github.com/1345412477/dsh-assistant-kit.git
```

## 第 2 步：复制资产

```bash
mkdir -p ~/.dsh/handbooks ~/.dsh/skills/feishu-docs ~/.dsh/scripts ~/.dsh/bin
cp dsh-assistant-kit/handbooks/feishu-assistant.md ~/.dsh/handbooks/
cp dsh-assistant-kit/skills/feishu-docs/SKILL.md ~/.dsh/skills/feishu-docs/  # 若目录不存在先 mkdir -p
cp dsh-assistant-kit/scripts/feishu-refresh-token.py ~/.dsh/scripts/
cp dsh-assistant-kit/launchd/com.terrytang.feishu-token-refresh.plist ~/Library/LaunchAgents/
chmod 600 ~/.dsh/handbooks/feishu-assistant.md
```

## 第 3 步：写入凭证

运行交互式工具填入各 Token：

```bash
python3 dsh-assistant-kit/scripts/setup-credentials.py
```

然后跑一次飞书用户令牌授权（浏览器点一下）：

```bash
python3 dsh-assistant-kit/scripts/feishu-bootstrap-oauth.py
```

## 第 4 步：MCP 服务器配置

编辑 `~/.dsh/profiles/desktop/cordis.patch.yml`（没有就新建），按 `config/mcp-manager-servers.template.yml` 加入 mcp-manager 段。macOS 上的差异：

- github-mcp-server 二进制：下载 `github-mcp-server_Darwin_arm64.tar.gz` 解压到 `~/.dsh/bin/`，`command` 填 `~/.dsh/bin/github-mcp-server`
- launchd 定时刷新：plist 已复制，执行
  ```bash
  launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.terrytang.feishu-token-refresh.plist
  ```
- 代理端口按新机器实际修改

## 第 5 步：安装 DSH 插件（清单见 PLUGINS.md）

重启 DSH → 侧边栏 **插件** → **Add plugin**：

1. 本地插件：选择 `dsh-assistant-kit/plugin-mcp-hub` 目录（MCP 管理面板）
2. npm 插件：逐个输入包名安装 `dsh-notify-me`、`dsh-memory-evolve`、`dshmarket`
3. dsh-notify-me 装完编译 macOS 通知助手并授权（必做）：
   ```bash
   bash ~/.dsh/profiles/desktop/node_modules/dsh-notify-me/macos/build.sh
   ```
   首次弹通知选「允许」（点错去 系统设置 → 通知 → DSH Notify 手动开）；验证入口：设置 → 通知提醒 → 高级设置 → 「macOS 通知助手：已就绪」。

## 第 6 步：验证

重启 DSH（或等 HMR），新会话说「看下我的飞书」「列出我的 GitHub 仓库」验证。

## 常见问题

见 `handbooks/feishu-assistant.md` §0（令牌管线）、§6（权限现状）、§10（GitHub）各节。
