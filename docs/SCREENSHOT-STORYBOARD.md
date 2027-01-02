# dsh-agent-graft 3-Shot 实拍分镜与无头实拍方案

> 本文档为内部实拍分镜脚本（已在 `package.json#files` 中通过 `!docs/SCREENSHOT-STORYBOARD.md` 排除发包）。在真实 `1440×900` PNG 落地并通过脱敏复检前，严禁在 11 语 `README*.md` 中写入不存在的图片路径。

## 一、3-Shot 分镜矩阵（1440×900，统一深色或浅色主题）

| 镜头编号 | 目标文件名 | 画面主题 | 真实 UI / 实测要素（零虚构） | 脱敏检查要点 |
| :--- | :--- | :--- | :--- | :--- |
| **Shot 01（全宽首图）** | `docs/assets/shot01-list-presets.png` | `agent_graft_list_presets` 多源 Subagent 预设解析与原生工具映射 | 在 DSH 聊天界面展示从合成 `.claude/agents/*.md`、`.cursor/agents/*.md` 与 `.codex/agents/*.toml` 解析出的 `DshSubagentPreset` 列表、映射后的 DSH 原生工具及 `readOnlyPreferred` 标记 | 使用合成沙箱目录 `C:\dshcap\dsh-agent-graft\mock-workspace\`，不扫描用户真实 `~/.claude` 或 `~/.cursor` |
| **Shot 02（左栏对比）** | `docs/assets/shot02-hooks-3tier.png` | `agent_graft_list_hooks` L1 / L2 / L3 三级安全分类与 `sha256:` 隔离态 | 展示同一工作区中 L1（`.dsh/rules.yaml`）、L2（`DefendScanner`）与 L3（`quarantined-disabled` + `sha256:` 摘要）的分类清单 | 仅展示合成示例 Hook 命令与占位摘要前缀 |
| **Shot 03（右栏放行）** | `docs/assets/shot03-l3-approved-ask.png` | `approvedHookHashes` 热批准后的 `approved-ask-only` 边界 | 展示将示例 L3 `sha256:` 加入 `approvedHookHashes` 后状态转为 `approved-ask-only`（仍需确认，永不静默放行）以及 L2 `DefendScanner` 同步拦截回显 | 终端与配置路径统一脱敏为合成目录相对路径 |

## 二、无头 Playwright 隔离实拍方案（遵循 `C:\dshcap\` 规范）

1. **隔离目录**：在 `C:\dshcap\dsh-agent-graft\` 下创建独立临时 profile 与合成 `.claude/agents/`、`.codex/agents/` 及示例 Hooks 配置（含 L1、L2、L3 三类样例），严禁读取用户真实配置目录。
2. **启动与视口**：以 `1440×900`、`deviceScaleFactor: 1` 启动无头 Chromium，连接本地隔离 DSH Web UI 依次触发：
   - 场景 1：调用 `agent_graft_list_presets`，截取多源预设与工具映射结果为 `shot01-list-presets.png`；
   - 场景 2：调用 `agent_graft_list_hooks`，截取 L1/L2/L3 分级与 `quarantined-disabled` 清单为 `shot02-hooks-3tier.png`；
   - 场景 3：配置 `approvedHookHashes` 放行示例哈希并复查 `agent_graft_list_hooks`，截取 `approved-ask-only` 状态为 `shot03-l3-approved-ask.png`。
3. **落盘与嵌入**：人工复检 3 张 PNG 脱敏合规后复制到 `docs/assets/`，在 `package.json#files` 中补充 `"docs/assets/*.png"`，再按 11 语规范嵌入全部 11 份 `README*.md` 第 11 行 `</div>` 之后。
