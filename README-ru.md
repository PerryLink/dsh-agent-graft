<div align="center">

# dsh-agent-graft

**Мост без зависимостей для субагентов и 3-уровневых Lifecycle Hooks в DeepSeek Harness**

`v0.2.3` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · **Русский**

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## Проблема и назначение

Прямой перенос субагентов и хуков `PreToolUse`/`PostToolUse` из Claude Code, Cursor, Codex или Trae в DeepSeek Harness грозит неконтролируемым запуском произвольных внешних Shell/HTTP-скриптов или порчей существующих правил. `dsh-agent-graft` (Cordis ID `perrylink-agent-graft`) — **компилятор безопасности и сканер только для чтения без внешних зависимостей**, который приводит внешние роли к `DshSubagentPreset` и компилирует хуки по **3-уровневой матрице безопасности, никогда не запуская произвольные скрипты по умолчанию**.

- **Мульти-источниковый разбор субагентов (только чтение)**: Нормализует `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml` (TOML-парсер без зависимостей с поддержкой многострочных тройных кавычек) и `.trae/agents/*.json|*.md`, сопоставляя внешние инструменты с нативными инструментами DSH.
- **3-уровневый компилятор Hooks**: Декларативные правила L1 атомарно записываются в `.dsh/rules.yaml` для `dsh-permission-rules`; шаблонные проверки L2 компилируются в синхронные `DefendScanner` для `dsh-defend`; произвольные Shell/HTTP-вебхуки L3 помещаются в карантин с дайджестом `sha256:`.
- **Завершение дерева процессов и горячее одобрение**: `approveHookHash()` сохраняет динамически зарегистрированные хуки; при таймауте завершается всё дерево процессов (`taskkill /T /F` в Windows) со строгой обрезкой вывода по байтам UTF-8.

## Архитектура и поток данных

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="Архитектура компилятора субагентов и 3-уровневых хуков dsh-agent-graft" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **Обнаружение только для чтения**: Сканирует `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents` и внешние хуки, формируя `DshSubagentPreset` и классифицированный список хуков.
2. **Компиляция безопасности L1 / L2 / L3**:
   - `L1-declarative-rule`: Правила `allow`/`ask`/`deny` без побочных эффектов, атомарно записываемые через временный файл + переименование в `.dsh/rules.yaml`.
   - `L2-defend-scanner`: Синхронные проверки, подключаемые через опциональный `ctx.defend.registerScanner(...)` ко всем 6 хукам `dsh-defend` с LIFO-выгрузкой.
   - `L3-quarantined-exec`: Внешние Shell/HTTP-хуки по умолчанию `quarantined-disabled`; переходят в `approved-ask-only` только после добавления их `sha256:` в `approvedHookHashes`.
3. **Сервис и инструменты только для чтения**: Предоставляет `ctx.provide('agentGraft', service)` и регистрирует `agent_graft_list_presets` и `agent_graft_list_hooks` (автоматически удаляются при выгрузке плагина).

## Быстрый старт

### 1. Установите плагин

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. Подключите `cordis.patch.yml` в профиле

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. Проверьте в сессии

Попросите модель вызвать `agent_graft_list_presets` для просмотра импортированных субагентов или `agent_graft_list_hooks` для проверки уровня L1/L2/L3 и хэша `sha256:` каждого хука.

## Возможности и границы безопасности

| Компонент / Уровень | Идентификатор | Механизм безопасности и назначение |
| :--- | :--- | :--- |
| **Инструмент чтения** | `agent_graft_list_presets` | Список `DshSubagentPreset` из Claude / Cursor / Codex / Trae и сопоставление инструментов |
| **Инструмент чтения** | `agent_graft_list_hooks` | Список всех хуков с уровнем L1/L2/L3, статусом карантина и дайджестом `sha256:` |
| **Компилятор L1** | `L1-declarative-rule` | Атомарная запись в `.dsh/rules.yaml` для исполнения через `dsh-permission-rules` |
| **Синхронный сканер L2** | `L2-defend-scanner` | Без подпроцессов, подключение ко всем 6 хукам `dsh-defend` с LIFO-очисткой |
| **Карантинное выполнение L3** | `L3-quarantined-exec` | Отключено по умолчанию; переходит в `approved-ask-only` только через `approvedHookHashes`, завершение дерева процессов по таймауту |

## Конфигурация

| Ключ | Тип | По умолчанию | Описание |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | Автоматически регистрировать L2-проверки как синхронные `DefendScanner` при наличии `dsh-defend` |
| `approvedHookHashes` | `string[]` | `[]` | Явный белый список `sha256:` для внешних L3-хуков (после одобрения работают в режиме `approved-ask-only`) |

## Разработка и лицензия

```bash
# Запустить все модульные тесты и проверку синхронизации 11 README
npm run check
```

- **Требования**: Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **Заявленные права**: `fs:read`, `defend:scanner`
- **Лицензия**: [Apache-2.0](LICENSE)
