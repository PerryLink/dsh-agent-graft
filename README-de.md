<div align="center">

# dsh-agent-graft

**Abhängigkeitsfreie Subagent- & 3-Stufen-Lifecycle-Hooks-Bridge für DeepSeek Harness**

`v0.2.3` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · **Deutsch** · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## Problem und Positionierung

Das direkte Übernehmen von Subagents und `PreToolUse`/`PostToolUse`-Hooks aus Claude Code, Cursor, Codex oder Trae nach DeepSeek Harness riskiert die blinde Ausführung beliebiger externer Shell-/HTTP-Skripte oder beschädigte Regeldateien. `dsh-agent-graft` (Cordis ID `perrylink-agent-graft`) ist ein **abhängigkeitsfreier Nur-Lese-Discovery- und Sicherheitscompiler**, der externe Rollen zu `DshSubagentPreset` normalisiert und Hooks über eine **3-Stufen-Sicherheitsmatrix kompiliert — ohne jemals standardmäßig beliebige Skripte auszuführen**.

- **Multi-Source-Subagent-Parsing (Nur Lesen)**: Normalisiert `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml` (abhängigkeitsfreier TOML-Parser inkl. mehrzeiliger Triple-Quote-Strings) und `.trae/agents/*.json|*.md` und bildet externe Tool-Namen auf native DSH-Tools ab.
- **3-Stufen-Hooks-Compiler**: Deklarative L1-Regeln werden atomar nach `.dsh/rules.yaml` für `dsh-permission-rules` geschrieben; L2-Regex-/Keyword-Guards werden als synchrone `DefendScanner` in `dsh-defend` registriert; beliebige L3-Shell-/HTTP-Webhooks bleiben mit `sha256:`-Digest standardmäßig in Quarantäne.
- **Prozessbaum-Bereinigung & Hot-Approval**: `approveHookHash()` bewahrt zuvor registrierte dynamische Hooks; Timeouts beenden den gesamten Prozessbaum (`taskkill /T /F` unter Windows) mit strikter UTF-8-Byte-Kürzung.

## Architektur und Datenfluss

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="dsh-agent-graft Subagent- und 3-Stufen-Hooks-Compiler-Architektur" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **Nur-Lese-Erkennung**: Scannt `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents` sowie externe Hooks und erzeugt `DshSubagentPreset` samt klassifizierten Hooks.
2. **L1- / L2- / L3-Sicherheitskompilierung**:
   - `L1-declarative-rule`: Nebeneffektfreie `allow`/`ask`/`deny`-Regeln atomar per Temp-Datei + Rename in `.dsh/rules.yaml`.
   - `L2-defend-scanner`: Synchrone Pattern-Guards über optionales `ctx.defend.registerScanner(...)` auf allen 6 `dsh-defend`-Lifecycle-Hooks mit LIFO-Abbau.
   - `L3-quarantined-exec`: Externe Shell-/HTTP-Hooks standardmäßig `quarantined-disabled`; wechseln erst bei Eintrag ihres `sha256:` in `approvedHookHashes` zu `approved-ask-only`.
3. **Runtime-Service & Nur-Lese-Tools**: Stellt `ctx.provide('agentGraft', service)` bereit und registriert `agent_graft_list_presets` sowie `agent_graft_list_hooks` (automatisches Aufräumen beim Entladen).

## Schnellstart

### 1. Plugin installieren

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. `cordis.patch.yml` im Profil einbinden

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. In der Sitzung prüfen

Lasse das Modell `agent_graft_list_presets` aufrufen, um importierte Subagents zu prüfen, oder `agent_graft_list_hooks` für die L1/L2/L3-Einstufung und `sha256:`-Digests aller Hooks.

## Funktionen und Sicherheitsgrenzen

| Komponente / Stufe | Kennung | Sicherheitsmechanismus & Zweck |
| :--- | :--- | :--- |
| **Nur-Lese-Tool** | `agent_graft_list_presets` | Listet geparste Claude- / Cursor- / Codex- / Trae-`DshSubagentPreset`-Einträge und Tool-Mappings |
| **Nur-Lese-Tool** | `agent_graft_list_hooks` | Listet alle Hooks mit L1/L2/L3-Stufe, Quarantänestatus und `sha256:`-Digest |
| **L1-Regelcompiler** | `L1-declarative-rule` | Atomares Schreiben nach `.dsh/rules.yaml` für `dsh-permission-rules` |
| **L2-Sync-Scanner** | `L2-defend-scanner` | Kein Subprozess-Overhead, auf allen 6 `dsh-defend`-Hooks mit LIFO-Cleanup |
| **L3-Quarantäne-Exec** | `L3-quarantined-exec` | Standardmäßig deaktiviert; nur über `approvedHookHashes` als `approved-ask-only`, Prozessbaum-Kill bei Timeout |

## Konfiguration

| Schlüssel | Typ | Standard | Beschreibung |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | L2-Guards automatisch als synchrone `DefendScanner` registrieren, wenn `dsh-defend` vorhanden ist |
| `approvedHookHashes` | `string[]` | `[]` | Explizite `sha256:`-Allowlist für externe L3-Hooks (auch freigegeben nur im Modus `approved-ask-only`) |

## Entwicklung und Lizenz

```bash
# Alle Unit-Tests und 11-Sprachen-README-Sync ausführen
npm run check
```

- **Voraussetzungen**: Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **Deklarierte Fähigkeiten**: `fs:read`, `defend:scanner`
- **Lizenz**: [Apache-2.0](LICENSE)
