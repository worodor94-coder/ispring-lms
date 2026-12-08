# Управление лонгридами iSpring LMS

Версия 1.6.0. Скилл для веб-редактора, MCP и CLI. [Функциональные замены при переносе](references/migration-gaps.md). [Сборка диалога и правой реплики](references/migration-gaps.md#диалог-с-пошаговым-раскрытием). [Правила сверки переноса](references/migration-qa.md). [Аудит кнопок](references/controls.md). [Команды MCP и CLI](references/mcp-cli.md).

Для чтения через API настройте интеграционный ключ и MCP либо CLI по [README репозитория](../../README.md). Проверьте доступ через `check_connection` или `ispring doctor`.

## Установка в Codex

Клонируйте репозиторий: `git clone https://github.com/worodor94-coder/ispring-lms.git`. Из его корня в PowerShell:

```powershell
$root = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$dest = Join-Path $root 'skills'
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item ./skills/ispring-longread-ui $dest -Recurse
```

Передайте ссылку на лонгрид в новом чате и вызовите `$ispring-longread-ui`. Для работы с редактором нужны авторизованная сессия iSpring LMS, права редактора и подключённый Playwright или Computer Use.

## Установка в Claude

В Claude Code из корня того же репозитория:

```powershell
$dest = Join-Path $HOME '.claude/skills'
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item ./skills/ispring-longread-ui $dest -Recurse
```

Вызовите `/ispring-longread-ui`. Для работы с редактором требуется доступный в клиенте браузерный инструмент с авторизованной сессией iSpring. Без него Claude сможет подготовить план действий.
