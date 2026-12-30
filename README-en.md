# dsh-agent-bridge

Zero-dependency **Subagent & Lifecycle Hooks bridge** for DeepSeek Harness (DSH). Imports external specialist agent definitions and PreToolUse/PostToolUse hooks from Claude Code, Cursor, Codex, and Trae into DSH with strict supply-chain safety boundaries.

## Features

1. **Multi-Format Subagent Preset Discovery (Read-Only)**
   - Parses `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml` (zero-dep TOML subset), and `.trae/agents/*.json` / `*.md` into a unified `DshSubagentPreset`.
   - Normalizes foreign tool names (`Bash`, `Read`, `Edit`, `Write`, `Grep`, `Glob`, `WebFetch`, `WebSearch`, `TodoWrite`) to DSH tool names and flags `readOnlyPreferred`.

2. **Three-Tier Hooks Security Compiler**
   - **L1 (`L1-declarative-rule`)**: Side-effect-free `allow`/`ask`/`deny` rules handed off to `dsh-permission-rules` (`.dsh/rules.yaml`).
   - **L2 (`L2-defend-scanner`)**: Deterministic regex/pattern guards compiled into synchronous `DefendScanner` instances and mounted onto `ctx.defend.registerScanner(...)` (zero subprocesses, LIFO teardown).
   - **L3 (`L3-quarantined-exec`)**: Arbitrary shell commands and HTTP webhooks quarantined (`quarantined-disabled`) by default with a `sha256:` digest; only explicitly allowlisted digests transition to `approved-ask-only`.

## Requirements

- Node.js `^24.22.3 || >=26.13.1`
- DeepSeek Harness `^0.4.1-alpha.1`
- Optional peer: `dsh-defend` (`inject: { optional: ['defend'] }`)

## Verification

```bash
npm test
```

## License

Apache-2.0 © PerryLink
