# Создание курсов в iSpring

Скилл помогает выбрать формат, собрать курс и проверить результат. MCP используется для поиска материалов, просмотра структуры и сверки результатов.

## Установка в Codex

Клонируйте репозиторий командой `git clone https://github.com/worodor94-coder/ispring-lms.git`. Из его корня в PowerShell:

```powershell
$root = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$dest = Join-Path $root 'skills'
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item ./skills/ispring-course-authoring $dest -Recurse
```

В новом чате вызовите `$ispring-course-authoring`. Нужен Codex. Для сборки нужны доступ к редактору LMS либо iSpring Suite и PowerPoint в Windows, в зависимости от маршрута. Для MCP используйте инструкции в [README репозитория](../../README.md).

## Установка в Claude

В Claude Code из корня клонированного репозитория выполните:

```powershell
$dest = Join-Path $HOME '.claude/skills'
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item ./skills/ispring-course-authoring $dest -Recurse
```

Вызовите `/ispring-course-authoring`. Нужен Claude Code. Для действий в редакторе нужен подключённый инструмент управления браузером либо работа в Suite на Windows. Настройка локального MCP описана в [README репозитория](../../README.md).
