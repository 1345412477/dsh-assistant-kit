#!/bin/bash
# DeepSeek 助手套件 macOS 安装脚本（2026-12-21 版 · DSH 0.3.0-rc.4）
# 用法: 在仓库目录里执行 bash setup-mac.sh
# 前置: DeepSeek Harness 桌面版已装并登录; Node.js/Python3/Git 已装
set -e
KIT_DIR="$(cd "$(dirname "$0")" && pwd)"
DSH_HOME="$HOME/.dsh"

case "$KIT_DIR" in
  "$HOME/Documents"*) echo "⚠️  仓库在 ~/Documents 下：macOS TCC 会挡住 launchd 的 git 自动同步。建议 mv 到 ~/dsh-assistant-kit（并改 dsh-kit-sync.sh 的 KIT_DIR）";;
esac

echo "== 1. 复制手册、技能与脚本 =="
mkdir -p "$DSH_HOME/handbooks" "$DSH_HOME/skills/feishu-docs" "$DSH_HOME/scripts" "$DSH_HOME/bin"
cp "$KIT_DIR/handbooks/feishu-assistant.md" "$DSH_HOME/handbooks/" && chmod 600 "$DSH_HOME/handbooks/feishu-assistant.md"
cp "$KIT_DIR/skills/feishu-docs/SKILL.md" "$DSH_HOME/skills/feishu-docs/"
cp "$KIT_DIR"/scripts/*.py "$KIT_DIR"/scripts/*.sh "$KIT_DIR"/scripts/*.bat "$DSH_HOME/scripts/" 2>/dev/null || true
chmod +x "$DSH_HOME/scripts/"*.py

echo "== 2. 凭证（交互式填 Token，回车可跳过）=="
python3 "$DSH_HOME/scripts/setup-credentials.py"

echo "== 3. 飞书用户令牌授权（浏览器点一次授权）=="
python3 "$DSH_HOME/scripts/feishu-bootstrap-oauth.py"

echo "== 4. 注册 launchd：飞书令牌每小时刷新 + 每 2 小时双向同步 =="
mkdir -p ~/Library/LaunchAgents
sed "s|/Users/terrytang|$HOME|g" "$KIT_DIR/launchd/com.terrytang.feishu-token-refresh.plist" > ~/Library/LaunchAgents/com.terrytang.feishu-token-refresh.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.terrytang.feishu-token-refresh.plist 2>/dev/null || \
  launchctl load ~/Library/LaunchAgents/com.terrytang.feishu-token-refresh.plist

cp "$KIT_DIR/sync/dsh-kit-sync.sh" "$DSH_HOME/scripts/" && chmod +x "$DSH_HOME/scripts/dsh-kit-sync.sh"
# 如果仓库不在 ~/dsh-assistant-kit，把同步脚本里的 KIT_DIR 改成实际路径
if [ "$KIT_DIR" != "$HOME/dsh-assistant-kit" ]; then
  sed -i '' "s|^KIT_DIR=.*|KIT_DIR=\"$KIT_DIR\"|" "$DSH_HOME/scripts/dsh-kit-sync.sh"
fi
sed "s|/Users/terrytang|$HOME|g" "$KIT_DIR/sync/com.terrytang.dsh-kit-sync.plist" > ~/Library/LaunchAgents/com.terrytang.dsh-kit-sync.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.terrytang.dsh-kit-sync.plist 2>/dev/null || \
  launchctl load ~/Library/LaunchAgents/com.terrytang.dsh-kit-sync.plist
echo "launchd 已注册（同步日志: ~/.dsh/scripts/kit-sync.log）"

echo "== 5. MCP 配置（手动合并，详见 MCP.md）=="
echo "把 $KIT_DIR/config/mcp-manager-entry.yml 合进 ~/.dsh/profiles/desktop/cordis.patch.yml 顶层列表。"
echo "  一行命令（路径里的 /Users/terrytang 换成 \$HOME；若文件末尾没换行先 echo >> 补一行）："
echo "    sed \"s|/Users/terrytang|\$HOME|g\" $KIT_DIR/config/mcp-manager-entry.yml >> ~/.dsh/profiles/desktop/cordis.patch.yml"
echo "  ⚠️ 已有 - id: mcp-manager 段就别重复追加，改它的 config.servers。"
echo "  三台 MCP（feishu / tencent-docs / github）都是 toolLoading: on-demand。"
echo "  还需 github-mcp-server 二进制 → ~/.dsh/bin/github-mcp-server。"

echo "== 6. 安装 DSH 插件（手动，清单见 PLUGINS.md）=="
echo "DSH 侧边栏 → 插件："
echo "  npm 包: dshmarket / dsh-memory-evolve / dsh-notify-me / dsh-whale-widget"
echo "  官方连接器: @deepseek-ai/dsh-tencent-meeting / @deepseek-ai/dsh-wecom"
echo "  ❌ 不要装 @deepseek-ai/dsh-feishu / @deepseek-ai/dsh-tencent-docs（与 MCP 重合）"
echo "装完必跑："
echo "  python3 ~/dsh-assistant-kit/scripts/apply-memory-evolve-patch.py"
echo "  bash ~/.dsh/profiles/desktop/node_modules/dsh-notify-me/macos/build.sh"
echo ""
echo "✅ 完成。完全退出 DSH 再打开，新会话说「看下我的飞书」验证。"
