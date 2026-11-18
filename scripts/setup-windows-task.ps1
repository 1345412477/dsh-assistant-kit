# 注册每小时刷新飞书令牌的 Windows 计划任务
schtasks /Create /F /TN "FeishuTokenRefresh" /SC HOURLY /TR "python.exe %USERPROFILE%\.dsh\scripts\feishu-refresh-token.py"
Write-Host "已注册每小时计划任务 FeishuTokenRefresh"
