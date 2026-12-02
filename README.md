# DeepSeek Harness 助手套件（dsh-assistant-kit）

跨机器同步的**飞书 / 腾讯文档 / GitHub 助手**全套资产：经验手册、客户端技能、令牌脚本、MCP 管理面板插件、接入配置模板。

> 经验手册（handbooks/feishu-assistant.md）是所有知识的唯一权威来源，共 11 章：令牌管线、工具清单、多维表格格式、云文档块模型、权限现状、模板设计语言、腾讯文档 227 工具、GitHub 接入、插件开发教训、换机迁移。

## 目录结构

| 目录/文件 | 用途 | 安装位置（新机器） |
|---|---|---|
| `handbooks/feishu-assistant.md` | 11 章经验手册 | `~/.dsh/handbooks/`（Windows: `%USERPROFILE%\.dsh\handbooks\`）|
| `skills/feishu-docs/SKILL.md` | 助手技能（新会话自动加载）| `~/.dsh/skills/feishu-docs/` |
| `scripts/feishu-refresh-token.py` | 令牌每小时刷新 | `~/.dsh/scripts/` |
| `scripts/feishu-bootstrap-oauth.py` | 新机器一次性飞书授权 | 同上（运行即可，不常驻）|
| `scripts/setup-credentials.py` | 交互式写入凭证 refs | 同上（运行即可）|
| `scripts/feishu-refresh.bat` + `setup-windows-task.ps1` | Windows 定时刷新 | `%USERPROFILE%\.dsh\scripts\` |
| `launchd/*.plist` | macOS 定时刷新 | `~/Library/LaunchAgents/` |
| `plugin-mcp-hub/` | MCP 管理面板插件（设置开关 UI）| 通过 DSH 插件页 Add plugin 安装 |
| `config/mcp-manager-servers.template.yml` | MCP 服务器接入配置模板 | 合并进 `~/.dsh/profiles/desktop/cordis.patch.yml` |
| `PLUGINS.md` | DSH 插件清单基线与恢复步骤（npm 包名 + 版本）| 按清单在插件页安装 |
| `config/snapshots/` | 各主机快照：cordis.patch.yml / 凭证键名 / 插件版本清单 | 仅作参考与比对，不自动应用 |

## 快速开始（新机器）

> ⚠️ DSH 账号登录只同步模型调用身份，**不**同步 MCP/插件/经验——本仓库就是配置同步层。
> 新机完整流程 = DSH 里登录账号 + 下面三条命令（约 5 分钟）：

```bash
git clone https://github.com/1345412477/dsh-assistant-kit.git
cd dsh-assistant-kit
bash setup-mac.sh        # Windows: powershell -ExecutionPolicy Bypass -File setup-windows.ps1
```

脚本跑完后按提示完成两步手动项（MCP 配置合并、插件安装），详见 `INSTALL-WINDOWS.md` 或 `INSTALL-MAC.md`；插件装哪些、装完还要做什么，看 `PLUGINS.md`。

## 凭证安全

- **仓库里没有任何 Token**。所有密钥存放在各机器本地的 `~/.dsh/.credentials.yaml`（600 权限）
- 凭证均为账号绑定：飞书刷新令牌（约 30 天需一次授权）、腾讯文档个人 Token、GitHub PAT
- 换机时推荐在**新机器重新授权**一次，而不是复制旧凭证（feishu-bootstrap-oauth.py 引导完成）
