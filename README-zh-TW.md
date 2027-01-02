<div align="center">

# dsh-agent-graft

**面向 DeepSeek Harness 的外部 Subagent 與 Lifecycle Hooks 三級安全橋接外掛**

`v0.2.2` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · **繁體中文** · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## 痛點與定位

將 Claude Code、Cursor、Codex 或 Trae 中的存量專家子代理（Subagent）與 `PreToolUse`/`PostToolUse` 鉤子直接搬進 DeepSeek Harness，最大的風險是盲目執行外部任意 Shell/HTTP Webhook 腳本，或在規則同步時破壞既有設定。`dsh-agent-graft`（Cordis ID `perrylink-agent-graft`）是**零第三方相依**的唯讀發現與安全編譯橋接外掛，將外部角色正規化為 `DshSubagentPreset`，並將外部 Hooks 按風險分級編譯，**永不預設執行任意外部腳本**。

- **多源 Subagent 預設解析（唯讀）**：自動解析 `.claude/agents/*.md`（專案與使用者級）、`.cursor/agents/*.md`、`.codex/agents/*.toml`（零相依 TOML 子集解析器，支援三引號多行指令）與 `.trae/agents/*.json|*.md`，將外部工具名（`Bash`/`Read`/`Edit`/`Write`/`Grep`/`Glob`/`WebFetch`/`WebSearch`/`TodoWrite`）對應為 DSH 原生工具並辨識 `readOnlyPreferred`。
- **Hooks 三級安全編譯矩陣**：L1 宣告式規則交由 `dsh-permission-rules` 原子寫入 `.dsh/rules.yaml`；L2 正規/關鍵字守衛編譯為同步 `DefendScanner` 掛載到 `dsh-defend`；L3 任意 Shell/HTTP Webhook 預設隔離停用並綁定確定性 `sha256:` 摘要。
- **行程樹清理與熱批准保活**：`approveHookHash()` 熱批准保留先前註冊的動態鉤子；沙箱逾時在 Windows 下透過 `taskkill /T /F` 回收整棵子行程樹，並依嚴格 UTF-8 位元組上限截斷輸出。

## 架構與資料流

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="dsh-agent-graft Subagent 與三級 Hooks 安全編譯架構圖" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **外部資產唯讀發現**：掃描 `.claude/agents`、`.cursor/agents`、`.codex/agents`、`.trae/agents` 與外部 Hook 設定，產生統一 `DshSubagentPreset` 與 Hook 分類清單。
2. **L1 / L2 / L3 安全分級編譯**：
   - `L1-declarative-rule`：無副作用的 `allow`/`ask`/`deny` 規則，經暫存檔原子重新命名寫入 `.dsh/rules.yaml`（避免重複 `rules:` 鍵）。
   - `L2-defend-scanner`：同步模式守衛，經選用注入 `ctx.defend.registerScanner(...)` 掛載至 `dsh-defend` 的全部 6 個生命週期鉤子，支援 LIFO 卸載。
   - `L3-quarantined-exec`：外部 Shell/HTTP 鉤子預設 `quarantined-disabled`，僅當其 `sha256:` 摘要加入 `approvedHookHashes` 後才轉為 `approved-ask-only`。
3. **執行期服務與唯讀查詢**：透過 `ctx.provide('agentGraft', service)` 暴露服務，並註冊隨外掛卸載自動清理的唯讀工具 `agent_graft_list_presets` 與 `agent_graft_list_hooks`。

## 3 分鐘上手

### 1. 安裝外掛

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. 在 Profile 中掛載 `cordis.patch.yml`

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. 唯讀驗活

在工作階段中直接讓模型呼叫 `agent_graft_list_presets` 查看已匯入的 Subagent 預設，或呼叫 `agent_graft_list_hooks` 查看所有 Hooks 的安全分級與 `sha256:` 摘要。

## 核心能力與安全邊界

| 元件 / 層級 | 識別符 | 安全機制與用途 |
| :--- | :--- | :--- |
| **唯讀工具** | `agent_graft_list_presets` | 列出已解析的 Claude / Cursor / Codex / Trae `DshSubagentPreset` 與原生工具對應 |
| **唯讀工具** | `agent_graft_list_hooks` | 列出全部 Hooks 的 L1/L2/L3 分級、隔離狀態與確定性 `sha256:` 摘要 |
| **L1 規則編譯** | `L1-declarative-rule` | 原子寫入 `.dsh/rules.yaml` 交由 `dsh-permission-rules` 執行 |
| **L2 同步掃描器** | `L2-defend-scanner` | 零子行程開銷，透過選用注入掛載 `dsh-defend` 全部 6 個生命週期鉤子並支援 LIFO 卸載 |
| **L3 隔離執行** | `L3-quarantined-exec` | 預設停用；僅憑 `approvedHookHashes` 白名單轉為 `approved-ask-only`，逾時按行程樹回收 |

## 設定

| 鍵 | 類型 | 預設值 | 說明 |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | 當宿主存在 `dsh-defend` 時，是否自動將 L2 守衛註冊為同步 `DefendScanner` |
| `approvedHookHashes` | `string[]` | `[]` | 顯式放行的 L3 外部 Hook `sha256:` 摘要白名單（放行後仍處於 `approved-ask-only`） |

## 開發與授權

```bash
# 執行全部單元測試與 11 語 README 同步校驗
npm run check
```

- **執行環境**：Node `^24.22.3 || >=26.13.1`，DSH `^0.4.1-alpha.1`
- **聲明權限**：`fs:read`、`defend:scanner`
- **開源授權**：[Apache-2.0](LICENSE)
