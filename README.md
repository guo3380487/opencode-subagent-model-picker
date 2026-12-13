# opencode-subagent-model-picker

English | [简体中文](./README.zh-CN.md)

A native **OpenCode Desktop (v2.5+)** plugin that gives you a **Planner + Strict Executor** workflow and lets you pick models **and thinking effort (`variant`)** for your primary planner, executor, explorer, and any other subagent **directly in the OpenCode frontend** across all connected providers.

## Why?

Frontier reasoning models are great at architecture, task decomposition, and code review—but running a single expensive model for every file edit, build retry, and codebase grep burns tokens fast.

This plugin solves that cleanly inside OpenCode Desktop:

- **Built-in Planner / Executor separation (zero manual setup)**:
  - **`planner` (primary)**: Hard-restricted (`edit: deny`, `shell: deny`, `subagent` restricted to `executor` & `explore`). Plans work, issues structured task specs with file allowlists and verification criteria, and reviews results.
  - **`executor` (subagent)**: Strictly follows the planner's task spec verbatim without opportunistic refactors, stops and escalates on conflicts, and reports concise verification outputs.
  - **`explore` sync**: Optionally keeps OpenCode's built-in `explore` subagent synced with `executor` (both model and thinking effort) so codebase searches never silently inherit your expensive primary model.
- **Native OpenCode Desktop GUI (`./gui-experimental`)**:
  - **Composer Pill**: Live capsule right above the chat input (`Plan: <model>(<effort>) · Exec: <model>(<effort>)`) with 1-click model & thinking-effort switching.
  - **Titlebar Button**: Quick access from any screen (including Home).
  - **Settings Page (`Settings → Subagent Models`)**: Visual selectors and inline thinking-effort dropdowns for `planner`, `executor`, `explore`, and **every other subagent** (including built-in `general` and your own custom subagents).
  - **Slash Commands**: `/submodel`, `/mainmodel`, `/subeffort`, `/maineffort` — pure UI dialogs, zero LLM tokens spent.
- **Dynamic Provider & Variant Discovery**:
  - Automatically lists all models and real reasoning variants (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, etc.) from every provider currently connected in OpenCode—no hardcoded model tables to maintain.
- **Bilingual UI**: Built-in English and Simplified Chinese (`i18n`), automatically following your OpenCode UI language.

## Requirements

- **OpenCode Desktop `>= 2.5.0`** (uses the `./gui-experimental` desktop plugin API)
- Node.js `>= 20` (only needed if building from source or running the optional CLI script)

## Installation

### Option 1: Clone directly into OpenCode's global plugins directory (zero build required)

The prebuilt `dist/` bundle is included, so you can drop the repo straight into OpenCode's plugin directory:

```bash
# macOS / Linux
git clone https://github.com/guo3380487/opencode-subagent-model-picker.git \
  ~/.config/opencode/plugins/subagent-model-picker
opencode reload
```

```powershell
# Windows (PowerShell)
git clone https://github.com/guo3380487/opencode-subagent-model-picker.git `
  "$env:USERPROFILE\.config\opencode\plugins\subagent-model-picker"
opencode reload
```

Then refresh or restart **OpenCode Desktop**.

### Option 2: Install via `opencode plugin add`

```bash
opencode plugin add https://github.com/guo3380487/opencode-subagent-model-picker.git
```

### Option 3: Local development (symlink / junction)

```bash
git clone https://github.com/guo3380487/opencode-subagent-model-picker.git
cd opencode-subagent-model-picker
npm install
npm run build
```

Then symlink (or create a Windows directory junction) to `~/.config/opencode/plugins/subagent-model-picker` and run `opencode reload`.

## Usage

1. Switch the active agent in OpenCode Desktop to **`planner`**.
2. Click the **composer pill** above the prompt box (or the **Subagent Models** button in the titlebar, or **Settings → Subagent Models**, or type `/submodel`).
3. Pick a strong model for **Planner** (e.g. with `high` thinking effort) and a fast/affordable model for **Executor** (e.g. with `low` or `medium` thinking effort).
4. Start chatting! `planner` will break tasks down and delegate edits & verification to `executor`, while `explore` automatically uses the lightweight model too.

### Customizing Prompts (Optional)

If you already define `~/.config/opencode/agents/planner.md` or `executor.md`, this plugin **never overwrites your custom prompts or permissions**—it only applies your chosen model and thinking effort. Ready-to-edit templates are also provided in [`templates/agents/`](./templates/agents/).

### Optional CLI Helper

A zero-dependency CLI helper is included in [`scripts/switch-models.mjs`](./scripts/switch-models.mjs):

```bash
node scripts/switch-models.mjs --status
node scripts/switch-models.mjs --list
node scripts/switch-models.mjs -p provider/strong-model#high -e provider/fast-model#low -x same
```

## Compatibility Note

The desktop frontend uses OpenCode's `./gui-experimental` plugin export introduced in OpenCode v2.2+. Because it carries the `-experimental` suffix, minor GUI API adjustments may occasionally be needed across future major OpenCode releases. A weekly GitHub Actions workflow checks compatibility against `@opencode/plugin@latest` automatically.

## License

[MIT](./LICENSE)
