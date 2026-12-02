# DeepSeek 助手套件 macOS 安装脚本
# 用法: 在仓库目录里执行  bash setup-mac.sh
# 前置: DeepSeek Harness 已安装; Node.js/Python3/Git 已装; 代理工具(可选, GitHub 通道)
set -e
KIT_DIR="$(cd "$(dirname "$0")" && pwd)"
DSH_HOME="$HOME/.dsh"

echo "== 1. 复制手册与技能 =="
mkdir -p "$DSH_HOME/handbooks" "$DSH_HOME/skills/feishu-docs" "$DSH_HOME/scripts" "$DSH_HOME/bin"
cp "$KIT_DIR/handbooks/feishu-assistant.md" "$DSH_HOME/handbooks/" && chmod 600 "$DSH_HOME/handbooks/feishu-assistant.md"
mkdir -p "$DSH_HOME/skills/feishu-docs"
cp "$KIT_DIR/skills/feishu-docs/SKILL.md" "$DSH_HOME/skills/feishu-docs/"
cp "$KIT_DIR/scripts/feishu-refresh-token.py" "$KIT_DIR/scripts/feishu-bootstrap-oauth.py" "$KIT_DIR/scripts/setup-credentials.py" "$DSH_HOME/scripts/"
chmod +x "$DSH_HOME/scripts/"*.py

echo "== 2. 凭证（交互式填 Token，回车可跳过）=="
python3 "$DSH_HOME/scripts/setup-credentials.py"

echo "== 3. 飞书用户令牌授权（浏览器点一次授权）=="
python3 "$DSH_HOME/scripts/feishu-bootstrap-oauth.py"

echo "== 4. 注册 launchd 每小时令牌刷新 =="
cp "$KIT_DIR/launchd/com.terrytang.feishu-token-refresh.plist" ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.terrytang.feishu-token-refresh.plist 2>/dev/null || \
  launchctl load ~/Library/LaunchAgents/com.terrytang.feishu-token-refresh.plist
echo "launchd 已注册"

echo "== 6. 注册双向自动同步（每 2 小时拉取+推送）=="
cp "$KIT_DIR/sync/dsh-kit-sync.sh" "$DSH_HOME/scripts/" && chmod +x "$DSH_HOME/scripts/dsh-kit-sync.sh"
sed "s|/Users/terrytang|$HOME|g" "$KIT_DIR/sync/com.terrytang.dsh-kit-sync.plist" > ~/Library/LaunchAgents/com.terrytang.dsh-kit-sync.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.terrytang.dsh-kit-sync.plist 2>/dev/null || \
  launchctl load ~/Library/LaunchAgents/com.terrytang.dsh-kit-sync.plist
echo "同步任务已注册（日志: ~/.dsh/scripts/kit-sync.log）"

echo "== 7. MCP 接入配置（手动合并）=="
echo "请把 $KIT_DIR/config/mcp-manager-entry.yml 的内容追加到:"
echo "  $DSH_HOME/profiles/desktop/cordis.patch.yml"
echo "（github.command 路径按需调整；服务器配置保存后 DSH 自动重载）"

echo "== 8. 安装 DSH 插件（手动一次，清单见 PLUGINS.md）=="
echo "DSH 侧边栏 → 插件 → Add plugin："
echo "  - 本地目录: $KIT_DIR/plugin-mcp-hub（MCP 管理面板）"
echo "  - npm 包名逐个安装: dsh-notify-me / dsh-memory-evolve / dshmarket"
echo "装完重启 DSH；macOS 通知插件需再编译助手（几秒）:"
echo "  bash ~/.dsh/profiles/desktop/node_modules/dsh-notify-me/macos/build.sh"
echo "  （首次弹通知选允许；验证见 PLUGINS.md）"

echo ""
echo "✅ 完成。重启 DSH 后新会话验证：说「看下我的飞书」"
