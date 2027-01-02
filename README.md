<div align="center">

# dsh-agent-graft

**面向 DeepSeek Harness 的外部 Subagent 与 Lifecycle Hooks 三级安全桥接插件**

`v0.2.2` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

**简体中文** · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## 痛点与定位

将 Claude Code、Cursor、Codex 或 Trae 中的存量专家子代理（Subagent）与 `PreToolUse`/`PostToolUse` 钩子直接搬进 DeepSeek Harness，最大的风险是盲目执行外部任意 Shell/HTTP Webhook 脚本，或在规则同步时破坏已有配置。`dsh-agent-graft`（Cordis ID `perrylink-agent-graft`）是**零第三方依赖**的只读发现与安全编译桥接插件，将外部角色规范化为 `DshSubagentPreset`，并将外部 Hooks 按风险分级编译，**永不默认执行任意外部脚本**。

- **多源 Subagent 预设解析（只读）**：自动解析 `.claude/agents/*.md`（项目与用户级）、`.cursor/agents/*.md`、`.codex/agents/*.toml`（零依赖 TOML 子集解析器，支持三引号多行指令）与 `.trae/agents/*.json|*.md`，将外部工具名（`Bash`/`Read`/`Edit`/`Write`/`Grep`/`Glob`/`WebFetch`/`WebSearch`/`TodoWrite`）映射为 DSH 原生工具并识别 `readOnlyPreferred`。
- **Hooks 三级安全编译矩阵**：L1 声明式规则交由 `dsh-permission-rules` 原子写入 `.dsh/rules.yaml`；L2 正则/关键字守卫编译为同步 `DefendScanner` 挂载到 `dsh-defend`；L3 任意 Shell/HTTP Webhook 默认隔离禁用并绑定确定性 `sha256:` 摘要。
- **进程树清理与热批准保活**：`approveHookHash()` 热批准保留已注册的动态钩子；沙箱超时在 Windows 下通过 `taskkill /T /F` 回收整棵子进程树，并按严格 UTF-8 字节上限截断输出。

## 架构与数据流

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="dsh-agent-graft Subagent 与三级 Hooks 安全编译架构图" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **外部资产只读发现**：扫描 `.claude/agents`、`.cursor/agents`、`.codex/agents`、`.trae/agents` 与外部 Hook 配置，生成统一 `DshSubagentPreset` 与 Hook 分类清单。
2. **L1 / L2 / L3 安全分级编译**：
   - `L1-declarative-rule`：无副作用的 `allow`/`ask`/`deny` 规则，经临时文件原子重命名写入 `.dsh/rules.yaml`（避免重复 `rules:` 键）。
   - `L2-defend-scanner`：同步模式守卫，经可选注入 `ctx.defend.registerScanner(...)` 挂载至 `dsh-defend` 的全部 6 个生命周期钩子，支持 LIFO 卸载。
   - `L3-quarantined-exec`：外部 Shell/HTTP 钩子默认 `quarantined-disabled`，仅当其 `sha256:` 摘要加入 `approvedHookHashes` 后才转为 `approved-ask-only`。
3. **运行时服务与只读查询**：通过 `ctx.provide('agentGraft', service)` 暴露服务，并注册随插件卸载自动清理的只读工具 `agent_graft_list_presets` 与 `agent_graft_list_hooks`。

## 3 分钟上手

### 1. 安装插件

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. 在 Profile 中挂载 `cordis.patch.yml`

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. 只读验活

在会话中直接让模型调用 `agent_graft_list_presets` 查看已导入的 Subagent 预设，或调用 `agent_graft_list_hooks` 查看所有 Hooks 的安全分级与 `sha256:` 摘要。

## 核心能力与安全边界

| 组件 / 层级 | 标识符 | 安全机制与用途 |
| :--- | :--- | :--- |
| **只读工具** | `agent_graft_list_presets` | 列出已解析的 Claude / Cursor / Codex / Trae `DshSubagentPreset` 与原生工具映射 |
| **只读工具** | `agent_graft_list_hooks` | 列出全部 Hooks 的 L1/L2/L3 分级、隔离状态与确定性 `sha256:` 摘要 |
| **L1 规则编译** | `L1-declarative-rule` | 原子写入 `.dsh/rules.yaml` 交由 `dsh-permission-rules` 执行 |
| **L2 同步扫描器** | `L2-defend-scanner` | 零子进程开销，通过可选注入挂载 `dsh-defend` 全部 6 个生命周期钩子并支持 LIFO 卸载 |
| **L3 隔离执行** | `L3-quarantined-exec` | 默认禁用；仅凭 `approvedHookHashes` 白名单转为 `approved-ask-only`，超时按进程树回收 |

## 配置说明

| 键 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | 当宿主存在 `dsh-defend` 时，是否自动将 L2 守卫注册为同步 `DefendScanner` |
| `approvedHookHashes` | `string[]` | `[]` | 显式放行的 L3 外部 Hook `sha256:` 摘要白名单（放行后仍处于 `approved-ask-only`） |

## 开发与许可

```bash
# 运行全部单元测试与 11 语 README 同步校验
npm run check
```

- **运行环境**：Node `^24.22.3 || >=26.13.1`，DSH `^0.4.1-alpha.1`
- **声明权限**：`fs:read`、`defend:scanner`
- **开源协议**：[Apache-2.0](LICENSE)
