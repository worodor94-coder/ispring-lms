param([Parameter(Mandatory)][uri]$AccountUrl)
$ErrorActionPreference = 'Stop'
if ($AccountUrl.Scheme -ne 'https' -or $AccountUrl.UserInfo -or $AccountUrl.AbsolutePath -ne '/' -or $AccountUrl.Query -or $AccountUrl.Fragment -or !$AccountUrl.IsDefaultPort) {
    throw 'Enter an HTTPS account origin such as https://example.ispring.ru.'
}
$codexDirectory = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path ([Environment]::GetFolderPath('UserProfile')) '.codex' }
$directory = Join-Path $codexDirectory 'ispring-lms'
$vault = Join-Path $directory 'credentials'
$id = Read-Host 'iSpring Client ID' -AsSecureString
$secret = Read-Host 'iSpring Secret Key' -AsSecureString
try {
    if (!$id.Length -or !$secret.Length) { throw 'Both credentials are required.' }
    New-Item -ItemType Directory -Path $vault -Force | Out-Null
    ConvertFrom-SecureString $id | Set-Content -LiteralPath (Join-Path $vault 'client-id.dpapi')
    ConvertFrom-SecureString $secret | Set-Content -LiteralPath (Join-Path $vault 'client-secret.dpapi')
    @{ accountOrigin = $AccountUrl.GetLeftPart([UriPartial]::Authority) } | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $directory 'profile.json')
    Write-Output 'iSpring profile saved using Windows DPAPI.'
} finally {
    $id.Dispose()
    $secret.Dispose()
}
