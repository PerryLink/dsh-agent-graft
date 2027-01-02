<div align="center">

# dsh-agent-graft

**DeepSeek Harness 向け外部 Subagent・3 段階 Lifecycle Hooks 安全ブリッジプラグイン**

`v0.2.3` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · **日本語** · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## 課題と位置づけ

Claude Code、Cursor、Codex、Trae の既存 Subagent や `PreToolUse`/`PostToolUse` フックをそのまま DeepSeek Harness へ持ち込むと、任意の外部 Shell/HTTP Webhook スクリプトが自動実行されたり既存ルールが破損する恐れがあります。`dsh-agent-graft`（Cordis ID `perrylink-agent-graft`）は**ゼロ依存の読み取り専用検出＆安全コンパイラ**として、外部ロールを `DshSubagentPreset` へ正規化し、フックを **3 段階セキュリティマトリクスで分類・コンパイルして任意スクリプトの既定実行を完全に防ぎます**。

- **マルチソース Subagent 解析（読み取り専用）**：`.claude/agents/*.md`、`.cursor/agents/*.md`、`.codex/agents/*.toml`（三重引用符対応ゼロ依存 TOML パーサ）、`.trae/agents/*.json|*.md` を正規化し、外部ツール名を DSH ネイティブツールへマッピング。
- **3 段階 Hooks コンパイラ**：L1 宣言的ルールは `.dsh/rules.yaml` へアトミック出力して `dsh-permission-rules` に委譲。L2 正規表現/キーワードガードは同期 `DefendScanner` として `dsh-defend` に登録。L3 任意 Shell/HTTP は `sha256:` ダイジェスト付きで既定隔離。
- **プロセスツリー終了と動的フック保持**：`approveHookHash()` 実行時も登録済み動的フックを保持し、タイムアウト時はプロセスツリー全体を回収（Windows は `taskkill /T /F`）し厳格な UTF-8 バイト上限で出力を切り詰めます。

## アーキテクチャとデータフロー

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="dsh-agent-graft Subagent および 3 段階 Hooks コンパイラ構成図" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **読み取り専用資産検出**：`.claude/agents`、`.cursor/agents`、`.codex/agents`、`.trae/agents` とフック設定を解析し、`DshSubagentPreset` と分類済みフックを生成。
2. **L1 / L2 / L3 セキュリティコンパイル**：
   - `L1-declarative-rule`：副作用のない `allow`/`ask`/`deny` を一時ファイル＋リネームで `.dsh/rules.yaml` へアトミック書き込み。
   - `L2-defend-scanner`：任意の `ctx.defend.registerScanner(...)` で `dsh-defend` の全 6 ライフサイクルフックへ登録（LIFO 解放対応）。
   - `L3-quarantined-exec`：既定で `quarantined-disabled`、`approvedHookHashes` 登録時のみ `approved-ask-only` へ遷移。
3. **サービス公開と読み取り専用ツール**：`ctx.provide('agentGraft', service)` を公開し、アンロード時に自動クリーンアップされる `agent_graft_list_presets` と `agent_graft_list_hooks` を登録。

## クイックスタート

### 1. プラグインをインストール

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. プロファイルに `cordis.patch.yml` を設定

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. 動作確認

セッション内で `agent_graft_list_presets` を呼び出して取り込まれた Subagent 一覧を確認するか、`agent_graft_list_hooks` で全フックの L1/L2/L3 分類と `sha256:` ダイジェストを確認します。

## 主な機能とセキュリティ境界

| コンポーネント / 階層 | 識別子 | セキュリティ機構と用途 |
| :--- | :--- | :--- |
| **読み取り専用ツール** | `agent_graft_list_presets` | Claude / Cursor / Codex / Trae の `DshSubagentPreset` とツール対応表を一覧表示 |
| **読み取り専用ツール** | `agent_graft_list_hooks` | 全フックの L1/L2/L3 分類、隔離状態、`sha256:` ダイジェストを一覧表示 |
| **L1 ルールコンパイラ** | `L1-declarative-rule` | `.dsh/rules.yaml` へアトミック出力し `dsh-permission-rules` で適用 |
| **L2 同期スキャナ** | `L2-defend-scanner` | サブプロセス不要、`dsh-defend` 全 6 フックへ登録し LIFO で安全解除 |
| **L3 隔離実行** | `L3-quarantined-exec` | 既定無効、`approvedHookHashes` のみで `approved-ask-only` へ昇格、タイムアウト時はプロセスツリー終了 |

## 設定

| キー | 型 | デフォルト | 説明 |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | `dsh-defend` が存在する場合に L2 ガードを同期 `DefendScanner` として自動登録するか |
| `approvedHookHashes` | `string[]` | `[]` | L3 外部フックの明示的な `sha256:` 許可リスト（許可後も `approved-ask-only`） |

## 開発とライセンス

```bash
# 全ユニットテストと 11 言語 README 同期検証を実行
npm run check
```

- **動作要件**：Node `^24.22.3 || >=26.13.1`、DSH `^0.4.1-alpha.1`
- **宣言権限**：`fs:read`、`defend:scanner`
- **ライセンス**：[Apache-2.0](LICENSE)
