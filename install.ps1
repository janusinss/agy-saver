<#
.SYNOPSIS
  Zero-fork Antigravity speed & token-saving bootstrap for Windows PowerShell 5.1+.
  Installs tuned stock agy-dart + Gemini Helium cache profiles + standalone agy-fast CLI shims.
.EXAMPLE
  irm https://raw.githubusercontent.com/janusinss/agy-saver/main/install.ps1 | iex
  .\install.ps1
  .\install.ps1 -Repatch
  .\install.ps1 -RevertUi
  .\install.ps1 -Verify
  .\install.ps1 -Report
  .\install.ps1 -Uninstall
#>
param(
  [string]$AgyDartTag = "v1.22.8",
  [string]$AgyFastTag = "v0.4.0",
  [switch]$LatestDart,
  [switch]$SkipRg,
  [switch]$SkipCli,
  [Alias("SkipHelium")]
  [switch]$SkipHeliumPatch,
  [switch]$SkipDiagnostics,
  [switch]$SkipCalmUi,
  [switch]$AutoWarm,
  [switch]$Repatch,
  [switch]$RevertDiagnostics,
  [switch]$RevertUi,
  [switch]$Verify,
  [switch]$Report,
  [switch]$Uninstall
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ScriptPath = $MyInvocation.MyCommand.Path
$ScriptDir = if ($ScriptPath) { Split-Path -Parent $ScriptPath } else { "" }
$SaverRawBase = "https://raw.githubusercontent.com/janusinss/agy-saver/main"
$HomeDir = $env:USERPROFILE
$SaverDir = Join-Path $HomeDir ".agy-saver"
$DartDataDir = Join-Path $HomeDir ".agy-dart"
$DartPluginDir = Join-Path $HomeDir ".gemini\config\plugins\agy-dart"
$FastCliDir = Join-Path $HomeDir ".agy-fast-cli"
$LocalBinDir = Join-Path $HomeDir ".local\bin"

function Sync-SaverScripts {
  New-Item -ItemType Directory -Force -Path $SaverDir | Out-Null
  foreach ($name in @("patch-helium.mjs", "patch-diagnostics.mjs", "patch-dashboard-ui.mjs", "verify.mjs", "savings-report.mjs")) {
    $localPath = if ($ScriptDir) { Join-Path $ScriptDir "scripts\$name" } else { "" }
    $dst = Join-Path $SaverDir $name
    if ($localPath -and (Test-Path -LiteralPath $localPath)) {
      Copy-Item -LiteralPath $localPath -Destination $dst -Force
    } else {
      Invoke-WebRequest -Uri "$SaverRawBase/scripts/$name" -OutFile $dst -UseBasicParsing
    }
  }
  New-Item -ItemType Directory -Force -Path $DartDataDir | Out-Null
  Copy-Item -LiteralPath (Join-Path $SaverDir "patch-helium.mjs") -Destination (Join-Path $DartDataDir "patch-helium.mjs") -Force
}

function Assert-NodeReady {
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCmd) {
    throw "Node.js 22.16+ (or 24+) is required: https://nodejs.org/"
  }
  $check = & $nodeCmd.Source --no-warnings=ExperimentalWarning -e "const [a,b]=process.versions.node.split('.').map(Number); if(!((a===22&&b>=16)||a>=24)) process.exit(2); import('node:sqlite').then(({DatabaseSync})=>{const d=new DatabaseSync(':memory:');d.exec('CREATE VIRTUAL TABLE t USING fts5(b,tokenize=trigram)');d.close();}).catch(()=>process.exit(3));"
  if ($LASTEXITCODE -ne 0) {
    throw "Node.js 22.16+ (or 24+) with built-in SQLite FTS5 is required (found: $(& $nodeCmd.Source -v))."
  }
  return $nodeCmd.Source
}

function Ensure-UserPath([string]$Dir) {
  $current = [Environment]::GetEnvironmentVariable("Path", "User")
  $parts = if ($current) { $current -split ";" | Where-Object { $_ } } else { @() }
  $exists = $false
  foreach ($p in $parts) {
    if ($p.TrimEnd("\").ToLowerInvariant() -eq $Dir.TrimEnd("\").ToLowerInvariant()) {
      $exists = $true
      break
    }
  }
  if (-not $exists) {
    $next = if ($current) { "$current;$Dir" } else { $Dir }
    [Environment]::SetEnvironmentVariable("Path", $next, "User")
    $env:Path = "$env:Path;$Dir"
    Write-Host "[agy-saver] Added $Dir to User PATH"
  }
}

function Fetch-GitHubTag([string]$Repo, [string]$Tag, [string]$DestDir) {
  if (Get-Command git -ErrorAction SilentlyContinue) {
    & git clone --depth 1 --branch $Tag --quiet "https://github.com/$Repo.git" $DestDir
    if ($LASTEXITCODE -ne 0) { throw "git clone failed for $Repo@$Tag (exit $LASTEXITCODE)" }
    return $DestDir
  }
  $zipPath = "$DestDir.zip"
  Invoke-WebRequest -Uri "https://github.com/$Repo/archive/refs/tags/$Tag.zip" -OutFile $zipPath -UseBasicParsing
  Expand-Archive -Path $zipPath -DestinationPath $DestDir -Force
  $inner = Get-ChildItem -Path $DestDir -Directory | Select-Object -First 1
  if (-not $inner) { throw "Failed to unpack archive for $Repo@$Tag" }
  return $inner.FullName
}

$NodeExe = Assert-NodeReady

if ($RevertDiagnostics) {
  Sync-SaverScripts
  & $NodeExe (Join-Path $SaverDir "patch-diagnostics.mjs") --revert
  exit $LASTEXITCODE
}

if ($RevertUi) {
  Sync-SaverScripts
  & $NodeExe (Join-Path $SaverDir "patch-dashboard-ui.mjs") --revert
  exit $LASTEXITCODE
}

if ($Repatch) {
  Sync-SaverScripts
  if (-not $SkipHeliumPatch) {
    & $NodeExe (Join-Path $SaverDir "patch-helium.mjs")
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
  if (-not $SkipDiagnostics) {
    & $NodeExe (Join-Path $SaverDir "patch-diagnostics.mjs")
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
  if (-not $SkipCalmUi) {
    & $NodeExe (Join-Path $SaverDir "patch-dashboard-ui.mjs")
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
  exit 0
}

if ($Verify) {
  Sync-SaverScripts
  $vArgs = @("--no-warnings=ExperimentalWarning", (Join-Path $SaverDir "verify.mjs"))
  if ($SkipCli) { $vArgs += "--skip-cli" }
  if ($SkipCalmUi) { $vArgs += "--skip-calm-ui" }
  if ($SkipDiagnostics) { $vArgs += "--skip-diagnostics" }
  & $NodeExe @vArgs
  exit $LASTEXITCODE
}

if ($Report) {
  Sync-SaverScripts
  $rScript = Join-Path $SaverDir "savings-report.mjs"
  & $NodeExe $rScript
  exit $LASTEXITCODE
}

if ($Uninstall) {
  Write-Host "[agy-saver] Uninstalling agy-saver stack..."
  $diagPatcher = Join-Path $SaverDir "patch-diagnostics.mjs"
  if ((Test-Path -LiteralPath $diagPatcher) -and (Test-Path -LiteralPath $DartPluginDir)) {
    try {
      & $NodeExe $diagPatcher --revert
      if ($LASTEXITCODE -ne 0) {
        Write-Host "[agy-saver] Diagnostics revert exited with code $LASTEXITCODE; continuing uninstall."
      }
    } catch {
      Write-Host "[agy-saver] Diagnostics revert skipped: $($_.Exception.Message)"
    }
  }
  $uiPatcher = Join-Path $SaverDir "patch-dashboard-ui.mjs"
  $dashboardDir = Join-Path $DartPluginDir "sidecars\dashboard"
  if ((Test-Path -LiteralPath $uiPatcher) -and (Test-Path -LiteralPath $dashboardDir)) {
    try {
      & $NodeExe $uiPatcher --revert
      if ($LASTEXITCODE -ne 0) {
        Write-Host "[agy-saver] Calm UI revert exited with code $LASTEXITCODE; continuing uninstall."
      }
    } catch {
      Write-Host "[agy-saver] Calm UI revert skipped: $($_.Exception.Message)"
    }
  }
  $dartInstaller = Join-Path $DartPluginDir "scripts\install.mjs"
  if (Test-Path -LiteralPath $dartInstaller) {
    & $NodeExe $dartInstaller uninstall
  }
  if (Test-Path -LiteralPath $FastCliDir) {
    Remove-Item -LiteralPath $FastCliDir -Recurse -Force
    Write-Host "[agy-saver] Removed $FastCliDir"
  }
  foreach ($shim in @("agy-fast-mcp.ps1", "agy-fast-mcp.cmd")) {
    $shimPath = Join-Path $LocalBinDir $shim
    if (Test-Path -LiteralPath $shimPath) {
      $content = Get-Content -LiteralPath $shimPath -Raw -ErrorAction SilentlyContinue
      if ($content -and $content.Contains(".agy-fast-cli")) {
        Remove-Item -LiteralPath $shimPath -Force
        Write-Host "[agy-saver] Removed $shimPath"
      }
    }
  }
  $heliumCopy = Join-Path $DartDataDir "patch-helium.mjs"
  if (Test-Path -LiteralPath $heliumCopy) { Remove-Item -LiteralPath $heliumCopy -Force }
  if (Test-Path -LiteralPath $SaverDir) { Remove-Item -LiteralPath $SaverDir -Recurse -Force }
  Write-Host "[agy-saver] Uninstall complete. Reload Antigravity."
  exit 0
}

$TempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("agy-saver-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $TempRoot | Out-Null

try {
  Sync-SaverScripts

  if ($LatestDart) {
    try {
      $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/zou172866/Antigravity-agy-dart/releases/latest" -Headers @{ "User-Agent" = "agy-saver" }
      if ($rel.tag_name) { $AgyDartTag = [string]$rel.tag_name }
    } catch {
      Write-Host "[agy-saver] Could not resolve latest agy-dart tag; using $AgyDartTag"
    }
  }

  Write-Host "[agy-saver] 1/6 Installing stock agy-dart ($AgyDartTag) in no-read-hook + fast-eager mode..."
  $dartSrc = Fetch-GitHubTag "zou172866/Antigravity-agy-dart" $AgyDartTag (Join-Path $TempRoot "agy-dart")
  $dartInstallScript = Join-Path $dartSrc "scripts\install.mjs"
  $dartArgs = @($dartInstallScript, "install", "--mode", "no-read-hook", "--tool-loading", "fast-eager")
  if (-not $SkipRg) { $dartArgs += "--install-rg" }
  & $NodeExe @dartArgs
  if ($LASTEXITCODE -ne 0) { throw "agy-dart installer failed (exit $LASTEXITCODE)" }

  Write-Host "[agy-saver] 2/6 Tuning ~/.agy-dart/config.json..."
  New-Item -ItemType Directory -Force -Path $DartDataDir | Out-Null
  $cfgPath = Join-Path $DartDataDir "config.json"
  $warmVal = if ($AutoWarm) { "true" } else { "false" }
  & $NodeExe -e "
    const fs = require('node:fs');
    const p = process.argv[1];
    const warm = process.argv[2] === 'true';
    let cur = {};
    if (fs.existsSync(p)) {
      if (fs.lstatSync(p).isSymbolicLink()) throw new Error('Refusing symlink config: ' + p);
      try { cur = JSON.parse(fs.readFileSync(p, 'utf8')); } catch {}
    }
    const next = { ...cur, toolLoading: 'fast-eager', cliFilter: false, ttlKeepalive: warm, cacheWatchInlineAlerts: false };
    fs.writeFileSync(p, JSON.stringify(next, null, 2) + '\n', 'utf8');
  " $cfgPath $warmVal
  if ($LASTEXITCODE -ne 0) { throw "Failed to write $cfgPath" }

  if (-not $SkipHeliumPatch) {
    Write-Host "[agy-saver] 3/6 Applying idempotent Gemini Helium profile overlay..."
    & $NodeExe (Join-Path $SaverDir "patch-helium.mjs")
    if ($LASTEXITCODE -ne 0) { throw "patch-helium.mjs failed (exit $LASTEXITCODE)" }
  }

  if (-not $SkipDiagnostics) {
    Write-Host "[agy-saver] 4/6 Applying idempotent agy-dart diagnostics & TTL reset overlay..."
    & $NodeExe (Join-Path $SaverDir "patch-diagnostics.mjs")
    if ($LASTEXITCODE -ne 0) { throw "patch-diagnostics.mjs failed (exit $LASTEXITCODE)" }
  }

  if (-not $SkipCalmUi) {
    Write-Host "[agy-saver] 5/6 Applying idempotent Calm UI dashboard overlay..."
    & $NodeExe (Join-Path $SaverDir "patch-dashboard-ui.mjs")
    if ($LASTEXITCODE -ne 0) { throw "patch-dashboard-ui.mjs failed (exit $LASTEXITCODE)" }
  }

  if (-not $SkipCli) {
    Write-Host "[agy-saver] 6/6 Installing standalone agy-fast ($AgyFastTag) CLI-only shims for /swarm workers..."
    $fastSrc = Fetch-GitHubTag "INK-Q/agy-fast" $AgyFastTag (Join-Path $TempRoot "agy-fast")
    New-Item -ItemType Directory -Force -Path $FastCliDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $fastSrc "dist\mcp-server.mjs") -Destination (Join-Path $FastCliDir "mcp-server.mjs") -Force
    Copy-Item -LiteralPath (Join-Path $fastSrc "package.json") -Destination (Join-Path $FastCliDir "package.json") -Force
    Copy-Item -LiteralPath (Join-Path $fastSrc "LICENSE") -Destination (Join-Path $FastCliDir "LICENSE") -Force

    New-Item -ItemType Directory -Force -Path $LocalBinDir | Out-Null
    $cliMjs = Join-Path $FastCliDir "mcp-server.mjs"

    $ps1Body = @(
      '$ErrorActionPreference = "Continue"',
      '$forwarded = @(foreach ($a in $args) {',
      '  $s = [string]$a',
      '  if ($s.Length -eq 0) { ''""'' } else {',
      '    $s = $s -replace ''(\\*)"'', ''$1$1\"''',
      '    if ($s -match ''\s'') { $s = $s -replace ''(\\+)$'', ''$1$1'' }',
      '    $s',
      '  }',
      '})',
      "& `"$NodeExe`" `"$cliMjs`" @forwarded",
      'exit $LASTEXITCODE'
    ) -join "`r`n"
    Set-Content -LiteralPath (Join-Path $LocalBinDir "agy-fast-mcp.ps1") -Value $ps1Body -Encoding UTF8

    $cmdBody = @(
      '@echo off',
      "`"$NodeExe`" `"$cliMjs`" %*",
      'exit /b %ERRORLEVEL%'
    ) -join "`r`n"
    Set-Content -LiteralPath (Join-Path $LocalBinDir "agy-fast-mcp.cmd") -Value $cmdBody -Encoding ASCII

    Ensure-UserPath $LocalBinDir
  }

  Write-Host ""
  Write-Host "[agy-saver] Running cold verification..."
  $verifyArgs = @("--no-warnings=ExperimentalWarning", (Join-Path $SaverDir "verify.mjs"))
  if ($SkipCli) { $verifyArgs += "--skip-cli" }
  if ($SkipCalmUi) { $verifyArgs += "--skip-calm-ui" }
  if ($SkipDiagnostics) { $verifyArgs += "--skip-diagnostics" }
  & $NodeExe @verifyArgs
  if ($LASTEXITCODE -ne 0) { throw "Verification failed (exit $LASTEXITCODE)" }

  Write-Host ""
  Write-Host "[agy-saver] Done! Reload Antigravity and open a new chat."
  Write-Host "[agy-saver] Tip: Run 'node `"$SaverDir\savings-report.mjs`"' anytime for a local offline savings report."
} finally {
  if (Test-Path -LiteralPath $TempRoot) {
    Remove-Item -LiteralPath $TempRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
