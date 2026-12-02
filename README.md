# iSpring LMS для Codex и Claude

Локальный MCP-сервер и CLI для чтения каталога, структуры курсов, назначений и результатов iSpring LMS. Оба интерфейса используют один API-клиент. Сводка группирует записи результатов по статусам, детализация показывает идентификаторы учащихся.

## Подготовка

Понадобятся Windows, Node.js 24+, PowerShell 7 и аккаунт iSpring LMS с доступом к API. Для установки команды `ispring` понадобится npm.

1. Клонируйте репозиторий и откройте его в PowerShell 7.
2. Выпустите интеграционный ключ в iSpring LMS через «Настройки → Функции → API-ключи». Для этого нужна роль администратора или владельца аккаунта. [Документация iSpring](https://docs.ispring.ru/pages/viewpage.action?pageId=71836664)
3. Сохраните реквизиты для своего пользователя Windows. Скрипт запросит их в скрытом режиме и зашифрует через DPAPI в папке Codex. Замените домен в примере адресом своего аккаунта.

```powershell
./scripts/setup-credentials.ps1 -AccountUrl https://example.ispring.ru
node ./src/cli.mts doctor --format json
npm install --global .
```

Без npm запускайте команды через `node ./src/cli.mts` с теми же аргументами. Если `pwsh.exe` отсутствует в PATH, задайте `ISPRING_PWSH` равным абсолютному пути к PowerShell 7.

## Установка в Codex

Из корня репозитория зарегистрируйте MCP и скопируйте скиллы в пользовательский каталог. Если настроена переменная `CODEX_HOME`, команды учтут её.

```powershell
$server = (Resolve-Path ./src/mcp.mts).Path
$node = (Get-Command node).Source
$pwsh = (Get-Command pwsh).Source
codex mcp add ispring-lms --env "ISPRING_PWSH=$pwsh" -- $node $server
$codexDir = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$skillRoot = Join-Path $codexDir 'skills'
New-Item -ItemType Directory -Force $skillRoot | Out-Null
Copy-Item -Path ./skills/ispring-course-catalog, ./skills/ispring-learning-report -Destination $skillRoot -Recurse
codex mcp get ispring-lms
```

Откройте новый сеанс Codex и попросите проверить подключение к iSpring LMS.

## Установка в Claude

Для Claude Code зарегистрируйте MCP в пользовательской конфигурации и скопируйте скиллы. [Документация Claude Code](https://code.claude.com/docs/en/mcp)

```powershell
$server = (Resolve-Path ./src/mcp.mts).Path
$node = (Get-Command node).Source
$pwsh = (Get-Command pwsh).Source
claude mcp add --transport stdio --scope user --env "ISPRING_PWSH=$pwsh" ispring-lms -- $node $server
$skillRoot = Join-Path $HOME '.claude/skills'
New-Item -ItemType Directory -Force $skillRoot | Out-Null
Copy-Item -Path ./skills/ispring-course-catalog, ./skills/ispring-learning-report -Destination $skillRoot -Recurse
claude mcp get ispring-lms
```

Для Claude Desktop добавьте локальный сервер в `%APPDATA%\Claude\claude_desktop_config.json`. Перенесите запись в существующий объект `mcpServers`, если он уже есть. Для скиллов используйте интерфейс установки пользовательских скиллов, если он доступен на вашем плане. Облачным сеансам Claude нужен сервер с удалённым транспортом. Эта версия использует локальный `stdio`.

```json
{
  "mcpServers": {
    "ispring-lms": {
      "command": "C:/Program Files/nodejs/node.exe",
      "args": ["C:/projects/ispring-lms/src/mcp.mts"],
      "env": { "ISPRING_PWSH": "C:/Program Files/PowerShell/7/pwsh.exe" }
    }
  }
}
```

## Команды

```powershell
ispring doctor
ispring content list --query "Адаптация" --format json
ispring course outline --course-id 00000000-0000-0000-0000-000000000001
ispring enrollments list --course-id 00000000-0000-0000-0000-000000000001
ispring report progress --course-id 00000000-0000-0000-0000-000000000001 --format csv --output progress.csv
ispring report module-results --help
```

Передавайте значение `nextCursor` через `--cursor`, если нужны следующие записи. Поиск по фрагменту названия сканирует до 10 страниц за вызов и возвращает первую страницу с совпадениями. Для полного списка продолжайте поиск с курсором. Сводку по прогрессу, разбитую на несколько ответов, объединяйте по статусам. Параметры `--from` и `--to` фильтруют по дате завершения. Детализацию по учащимся включает `--details`.

Запустите `node --test` для проверки без доступа к LMS.
