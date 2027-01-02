<div align="center">

# dsh-agent-graft

**Zero-Dependency Subagent & 3-Tier Lifecycle Hooks Bridge for DeepSeek Harness**

`v0.2.3` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · **English** · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## Why dsh-agent-graft

Porting existing Subagents and `PreToolUse`/`PostToolUse` hooks from Claude Code, Cursor, Codex, or Trae into DeepSeek Harness risks blindly executing arbitrary external shell/HTTP scripts or corrupting existing rule files. `dsh-agent-graft` (Cordis ID `perrylink-agent-graft`) is a **zero-dependency read-only discovery and security compiler** that normalizes external agent presets into `DshSubagentPreset` and compiles external hooks through a **3-tier security matrix—never running arbitrary scripts by default**.

- **Multi-source Subagent parsing (read-only)**: Normalizes `.claude/agents/*.md` (project & user), `.cursor/agents/*.md`, `.codex/agents/*.toml` (zero-dep TOML subset parser with triple-quoted multi-line strings), and `.trae/agents/*.json|*.md`, mapping external tools (`Bash`/`Read`/`Edit`/`Write`/`Grep`/`Glob`/`WebFetch`/`WebSearch`/`TodoWrite`) to native DSH tools and detecting `readOnlyPreferred`.
- **3-tier Hooks security compiler**: L1 declarative rules compile atomically into `.dsh/rules.yaml` for `dsh-permission-rules`; L2 regex/keyword guards compile into synchronous `DefendScanner` instances on `dsh-defend`; L3 arbitrary shell/HTTP webhooks stay quarantined by default with deterministic `sha256:` digests.
- **Process-tree cleanup & hot-approval preservation**: `approveHookHash()` preserves dynamically registered hooks from `compileHooks()`; sandbox timeouts kill the full process tree (`taskkill /T /F` on Windows) and enforce strict UTF-8 byte truncation.

## Architecture & Flow

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="dsh-agent-graft subagent and 3-tier hooks compiler architecture" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **Read-Only Asset Discovery**: Scans `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents`, and external hook configs to produce unified `DshSubagentPreset` records and classified hooks.
2. **L1 / L2 / L3 Security Compilation**:
   - `L1-declarative-rule`: Side-effect-free `allow`/`ask`/`deny` rules written atomically via temp file + rename to `.dsh/rules.yaml` (preventing duplicate `rules:` keys).
   - `L2-defend-scanner`: Synchronous pattern guards registered via optional `ctx.defend.registerScanner(...)` across all 6 DSH lifecycle hooks with LIFO teardown.
   - `L3-quarantined-exec`: Arbitrary shell/HTTP hooks default to `quarantined-disabled` and transition to `approved-ask-only` only when their `sha256:` digest is listed in `approvedHookHashes`.
3. **Runtime Service & Read-Only Tools**: Exposes `ctx.provide('agentGraft', service)` and registers `agent_graft_list_presets` and `agent_graft_list_hooks` (cleaned up automatically on plugin dispose).

## Quickstart

### 1. Install the Plugin

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. Mount `cordis.patch.yml` in Your Profile

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. Verify in Session

Ask the model to call `agent_graft_list_presets` to inspect imported subagent presets, or `agent_graft_list_hooks` to review each hook's L1/L2/L3 tier and `sha256:` digest.

## Capabilities & Security Boundaries

| Component / Tier | Identifier | Security Mechanism & Purpose |
| :--- | :--- | :--- |
| **Read-Only Tool** | `agent_graft_list_presets` | Lists parsed Claude / Cursor / Codex / Trae `DshSubagentPreset` entries and native tool mappings |
| **Read-Only Tool** | `agent_graft_list_hooks` | Lists all hooks with L1/L2/L3 classification, quarantine state, and deterministic `sha256:` digest |
| **L1 Rule Compiler** | `L1-declarative-rule` | Atomically writes `.dsh/rules.yaml` for enforcement by `dsh-permission-rules` |
| **L2 Sync Scanner** | `L2-defend-scanner` | Zero-subprocess guards attached across all 6 `dsh-defend` lifecycle hooks with LIFO cleanup |
| **L3 Quarantined Exec** | `L3-quarantined-exec` | Disabled by default; moves to `approved-ask-only` only via `approvedHookHashes`, with process-tree kill on timeout |

## Configuration

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | Automatically register compiled L2 guards as synchronous `DefendScanner` instances when `dsh-defend` is present |
| `approvedHookHashes` | `string[]` | `[]` | Explicit `sha256:` allowlist for L3 external hooks (approved entries still run in `approved-ask-only` mode) |

## Development & License

```bash
# Run all unit tests and 11-language README sync check
npm run check
```

- **Requirements**: Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **Declared Capabilities**: `fs:read`, `defend:scanner`
- **License**: [Apache-2.0](LICENSE)
