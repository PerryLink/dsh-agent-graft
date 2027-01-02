# 子代理与钩子安全桥接（dsh-agent-graft）

零第三方依赖的外部 Subagent 与 Lifecycle Hooks 三级安全桥接插件：只读导入 Claude Code / Cursor / Codex / Trae 专家子代理预设，并将外部 Hooks 按风险分级编译，永不默认执行任意外部脚本。

## 信任与资源边界

| 维度 | 当前规格 |
| :--- | :--- |
| 模型工具占用 | 仅注册 **2 个只读查询工具**（`agent_graft_list_presets`、`agent_graft_list_hooks`），卸载时自动清理 |
| 运行时依赖 | 零第三方运行时依赖（内置零依赖 TOML 子集解析器） |
| Hooks 三级隔离 | L1 编译为声明式 `.dsh/rules.yaml`；L2 挂载同步 `DefendScanner`；L3 任意 Shell/HTTP 默认 `quarantined-disabled` |
| L3 放行边界 | 仅当确定性 `sha256:` 摘要加入 `approvedHookHashes` 后才转为 `approved-ask-only`，超时按整棵进程树回收 |
| 权限声明 | 仅声明 `fs:read` 与 `defend:scanner`，**零默认外网、零默认脚本执行** |

![dsh-agent-graft Subagent 与三级 Hooks 安全编译架构](docs/assets/dsh-agent-graft-flow-light.svg)

## 为什么外部 Hooks 必须分级编译

- **多源 Subagent 预设统一映射**：只读解析 `.claude/agents/*.md`、`.cursor/agents/*.md`、`.codex/agents/*.toml` 与 `.trae/agents/*`，自动把 `Bash` / `Read` / `Edit` / `Grep` / `WebFetch` 等外部工具名规范为 DSH 原生工具并识别 `readOnlyPreferred`。
- **L1 / L2 / L3 纵深编译**：声明式规则原子写入 `.dsh/rules.yaml` 交 `dsh-permission-rules` 执行；正则/关键字守卫零子进程开销挂载 `dsh-defend` 全部 6 个生命周期钩子（支持 LIFO 卸载）；任意 Shell/HTTP 钩子默认隔离锁定。

## 快速安装

### 方式一：DSH 官方市场（推荐）

在 DeepSeek Harness 打开 **Discover（插件市场）**，搜索 `dsh-agent-graft` 或 `子代理与钩子安全桥接`，点击 **Install** 并按提示重启 profile 生效。

### 方式二：CLI 命令安装

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

## 最小配置示例（`cordis.patch.yml`）

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

安装后在会话中调用 `agent_graft_list_presets` 查看已解析的子代理预设，或调用 `agent_graft_list_hooks` 查看所有 Hooks 的 L1/L2/L3 分级与 `sha256:` 摘要。

## 常用配置项

| 配置键 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `true` | 当宿主存在 `dsh-defend` 时自动注册 L2 同步 `DefendScanner` |
| `approvedHookHashes` | `[]` | 显式放行的 L3 外部 Hook `sha256:` 摘要白名单（放行后仍为 `approved-ask-only`） |

## 安全与隐私边界

- **永不默认执行外部脚本**：所有 L3 Shell / HTTP Webhook 默认处于 `quarantined-disabled` 隔离态，只有将确定性 `sha256:` 摘要显式加入 `approvedHookHashes` 后才转为 `approved-ask-only`。
- **只读发现与进程树回收**：外部 `.claude/`、`.cursor/`、`.codex/`、`.trae/` 目录严格只读；L3 沙箱超时在 Windows 下经 `taskkill /T /F` 回收整棵子进程树并按 UTF-8 字节上限截断输出。
- **最小权限边界**：仅声明 `fs:read` 与 `defend:scanner`，插件自身零外网请求；所有注册工具与 L2 `DefendScanner` 均在插件卸载时按 LIFO 自动清理。
