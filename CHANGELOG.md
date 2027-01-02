# Changelog

## 0.2.3 - 2027-01-02

- Docs: standardize the 11-language READMEs, market docs, and documentation gate.
- Release: patch version bump.

## 0.2.2 (2026-12-31)

- Expose the `agentGraft` service, register read-only preset/hook tools, and preserve dynamic hook payloads across `approveHookHash`.
- Write declarative rules atomically without duplicate top-level `rules:` keys; terminate full process trees on timeout and bound output by UTF-8 bytes.
- Standardize 11-language READMEs, add dual-theme SVGs, and add the README sync gate.

## 0.2.1 (2026-12-31)

- Add npm Trusted Publishing (OIDC) publish workflow; publish from GitHub Actions with provenance.

## 0.2.0 (2026-12-31)

- Renamed package and repository from `dsh-agent-bridge` to `dsh-agent-graft` to avoid a name collision with an unrelated third-party npm package.
- Added `src/hooks/rules-writer.mjs` (`serializeDeclarativeRulesYaml`, `writeDeclarativeRulesFile`) to write compiled L1 declarative hooks back into `.dsh/rules.yaml` with `deny > ask > allow` precedence, dry-run preview, `.bak` backup, and idempotent managed markers.
- Added `src/hooks/sandbox-runner.mjs` (`buildScrubbedEnv`, `runApprovedQuarantinedHook`) to execute explicitly SHA-256-approved and user-confirmed L3 shell hooks in an environment-scrubbed, TOCTOU-verified, timeout-bounded sandbox.
- Added `src/agents/orchestrator.mjs` (`exportOrchestrationManifest`) to export unified DSH multi-agent orchestration manifests and A2A v1.0.1 skill descriptors compatible with `dsh-acp-a2a`.

## 0.1.0 (2026-12-31)

 - Initial release of `dsh-agent-graft` (Subagent preset scanner for `.claude`/`.cursor`/`.codex`/`.trae` + 3-tier L1/L2/L3 Hook compiler).
