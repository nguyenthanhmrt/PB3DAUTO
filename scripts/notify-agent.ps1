param(
  [string]$AgentId = "coder",
  [ValidateSet("idle", "thinking", "working", "error", "done", "handoff")]
  [string]$Status = "working",
  [string]$Task = "Đang xử lý tác vụ từ Local CLI...",
  [string]$Url = "http://127.0.0.1:5050/hook/agent-event"
)

$ErrorActionPreference = "Stop"

$payloadObj = @{
  agentId = $AgentId
  status = $Status
  task = $Task
}
$jsonBody = $payloadObj | ConvertTo-Json -Compress
$utf8Bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonBody)

try {
  $res = Invoke-RestMethod -Uri $Url -Method Post -ContentType "application/json; charset=utf-8" -Body $utf8Bytes
  if ($res.ok) {
    Write-Host "[PB3D LIVE HOOK] OK -> $($res.agent.name) ($($res.agent.alias)) [$($res.agent.status)]: $($res.agent.task)" -ForegroundColor Green
  } else {
    Write-Host "[PB3D LIVE HOOK] FAIL: $($res.error)" -ForegroundColor Red
    exit 1
  }
} catch {
  Write-Host "[PB3D LIVE HOOK] Khong ket noi duoc Local Bridge tai $Url. Hay chay 'npm run bridge' hoac 'npm run dev:live'. Chi tiet: $($_.Exception.Message)" -ForegroundColor Yellow
  exit 1
}
