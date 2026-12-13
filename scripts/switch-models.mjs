#!/usr/bin/env node
/**
 * Optional zero-dependency CLI helper to inspect or switch Planner / Executor / Explore
 * models and thinking effort variants via the running OpenCode server RPC.
 *
 * Works cross-platform (Windows / macOS / Linux) with Node.js >= 20.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const RPC_ID = "subagent-model-picker";

function findOpencodeCli() {
  const candidates = [
    process.env.OPENCODE_CLI,
    "opencode",
    process.env.LOCALAPPDATA
      ? path.join(
          process.env.LOCALAPPDATA,
          "Programs",
          "@opencode-aidesktop",
          "resources",
          "opencode-cli.exe"
        )
      : null,
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate !== "opencode" && !fs.existsSync(candidate)) continue;
    try {
      execFileSync(candidate, ["--version"], {
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 5000,
      });
      return candidate;
    } catch {
      // try next
    }
  }
  throw new Error(
    "Could not locate the `opencode` CLI. Ensure OpenCode is installed or set OPENCODE_CLI."
  );
}

function callRpc(cli, method, input = {}) {
  const out = execFileSync(
    cli,
    [
      "api",
      "rpc.call",
      "--param",
      `rpcID=${RPC_ID}`,
      "--param",
      `method=${method}`,
      "-d",
      JSON.stringify({ input }),
    ],
    { encoding: "utf8" }
  );
  const parsed = JSON.parse(out);
  return parsed.data ?? parsed.output ?? parsed;
}

function parseModelArg(raw) {
  if (!raw) return null;
  const hash = raw.indexOf("#");
  const base = hash >= 0 ? raw.slice(0, hash) : raw;
  const variant = hash >= 0 ? raw.slice(hash + 1).trim() || undefined : undefined;
  const slash = base.indexOf("/");
  if (slash <= 0 || slash >= base.length - 1) {
    throw new Error(`Invalid model "${raw}". Expected provider/model or provider/model#variant.`);
  }
  const providerID = base.slice(0, slash);
  const modelID = base.slice(slash + 1);
  return variant ? { providerID, modelID, variant } : { providerID, modelID };
}

function formatChoice(choice) {
  if (!choice) return "(unset)";
  return choice.variant
    ? `${choice.providerID}/${choice.modelID}#${choice.variant}`
    : `${choice.providerID}/${choice.modelID}`;
}

function printHelp() {
  console.log(`
OpenCode Subagent Model Picker CLI (optional companion to Desktop GUI)

Usage:
  node scripts/switch-models.mjs --status
  node scripts/switch-models.mjs --list [keyword]
  node scripts/switch-models.mjs -p <provider/model[#variant]> -e <provider/model[#variant]> [-x <model|same|keep>]

Options:
  --status                          Show current planner / executor / explore / subagent models
  --list [keyword]                  List all connected providers, models, and available variants
  -p, --planner <spec>              Set planner model (optional #variant, e.g. openai/gpt-5#high)
  -e, --executor <spec>             Set executor model (optional #variant, e.g. anthropic/claude-haiku#low)
  -x, --explore <spec|same|keep>    Set explore model (same = follow executor, keep = unchanged)
  -h, --help                        Show help
`);
}

function main() {
  const argv = process.argv.slice(2);
  let status = false;
  let list = false;
  let listFilter = "";
  let planner = null;
  let executor = null;
  let explore = null;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") {
      printHelp();
      return;
    } else if (a === "--status") {
      status = true;
    } else if (a === "--list") {
      list = true;
      if (argv[i + 1] && !argv[i + 1].startsWith("-")) listFilter = argv[++i];
    } else if (a === "-p" || a === "--planner") {
      planner = argv[++i];
    } else if (a === "-e" || a === "--executor") {
      executor = argv[++i];
    } else if (a === "-x" || a === "--explore") {
      explore = argv[++i];
    } else {
      throw new Error(`Unknown flag: ${a}`);
    }
  }

  const cli = findOpencodeCli();

  if (list) {
    const state = callRpc(cli, "getState", {});
    for (const p of state.providers) {
      const models = listFilter
        ? p.models.filter(
            (m) =>
              m.fullID.toLowerCase().includes(listFilter.toLowerCase()) ||
              m.name.toLowerCase().includes(listFilter.toLowerCase()) ||
              p.name.toLowerCase().includes(listFilter.toLowerCase())
          )
        : p.models;
      if (models.length === 0) continue;
      console.log(`\n${p.name} (${p.id}):`);
      for (const m of models) {
        const variants = m.variants.length > 0 ? ` [${m.variants.join(", ")}]` : "";
        console.log(`  - ${m.fullID}${variants}`);
      }
    }
    return;
  }

  if (status || (!planner && !executor && !explore)) {
    const state = callRpc(cli, "getState", {});
    console.log(`planner  : ${formatChoice(state.planner)}`);
    console.log(`executor : ${formatChoice(state.executor)}`);
    console.log(
      `explore  : ${formatChoice(state.explore)}${state.exploreFollowsExecutor ? " (follows executor)" : ""}`
    );
    if (state.extraSubagents?.length) {
      for (const sub of state.extraSubagents) {
        console.log(`${sub.id.padEnd(9)}: ${formatChoice(sub.model)}`);
      }
    }
    return;
  }

  const patch = {};
  if (planner) patch.planner = parseModelArg(planner);
  if (executor) patch.executor = parseModelArg(executor);
  if (explore === "same") {
    patch.exploreFollowsExecutor = true;
  } else if (explore && explore !== "keep") {
    patch.exploreFollowsExecutor = false;
    patch.explore = parseModelArg(explore);
  }

  const next = callRpc(cli, "setModels", patch);
  console.log("Updated:");
  console.log(`  planner  : ${formatChoice(next.planner)}`);
  console.log(`  executor : ${formatChoice(next.executor)}`);
  console.log(
    `  explore  : ${formatChoice(next.explore)}${next.exploreFollowsExecutor ? " (follows executor)" : ""}`
  );
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
