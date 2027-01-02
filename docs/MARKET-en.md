# Agent & Hooks Graft (`dsh-agent-graft`)

Zero-dependency Subagent and Lifecycle Hooks bridge for DeepSeek Harness: imports Claude Code, Cursor, Codex, and Trae agent presets read-only, and compiles external hooks into three security tiers without ever running arbitrary shell scripts by default.

## Trust & Resource Footprint

| Dimension | Specification |
| :--- | :--- |
| Model tool overhead | Only **2 read-only tools** (`agent_graft_list_presets`, `agent_graft_list_hooks`), auto-cleaned on dispose |
| Runtime dependencies | Zero third-party runtime dependencies (includes built-in TOML subset parser) |
| 3-tier hook compilation | L1 compiles to declarative `.dsh/rules.yaml`; L2 attaches sync `DefendScanner`; L3 shell/HTTP hooks stay `quarantined-disabled` |
| L3 approval boundary | Requires explicit `sha256:` hash in `approvedHookHashes` (still `approved-ask-only`) with full process-tree timeout cleanup |
| Permissions | Declares only `fs:read` and `defend:scanner`—**zero default network or arbitrary execution** |

![dsh-agent-graft subagent and 3-tier hooks architecture](docs/assets/dsh-agent-graft-flow-light.svg)

## Why Tiered Hook Compilation Matters

- **Unified multi-source preset discovery**: Reads `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml`, and `.trae/agents/*`, mapping external tool names (`Bash`, `Read`, `Edit`, `Grep`, `WebFetch`, etc.) to native DSH tools.
- **L1 / L2 / L3 safety tiers**: Declarative rules write atomically to `.dsh/rules.yaml` for `dsh-permission-rules`; regex/keyword guards attach to `dsh-defend` with zero subprocess cost and LIFO cleanup; arbitrary shell/HTTP hooks stay quarantined by SHA-256 hash.

## Quick Install

### Option 1: DSH Official Market (Recommended)

Open **Discover** in DeepSeek Harness, search for `dsh-agent-graft` or `Agent & Hooks Graft`, click **Install**, and restart the profile when prompted.

### Option 2: CLI

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

## Minimal Configuration (`cordis.patch.yml`)

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

Run `agent_graft_list_presets` to inspect imported subagent presets or `agent_graft_list_hooks` to review L1/L2/L3 classifications and `sha256:` hashes.

## Core Configuration

| Key | Default | Description |
| :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `true` | Auto-register L2 sync `DefendScanner` hooks when `dsh-defend` is present |
| `approvedHookHashes` | `[]` | Explicit `sha256:` allowlist for L3 hooks (remains `approved-ask-only`) |

## Security & Privacy Boundaries

- **Never executes external scripts by default**: All L3 shell/HTTP webhooks stay `quarantined-disabled` until their deterministic `sha256:` digest is explicitly added to `approvedHookHashes`, after which they remain `approved-ask-only`.
- **Read-only discovery & process-tree cleanup**: External `.claude/`, `.cursor/`, `.codex/`, and `.trae/` directories are strictly read-only; L3 timeouts clean up the entire process tree (`taskkill /T /F` on Windows) and enforce strict UTF-8 byte truncation.
- **Minimal permission footprint**: Declares only `fs:read` and `defend:scanner` with zero outbound network requests; all registered tools and L2 `DefendScanner` hooks dispose cleanly in LIFO order.
