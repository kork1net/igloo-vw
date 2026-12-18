$ErrorActionPreference = 'Stop'
$backupProject = Split-Path -Parent $PSScriptRoot
$backupScript = Join-Path $PSScriptRoot 'download-render-backup.cjs'
$backupConfig = Join-Path $backupProject 'backups/render-transfer/backup-config.json'
if (-not (Test-Path -LiteralPath $backupConfig)) { throw 'Prepare the private backup configuration first.' }
$backupNode = (Get-Command node.exe).Source
$backupUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$backupLauncher = Join-Path $PSScriptRoot 'run-backup-hidden.vbs'
$backupArguments = '"' + $backupLauncher + '" "' + $backupNode + '" "' + $backupScript + '" "' + $backupConfig + '"'
$backupAction = New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot 'System32/wscript.exe') -Argument $backupArguments -WorkingDirectory $backupProject
$backupTrigger = New-ScheduledTaskTrigger -Daily -At '04:30'
$backupPrincipal = New-ScheduledTaskPrincipal -UserId $backupUser -LogonType Interactive -RunLevel Limited
$backupSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 15) -ExecutionTimeLimit (New-TimeSpan -Minutes 10) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'Igloo Daily Private Backup' -Action $backupAction -Trigger $backupTrigger -Principal $backupPrincipal -Settings $backupSettings -Description 'Download and verify a private daily backup from the Igloo Render service; retain 14 daily copies.' -Force | Select-Object TaskName, State
