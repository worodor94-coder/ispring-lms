# Управление лонгридами iSpring LMS

Версия 1.16.0. Скилл для веб-редактора, MCP и CLI. [Функциональные замены при переносе](references/migration-gaps.md). [Выбор изображения](references/migration-gaps.md#выбор-изображения-в-самопроверке). [Встраивание видео и PDF](references/migration-gaps.md#встроенное-видео-и-документ). [Копируемые примеры кода](references/migration-gaps.md#копируемые-примеры-кода). [Упорядочивание карточек](references/migration-gaps.md#последовательность-карточек). [Сборка диалога и правой реплики](references/migration-gaps.md#диалог-с-пошаговым-раскрытием). [Свободные ответы без оценки](references/migration-gaps.md#свободный-ответ-без-оценки). [Правила сверки переноса](references/migration-qa.md). [Аудит кнопок](references/controls.md). [Команды MCP и CLI](references/mcp-cli.md).

Для чтения через API настройте интеграционный ключ и MCP либо CLI по [README репозитория](../../README.md). Проверьте доступ через `check_connection` или `ispring doctor`.

## Аватар ведущей

Для диалогов с единой ведущей сохраните утверждённый квадратный PNG локально. В Codex используйте `$CODEX_HOME/assets/ispring/dialogue-avatar.png` (по умолчанию `~/.codex/assets/ispring/dialogue-avatar.png`). Для Claude укажите путь к тому же файлу в настройках проекта. Портрет в репозиторий не входит. См. [порядок замены и проверки аватаров](references/migration-gaps.md#аватар-ведущей).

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

В тренажёре заполните пять состояний разными портретами одного персонажа. Сверьте мимику каждой сцены и фон при переходах. [Подготовка файлов и проверка](references/migration-gaps.md#диалоговый-тренажёр-в-лонгриде).
