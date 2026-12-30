# dsh-agent-bridge

零第三方依赖的 DeepSeek Harness（DSH）外部 **Subagent 与 Lifecycle Hooks 桥接插件**，帮助把 Claude Code、Cursor、Codex 与 Trae 的存量专家角色与钩子配置安全迁移到 DSH 生态中。

## 核心能力

1. **多源 Subagent 预设解析（只读）**
   - 自动扫描并规范化为统一的 `DshSubagentPreset`：
     - `.claude/agents/*.md`（项目级与用户级 `~/.claude/agents/`）
     - `.cursor/agents/*.md`
     - `.codex/agents/*.toml`（零依赖 TOML 子集解析器，支持三引号多行指令）
     - `.trae/agents/*.json` 与 `.trae/agents/*.md`
   - 自动将外部工具名（`Bash`/`Read`/`Edit`/`Write`/`Grep`/`Glob`/`WebFetch`/`WebSearch`/`TodoWrite`）映射为 DSH 原生工具名，并识别只读偏好（`readOnlyPreferred`）。

2. **Hooks 三级安全编译矩阵（永不盲目执行外部任意脚本）**
   - **L1 声明式规则（`L1-declarative-rule`）**：无外部执行副作用的 `allow` / `ask` / `deny` 规则，交由 `dsh-permission-rules` 编译至 `.dsh/rules.yaml`。
   - **L2 确定性模式拦截（`L2-defend-scanner`）**：把正则/关键字守卫编译为同步 `DefendScanner`，通过可选注入 `ctx.defend.registerScanner(...)` 自动挂载到 `dsh-defend` 的全部 6 个 DSH 生命周期钩子，零子进程开销，支持 LIFO 卸载。
   - **L3 任意外部 Shell / HTTP Webhook（`L3-quarantined-exec`）**：默认全部隔离禁用（`quarantined-disabled`）并生成确定性 `sha256:` 摘要；仅当用户显式把摘要加入 `approvedHookHashes` 白名单后，才转为 `approved-ask-only`。

## 环境要求

- Node.js `^24.22.3 || >=26.13.1`
- DeepSeek Harness `^0.4.1-alpha.1`
- 可选依赖：`dsh-defend`（通过 Cordis `inject: { optional: ['defend'] }` 自动挂载）

## 快速配置（`cordis.patch.yml`）

```yaml
plugins:
  dsh-agent-bridge:
    autoRegisterDefendScanners: true
    approvedHookHashes: []
```

## 本地验证

```bash
npm test
```

## 许可证

Apache-2.0 © PerryLink
