$ErrorActionPreference = 'Stop'
$codexDirectory = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path ([Environment]::GetFolderPath('UserProfile')) '.codex' }
$vault = Join-Path $codexDirectory 'ispring-lms/credentials'
function Read-VaultValue($name) {
    $value = ConvertTo-SecureString (Get-Content -Raw -LiteralPath (Join-Path $vault "$name.dpapi")).Trim()
    try { [Net.NetworkCredential]::new('', $value).Password }
    finally { $value.Dispose() }
}
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
@{ client_id = Read-VaultValue 'client-id'; client_secret = Read-VaultValue 'client-secret' } | ConvertTo-Json -Compress
