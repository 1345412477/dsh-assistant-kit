# dsh-kit-sync.ps1 — DSH 助手套件双向自动同步（Windows 版，计划任务每 2 小时调用）
# 护栏同 mac 版：凭证值不进仓库；cordis.patch.yml 仅按主机名快照；冲突记日志下轮重试
$ErrorActionPreference = "Continue"
$KIT_DIR = "$env:USERPROFILE\Documents\deepseek-harness\default-workspace\dsh-assistant-kit"
$LOG = "$env:USERPROFILE\.dsh\scripts\kit-sync.log"
$CRED = "$env:USERPROFILE\.dsh\.credentials.yaml"
$GIT_NAME = "<用户>"; $GIT_EMAIL = "<git-email>"
$HOST = $env:COMPUTERNAME.ToLower()
$PROXY = "http://127.0.0.1:7897"

function Log($m) { Add-Content $LOG "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $m" }

if (-not (Test-Path "$KIT_DIR\.git")) { Log "ERR: 仓库不存在 $KIT_DIR"; exit 1 }
Set-Location $KIT_DIR

# --- 第 1 步：本机活跃配置 -> 仓库 ---
function SyncFile($src, $dstRel) {
  if (-not (Test-Path $src)) { return }
  $dst = Join-Path $KIT_DIR $dstRel
  New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
  $need = -not (Test-Path $dst) -or (Compare-Object (Get-Content $src) (Get-Content $dst))
  if ($need) { Copy-Item $src $dst -Force }
}
Get-ChildItem "$env:USERPROFILE\.dsh\handbooks\*.md" -ErrorAction SilentlyContinue | ForEach-Object {
  SyncFile $_.FullName ("handbooks/" + $_.Name)
}
Get-ChildItem "$env:USERPROFILE\.dsh\skills" -Recurse -Filter *.md -ErrorAction SilentlyContinue | ForEach-Object {
  $rel = $_.FullName.Substring("$env:USERPROFILE\.dsh\".Length) -replace '\\','/'
  SyncFile $_.FullName $rel
}
Get-ChildItem "$env:USERPROFILE\.dsh\scripts\*.py","$env:USERPROFILE\.dsh\scripts\*.ps1" -ErrorAction SilentlyContinue | Where-Object { $_.Name -notlike "*kit-sync*" } | ForEach-Object {
  SyncFile $_.FullName ("scripts/" + $_.Name)
}
SyncFile "$env:USERPROFILE\.dsh\profiles\desktop\cordis.patch.yml" "config/snapshots/$HOST.cordis.patch.yml"
# 插件清单快照（精确版本钉子，换机恢复以此为准）
SyncFile "$env:USERPROFILE\.dsh\profiles\desktop\package.json" "config/snapshots/$HOST.profile-package.json"
# 凭证 ref 名清单（仅键名）
if (Test-Path $CRED) {
  $refs = Select-String -Path $CRED -Pattern '^\s+([A-Z_]+):' | ForEach-Object { $_.Matches[0].Groups[1].Value } | Sort-Object -Unique
  Set-Content -Path (Join-Path $KIT_DIR "config/snapshots/$HOST.credential-refs.txt") -Value $refs
}

git add -A 2>$null
$staged = git diff --cached --quiet; $ok = $LASTEXITCODE
if ($ok -ne 0) {
  git -c user.name=$GIT_NAME -c user.email=$GIT_EMAIL commit -m "auto-sync($HOST): $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -q
  Log "COMMIT: 本机变更已提交"
} else { Log "NOCHANGE" }

# --- 第 2 步：推送（失败走代理重试，被拒先 rebase） ---
$token = (Select-String -Path $CRED -Pattern 'GITHUB_TOKEN:\s*(\S+)' | Select-Object -First 1).Matches[0].Groups[1].Value
if (-not $token) { Log "ERR: 无 GITHUB_TOKEN"; exit 1 }
$url = "https://1345412477:${token}@github.com/1345412477/dsh-assistant-kit.git"
git remote remove kit-sync-tmp 2>$null
git remote add kit-sync-tmp $url
$env:HTTPS_PROXY = $PROXY; $env:HTTP_PROXY = $PROXY
git push kit-sync-tmp main 2>>$LOG
if ($LASTEXITCODE -ne 0) {
  Log "PUSH-FAIL: 尝试 rebase 后重推"
  git pull --rebase --autostash kit-sync-tmp main >>$LOG 2>&1
  if ($LASTEXITCODE -eq 0) {
    git push kit-sync-tmp main 2>>$LOG
    if ($LASTEXITCODE -ne 0) { Log "PUSH-FAIL: 网络（下轮重试）" }
  } else {
    git rebase --abort 2>$null
    Log "PULL-CONFLICT: 需人工合并"
  }
}
git remote remove kit-sync-tmp 2>$null

# --- 第 3 步：拉取 -> 应用 ---
git remote add kit-sync-tmp $url 2>$null
git fetch kit-sync-tmp main >>$LOG 2>&1
if ($LASTEXITCODE -ne 0) { git remote remove kit-sync-tmp 2>$null; Log "FETCH-FAIL（下轮重试）"; exit 0 }
git remote remove kit-sync-tmp 2>$null
git merge --ff-only FETCH_HEAD -q >>$LOG 2>&1
if ($LASTEXITCODE -eq 0) {
  Get-ChildItem "$KIT_DIR\handbooks\*.md" | ForEach-Object {
    Copy-Item $_.FullName "$env:USERPROFILE\.dsh\handbooks\" -Force
  }
  Get-ChildItem "$KIT_DIR\skills" -Recurse -Filter *.md -ErrorAction SilentlyContinue | ForEach-Object {
    $rel = $_.FullName.Substring("$KIT_DIR\".Length)
    $dst = Join-Path "$env:USERPROFILE\.dsh" $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
    Copy-Item $_.FullName $dst -Force
  }
  Get-ChildItem "$KIT_DIR\scripts\*.py","$KIT_DIR\scripts\*.ps1" -ErrorAction SilentlyContinue | Where-Object { $_.Name -notlike "*kit-sync*" } | ForEach-Object {
    Copy-Item $_.FullName "$env:USERPROFILE\.dsh\scripts\" -Force
  }
  Log "APPLY: 远端更新已应用"
} else { Log "FF-FAIL: 分叉需人工处理" }
Log "---- 本轮结束 ----"
