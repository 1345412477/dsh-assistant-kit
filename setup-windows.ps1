# DeepSeek 助手套件 Windows 安装脚本
# 用法: powershell -ExecutionPolicy Bypass -File setup-windows.ps1
# 前置: DeepSeek Harness 已安装; Git/Node.js/Python 已装并加入 PATH
$ErrorActionPreference = "Continue"
$KIT_DIR = $PSScriptRoot
$DSH_HOME = "$env:USERPROFILE\.dsh"

Write-Host "== 1. 复制手册与技能 =="
New-Item -ItemType Directory -Force -Path "$DSH_HOME\handbooks", "$DSH_HOME\skills\feishu-docs", "$DSH_HOME\scripts", "$DSH_HOME\bin" | Out-Null
Copy-Item "$KIT_DIR\handbooks\feishu-assistant.md" "$DSH_HOME\handbooks\" -Force
New-Item -ItemType Directory -Force -Path "$DSH_HOME\skills\feishu-docs" | Out-Null
Copy-Item "$KIT_DIR\skills\feishu-docs\SKILL.md" "$DSH_HOME\skills\feishu-docs\" -Force
Copy-Item "$KIT_DIR\scripts\feishu-refresh-token.py", "$KIT_DIR\scripts\feishu-bootstrap-oauth.py", "$KIT_DIR\scripts\setup-credentials.py", "$KIT_DIR\scripts\feishu-refresh.bat" "$DSH_HOME\scripts\" -Force

Write-Host "== 2. 凭证（交互式填 Token，回车可跳过）=="
python "$DSH_HOME\scripts\setup-credentials.py"

Write-Host "== 3. 飞书用户令牌授权（浏览器点一次授权）=="
python "$DSH_HOME\scripts\feishu-bootstrap-oauth.py"

Write-Host "== 4. 注册每小时令牌刷新计划任务 =="
powershell -ExecutionPolicy Bypass -File "$DSH_HOME\scripts\setup-windows-task.ps1"

Write-Host "== 5. GitHub MCP 服务器二进制 =="
Write-Host "从 https://github.com/github/github-mcp-server/releases 下载 github-mcp-server_Windows_x86_64.zip"
Write-Host "解压 github-mcp-server.exe 到 $DSH_HOME\bin\"
$exe = "$DSH_HOME\bin\github-mcp-server.exe"
if (Test-Path $exe) { Write-Host "✓ 已就位: $exe" } else { Write-Host "⚠ 未找到 $exe —— 请按提示手动下载解压" }

Write-Host "== 6. MCP 接入配置（手动合并）=="
Write-Host "把 $KIT_DIR\config\mcp-manager-entry.yml 的内容追加到:"
Write-Host "  $DSH_HOME\profiles\desktop\cordis.patch.yml"
Write-Host "（github.command 改为 $exe 的完整路径；代理端口按需修改；保存后 DSH 自动重载）"

Write-Host "== 7. 注册双向自动同步（每 2 小时拉取+推送）=="
Copy-Item "$KIT_DIR\sync\dsh-kit-sync.ps1" "$DSH_HOME\scripts\" -Force
schtasks /Create /F /TN "DshKitSync" /SC HOURLY /MO 2 /TR "powershell.exe -ExecutionPolicy Bypass -WindowStyle Hidden -File $DSH_HOME\scripts\dsh-kit-sync.ps1" | Out-Null
Write-Host "同步任务已注册（日志: $DSH_HOME\scripts\kit-sync.log）"

Write-Host "== 8. 安装 DSH 插件（手动一次，清单见 PLUGINS.md）=="
Write-Host "重启 DSH → 侧边栏 插件 → Add plugin："
Write-Host "  - 本地目录: $KIT_DIR\plugin-mcp-hub（MCP 管理面板）"
Write-Host "  - npm 包名逐个安装: dsh-notify-me / dsh-memory-evolve / dshmarket"
Write-Host "Windows 桌面端通知由宿主发原生 Toast（审批带按钮），无需额外助手"

Write-Host ""
Write-Host "✅ 完成。重启 DSH 后新会话验证：说「看下我的飞书」"
