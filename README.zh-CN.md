# opencode-subagent-model-picker

[English](./README.md) | 简体中文

一个面向 **OpenCode Desktop (v2.5+)** 的原生桌面端插件：内置 **「强模型规划 (`planner`) + 轻量模型严格执行 (`executor`)」** 分工工作流，并支持**直接在 OpenCode 应用前端**从当前全部已连接供应商中自由选择主模型、子模型、探查模型以及任意自定义子智能体的**模型与思考强度（`variant`）**。

## 为什么做这个插件？

顶级推理模型做需求分析、架构拆解与验收非常强，但如果让它全程自己搜代码、改文件、跑构建与调试循环，Token 消耗会非常高。

本插件在 OpenCode 桌面端原生解决了这个痛点：

- **开箱即用的规划 / 执行权限隔离（零手动建文件）**：
  - **`planner`（主智能体）**：硬禁止 `edit` 和 `shell`，仅允许委派 `executor` 与 `explore`。专注拆解任务、下发含文件白名单与验收标准的结构化任务单，并审核结果。
  - **`executor`（子智能体）**：严格按任务单执行，禁止擅自重构无关代码，遇冲突立即停手上报，并如实运行验收命令。
  - **`explore` 自动跟随**：可一键让内置代码库搜索 `explore` 与 `executor` 同步使用相同模型和思考强度，防止探查时悄悄继承昂贵主模型。
- **OpenCode 桌面端原生前端交互（`./gui-experimental`）**：
  - **输入框上方胶囊**：实时显示 `主: <模型>(<档位>) · 子: <模型>(<档位>)`，点开即可切换模型或思考强度。
  - **顶部标题栏入口**：主页和任意界面均可一键直达。
  - **原生设置页（设置 → 主/子模型）**：可视化管理 `planner`、`executor`、`explore` 以及**所有其他子智能体**（包括内置 `general` 和你自定义的子智能体），配备内联思考强度下拉框。
  - **斜杠命令**：输入 `/submodel`、`/mainmodel`、`/subeffort`、`/maineffort` 直接弹出原生选择框，零 Token 消耗。
- **动态读取全部供应商与真实思考档位**：
  - 实时从 OpenCode 拉取当前所有已连接供应商的模型列表及每个模型真实支持的 `variants`（如 `none / minimal / low / medium / high / xhigh / max`），以后新增供应商或新模型无需更新插件，自动识别。
- **原生中英双语（`i18n`）**：自动跟随 OpenCode 界面语言切换。

## 环境要求

- **OpenCode Desktop `>= 2.5.0`**（基于 `./gui-experimental` 桌面插件接口）
- Node.js `>= 20`（仅二次开发构建或使用备用 CLI 脚本时需要）

## 安装方式

### 方式 1：直接克隆到 OpenCode 全局插件目录（免编译，推荐）

仓库内已包含预构建的 `dist/` 产物，克隆后重载即可直接生效：

```powershell
# Windows (PowerShell)
git clone https://github.com/guo3380487/opencode-subagent-model-picker.git `
  "$env:USERPROFILE\.config\opencode\plugins\subagent-model-picker"
opencode reload
```

```bash
# macOS / Linux
git clone https://github.com/guo3380487/opencode-subagent-model-picker.git \
  ~/.config/opencode/plugins/subagent-model-picker
opencode reload
```

随后刷新或重启一次 **OpenCode Desktop** 即可看到前端入口。

### 方式 2：通过 `opencode plugin add` 安装

```bash
opencode plugin add https://github.com/guo3380487/opencode-subagent-model-picker.git
```

### 方式 3：本地开发（软链接 / 目录联接）

```bash
git clone https://github.com/guo3380487/opencode-subagent-model-picker.git
cd opencode-subagent-model-picker
npm install
npm run build
```

将项目目录链接到 `~/.config/opencode/plugins/subagent-model-picker` 后运行 `opencode reload` 即可。

## 使用方法

1. 在 OpenCode 桌面端将当前对话智能体切换为 **`planner`**。
2. 点击输入框上方的 **主/子模型胶囊**（或标题栏「主/子模型」按钮 / 设置 →「主/子模型」/ 输入 `/submodel`）。
3. 为 **主模型 (`planner`)** 选择强规划模型（例如 `high` 思考强度），为 **子模型 (`executor`)** 选择高性价比快速模型（例如 `low` 或 `medium` 思考强度）。
4. 直接提需求：`planner` 会把大任务拆成精确任务单派给 `executor` 严格落地并验收，同时 `explore` 自动使用轻量模型探查代码。

### 自定义提示词（可选）

如果你在 `~/.config/opencode/agents/` 下自行创建了 `planner.md` 或 `executor.md`，插件**不会覆盖你的自定义提示词和权限**，只会动态应用你在前端选择的模型与思考强度。也可参考 [`templates/agents/`](./templates/agents/) 中的模板进行微调。

### 备用命令行工具（可选）

如需在终端快速查看或切换，可使用内置零依赖脚本 [`scripts/switch-models.mjs`](./scripts/switch-models.mjs)：

```bash
node scripts/switch-models.mjs --status
node scripts/switch-models.mjs --list
node scripts/switch-models.mjs -p 供应商/强模型#high -e 供应商/轻量模型#low -x same
```

## 兼容性说明

桌面端界面基于 OpenCode 2.2+ 引入的实验性接口 `./gui-experimental` 构建，未来 OpenCode 次版本/大版本升级时可能出现小幅接口变动。仓库已内置每周定时 GitHub Actions 工作流（`.github/workflows/ci.yml`），会自动基于 `@opencode/plugin@latest` 做类型与构建检查，以便第一时间发现兼容性变化。

## 开源协议

[MIT](./LICENSE)
