# DeepSeek Harness 助手套件（dsh-assistant-kit）

换机迁移用的 **DSH 个人配置包**：经验手册、技能、令牌脚本、MCP 配置模板、插件清单、配置快照。

> **当前基线：DSH 0.3.0-rc.4（desktop profile）· 2026-12-21 更新**
> 现在本机仓库位于 `~/dsh-assistant-kit`（**别放 `~/Documents`**：macOS TCC 会挡 launchd 的 git，自动同步会静默失败）。

## 目录结构

| 目录/文件 | 用途 | 新机器位置 |
|---|---|---|
| `handbooks/feishu-assistant.md` | 飞书/腾讯文档/GitHub 经验手册（0–17 节） | `~/.dsh/handbooks/` |
| `skills/feishu-docs/SKILL.md` | 助手技能（新会话自动加载） | `~/.dsh/skills/feishu-docs/` |
| `scripts/feishu-refresh-token.py` | 飞书令牌每小时刷新 | `~/.dsh/scripts/` |
| `scripts/feishu-bootstrap-oauth.py` | 新机器一次性飞书 OAuth 授权 | 同上 |
| `scripts/setup-credentials.py` | 交互式写入凭证 refs | 同上 |
| `scripts/apply-memory-evolve-patch.py` | DSH 0.3.x 装完 `dsh-memory-evolve` 后必跑的兼容补丁 | 同上 |
| `launchd/*.plist` | macOS 令牌刷新 / 双向同步 | `~/Library/LaunchAgents/` |
| `config/mcp-manager-entry.yml` | 可直接追加的 mcp-manager 整段配置 | 合并进 `~/.dsh/profiles/desktop/cordis.patch.yml` |
| `config/mcp-manager-servers.template.yml` | 只含 `servers` 的 map，方便手抄 | 同上 |
| `config/snapshots/` | 各主机快照：cordis 补丁 / 凭证键名 / 插件版本 | 仅参考与比对，不自动应用 |
| `PLUGINS.md` | 当前插件基线与恢复步骤 | 按清单在插件页安装 |
| **`MCP.md`** | **MCP 去重结论 + 按需加载用法（2026-12-21）** | 先看这篇 |
| `sync/` | 双向同步脚本（每 2 小时） | `~/.dsh/scripts/` |
| `setup-mac.sh` / `setup-windows.ps1` | 新机一键脚本 | 在仓库目录跑 |

## 快速开始（新机器）

> DSH 账号登录只同步模型调用身份，**不**同步 MCP / 插件 / 经验——本仓库就是配置同步层。

```bash
git clone https://github.com/1345412477/dsh-assistant-kit.git ~/dsh-assistant-kit
cd ~/dsh-assistant-kit
bash setup-mac.sh        # Windows: powershell -ExecutionPolicy Bypass -File setup-windows.ps1
```

脚本会复制手册/技能/脚本、交互式写凭证、跑飞书 OAuth、注册 launchd（令牌刷新 + 同步）。跑完后按提示做剩下的手动项：**装插件（PLUGINS.md）→ 合并 MCP 配置（MCP.md）→ 跑 memory-evolve 补丁 → 编译通知助手**。详细步骤见 `INSTALL-MAC.md` / `INSTALL-WINDOWS.md`。

## 2026-12-21 这次更新

- **MCP 去重**：飞书/腾讯文档各有两套接入（旧 MCP + 新装的官方连接器插件）。保留已经在用的 3 台 MCP（`feishu` / `tencent-docs` / `github`），把重合的官方 `dsh-feishu` / `dsh-tencent-docs` 连接器停用；`dsh-tencent-meeting`、`dsh-wecom` 保留。详见 `MCP.md`。
- **MCP 按需加载**：3 台 MCP 全部 `toolLoading: on-demand`。工具表 429 → 45，工具 schema 612,916 → 51,259 bytes（−92%）。用法：先 `mcp__<server>__load_tools`，再调工具。
- **补回两个飞书写入工具**：`docx.v1.documentBlockChildren.create`、`docx.v1.documentBlockDescendant.create`（日报配图链路依赖）。
- **日报/周报加周几**：标题与 `📅` 日期行都带 `（周一…周日）`；周报标题带日期区间，如 `12月4周（12月15日–12月21日）｜<用户>`。
- **插件基线更新**：DSH 0.3.0-rc.4；新增官方连接器、dsh-whale-widget；通知插件 1.28.15；dshmarket 1.88.7；`@local/mcp-hub` 已退役。
- **修好自动同步**：仓库从 `~/Documents/...` 搬到 `~/dsh-assistant-kit`，`dsh-kit-sync.sh` 的 `KIT_DIR` 已改。之前 launchd 因 TCC 读不了 Documents，从 12-02 起一直 `Operation not permitted`。

## 凭证安全

- **仓库里没有任何 Token**。密钥都在本机 `~/.dsh/.credentials.yaml`（600 权限）；快照里只存 ref 名。
- 凭证均为账号绑定：飞书 OAuth（refresh token 约 30 天需一次授权）、腾讯文档个人 Token、GitHub PAT。
- 换机推荐在新机器**重新授权**一次（`feishu-bootstrap-oauth.py` 引导完成），不要复制旧凭证。

## 公开版脱敏说明（2026-12-21）

公开仓库里的手册已脱敏：公司名/租户域名、同事姓名与 open_id、群 chat_id、日历 ID、wiki 空间/node、文档 token、考勤组 ID、腾讯文档 user_id、腾讯会议 openId 等，统一用 `<公司名>`、`<同事A>`、`<OWNER_OPEN_ID>`、`<CHAT_ID_全员群>` 这类**占位符**代替；真实值只留在本机私密副本（`~/.dsh/private/feishu-assistant.full.md`，600 权限，不在仓库、不在同步范围）。看手册时遇到占位符，需要真实值就去查本地私密副本。

> 本仓库的提交历史也已重写/脱敏；未脱敏的旧历史另存在私有仓库 `dsh-assistant-kit-unsanitized`（仅本机所有者可见，可手动删除）。
