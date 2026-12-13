import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Plugin } from "@opencode/plugin";
import { BUILTIN_EXECUTOR_SPEC, BUILTIN_PLANNER_SPEC } from "./agents.js";
import { PLUGIN_ID, SubagentModelRpc, } from "./rpc.js";
const STORAGE_KEY = "models";
function normalizeChoice(value) {
    if (!value || typeof value !== "object")
        return null;
    const v = value;
    if (typeof v.providerID !== "string" ||
        v.providerID.length === 0 ||
        typeof v.modelID !== "string" ||
        v.modelID.length === 0) {
        return null;
    }
    const variant = typeof v.variant === "string" && v.variant.trim().length > 0
        ? v.variant.trim()
        : undefined;
    return variant
        ? { providerID: v.providerID, modelID: v.modelID, variant }
        : { providerID: v.providerID, modelID: v.modelID };
}
function decodeStoredPrefs(raw) {
    if (!raw || typeof raw !== "object")
        return null;
    const obj = raw;
    const extraOverrides = {};
    if (obj.extraOverrides && typeof obj.extraOverrides === "object") {
        for (const [id, val] of Object.entries(obj.extraOverrides)) {
            const normalized = normalizeChoice(val);
            if (id && normalized) {
                extraOverrides[id] = normalized;
            }
        }
    }
    return {
        planner: normalizeChoice(obj.planner),
        executor: normalizeChoice(obj.executor),
        explore: normalizeChoice(obj.explore),
        exploreFollowsExecutor: typeof obj.exploreFollowsExecutor === "boolean"
            ? obj.exploreFollowsExecutor
            : true,
        extraOverrides,
    };
}
function encodeChoice(choice) {
    if (!choice)
        return null;
    const out = {
        providerID: choice.providerID,
        modelID: choice.modelID,
    };
    if (choice.variant)
        out.variant = choice.variant;
    return out;
}
function encodeStoredPrefs(prefs) {
    const extraOverrides = {};
    for (const [id, val] of Object.entries(prefs.extraOverrides)) {
        const encoded = encodeChoice(val);
        if (encoded)
            extraOverrides[id] = encoded;
    }
    return {
        planner: encodeChoice(prefs.planner),
        executor: encodeChoice(prefs.executor),
        explore: encodeChoice(prefs.explore),
        exploreFollowsExecutor: prefs.exploreFollowsExecutor,
        extraOverrides,
    };
}
function getConfigDir() {
    return (process.env.OPENCODE_CONFIG_DIR ||
        path.join(os.homedir(), ".config", "opencode"));
}
function atomicWriteText(filePath, content) {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, content, "utf8");
    fs.renameSync(tmp, filePath);
}
function syncAgentMarkdownBestEffort(agentFile, choice) {
    if (!choice)
        return;
    try {
        const filePath = path.join(getConfigDir(), "agents", agentFile);
        if (!fs.existsSync(filePath))
            return;
        const text = fs.readFileSync(filePath, "utf8");
        const match = text.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)/);
        if (!match)
            return;
        const [, open, body, close] = match;
        const eol = text.includes("\r\n") ? "\r\n" : "\n";
        const full = `${choice.providerID}/${choice.modelID}`;
        let updatedBody = /^\s*model:\s*.*$/m.test(body)
            ? body.replace(/^(\s*model:\s*).*$/m, `$1${full}`)
            : `${body}${eol}model: ${full}`;
        if (choice.variant) {
            if (/^\s*variant:\s*.*$/m.test(updatedBody)) {
                updatedBody = updatedBody.replace(/^(\s*variant:\s*).*$/m, `$1${choice.variant}`);
            }
            else {
                updatedBody = updatedBody.replace(/^(\s*model:\s*.*)$/m, `$1${eol}variant: ${choice.variant}`);
            }
        }
        else {
            updatedBody = updatedBody
                .replace(/^\s*variant:\s*.*(?:\r?\n)?/m, "")
                .replace(/\r?\n$/, "");
        }
        const updated = `${open}${updatedBody}${close}${text.slice(match[0].length)}`;
        if (updated === text)
            return;
        atomicWriteText(filePath, updated);
    }
    catch {
        // Best-effort sync only
    }
}
function stripJsonc(text) {
    let out = "";
    let inString = false;
    let escape = false;
    let i = 0;
    while (i < text.length) {
        const ch = text[i];
        const next = text[i + 1];
        if (inString) {
            out += ch;
            if (escape)
                escape = false;
            else if (ch === "\\")
                escape = true;
            else if (ch === '"')
                inString = false;
            i++;
            continue;
        }
        if (ch === '"') {
            inString = true;
            out += ch;
            i++;
            continue;
        }
        if (ch === "/" && next === "/") {
            i += 2;
            while (i < text.length && text[i] !== "\n" && text[i] !== "\r")
                i++;
            continue;
        }
        if (ch === "/" && next === "*") {
            i += 2;
            while (i + 1 < text.length && !(text[i] === "*" && text[i + 1] === "/"))
                i++;
            i += 2;
            continue;
        }
        out += ch;
        i++;
    }
    return out.replace(/,\s*([}\]])/g, "$1");
}
function scanJsonObject(text, openBraceIdx) {
    const props = new Map();
    let i = openBraceIdx + 1;
    const len = text.length;
    const skipWsAndComments = () => {
        while (i < len) {
            const ch = text[i];
            if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
                i++;
            }
            else if (ch === "/" && text[i + 1] === "/") {
                i += 2;
                while (i < len && text[i] !== "\n" && text[i] !== "\r")
                    i++;
            }
            else if (ch === "/" && text[i + 1] === "*") {
                i += 2;
                while (i + 1 < len && !(text[i] === "*" && text[i + 1] === "/"))
                    i++;
                i += 2;
            }
            else {
                break;
            }
        }
    };
    const skipString = () => {
        const start = i;
        i++;
        while (i < len) {
            if (text[i] === "\\")
                i += 2;
            else if (text[i] === '"') {
                i++;
                return { start, end: i, value: JSON.parse(text.slice(start, i)) };
            }
            else
                i++;
        }
        throw new Error("Unterminated string");
    };
    const skipValue = () => {
        skipWsAndComments();
        const start = i;
        const ch = text[i];
        if (ch === '"')
            return skipString();
        if (ch === "{" || ch === "[") {
            const open = ch;
            const close = ch === "{" ? "}" : "]";
            let depth = 0;
            while (i < len) {
                const c = text[i];
                if (c === '"') {
                    skipString();
                    continue;
                }
                if (c === "/" && text[i + 1] === "/") {
                    i += 2;
                    while (i < len && text[i] !== "\n" && text[i] !== "\r")
                        i++;
                    continue;
                }
                if (c === "/" && text[i + 1] === "*") {
                    i += 2;
                    while (i + 1 < len && !(text[i] === "*" && text[i + 1] === "/"))
                        i++;
                    i += 2;
                    continue;
                }
                if (c === open)
                    depth++;
                else if (c === close) {
                    depth--;
                    if (depth === 0) {
                        i++;
                        return { start, end: i };
                    }
                }
                i++;
            }
            throw new Error("Unterminated block");
        }
        while (i < len && !/[\s,}\]]/.test(text[i]))
            i++;
        return { start, end: i };
    };
    let lastPropEnd = openBraceIdx + 1;
    while (i < len) {
        skipWsAndComments();
        if (text[i] === "}")
            return { props, closeIdx: i, lastPropEnd };
        if (text[i] === ",") {
            i++;
            continue;
        }
        if (text[i] !== '"')
            throw new Error("Expected property name");
        const keyTok = skipString();
        skipWsAndComments();
        if (text[i] !== ":")
            throw new Error("Expected colon");
        i++;
        const valTok = skipValue();
        props.set(keyTok.value, {
            keyStart: keyTok.start,
            keyEnd: keyTok.end,
            valStart: valTok.start,
            valEnd: valTok.end,
        });
        lastPropEnd = valTok.end;
    }
    throw new Error("Unterminated object");
}
function patchExploreInJsonc(text, exploreModel, exploreVariant) {
    const hasBom = text.startsWith("\uFEFF");
    const body = hasBom ? text.slice(1) : text;
    const eol = body.includes("\r\n") ? "\r\n" : "\n";
    const firstBrace = body.indexOf("{");
    if (firstBrace === -1)
        return text;
    const root = scanJsonObject(body, firstBrace);
    const agentKey = root.props.has("agent")
        ? "agent"
        : root.props.has("agents")
            ? "agents"
            : null;
    const renderExploreBody = () => {
        const lines = [`      "model": ${JSON.stringify(exploreModel)}`];
        if (exploreVariant) {
            lines[0] += ",";
            lines.push(`      "variant": ${JSON.stringify(exploreVariant)}`);
        }
        return `{${eol}${lines.join(eol)}${eol}    }`;
    };
    let patched;
    if (agentKey) {
        const agentProp = root.props.get(agentKey);
        const agentObj = scanJsonObject(body, agentProp.valStart);
        if (agentObj.props.has("explore")) {
            const exploreProp = agentObj.props.get("explore");
            const existingExplore = JSON.parse(stripJsonc(body.slice(exploreProp.valStart, exploreProp.valEnd)));
            const nextExplore = {
                ...existingExplore,
                model: exploreModel,
            };
            if (exploreVariant) {
                nextExplore.variant = exploreVariant;
            }
            else {
                delete nextExplore.variant;
            }
            const formatted = JSON.stringify(nextExplore, null, 2).replace(/\n/g, `${eol}    `);
            patched =
                body.slice(0, exploreProp.valStart) +
                    formatted +
                    body.slice(exploreProp.valEnd);
        }
        else {
            const hasProps = agentObj.props.size > 0;
            const insertPos = hasProps ? agentObj.lastPropEnd : agentProp.valStart + 1;
            const block = `"explore": ${renderExploreBody()}`;
            const snippet = hasProps ? `,${eol}    ${block}` : `${eol}    ${block}${eol}  `;
            patched = body.slice(0, insertPos) + snippet + body.slice(insertPos);
        }
    }
    else {
        const hasProps = root.props.size > 0;
        const insertPos = hasProps ? root.lastPropEnd : firstBrace + 1;
        const block = [`"agent": {`, `    "explore": ${renderExploreBody()}`, `  }`].join(eol);
        const snippet = hasProps ? `,${eol}  ${block}` : `${eol}  ${block}${eol}`;
        patched = body.slice(0, insertPos) + snippet + body.slice(insertPos);
    }
    const parsed = JSON.parse(stripJsonc(patched));
    const exploreNode = parsed?.agent?.explore ?? parsed?.agents?.explore;
    if (exploreNode?.model !== exploreModel ||
        (exploreNode?.variant ?? undefined) !== (exploreVariant ?? undefined)) {
        return text;
    }
    return (hasBom ? "\uFEFF" : "") + patched;
}
function syncExploreConfigBestEffort(choice) {
    if (!choice)
        return;
    const full = `${choice.providerID}/${choice.modelID}`;
    const dir = getConfigDir();
    for (const name of ["opencode.json", "opencode.jsonc"]) {
        try {
            const filePath = path.join(dir, name);
            if (!fs.existsSync(filePath))
                continue;
            const original = fs.readFileSync(filePath, "utf8");
            const updated = patchExploreInJsonc(original, full, choice.variant);
            if (updated !== original) {
                atomicWriteText(filePath, updated);
            }
        }
        catch {
            // Best-effort sync; never corrupt config files
        }
    }
}
function toAgentModelRef(choice) {
    return choice.variant
        ? {
            providerID: choice.providerID,
            id: choice.modelID,
            variant: choice.variant,
        }
        : {
            providerID: choice.providerID,
            id: choice.modelID,
        };
}
export default Plugin.define({
    id: PLUGIN_ID,
    async setup(context) {
        let prefs = decodeStoredPrefs(await context.storage.get(STORAGE_KEY)) ?? {
            planner: null,
            executor: null,
            explore: null,
            exploreFollowsExecutor: true,
            extraOverrides: {},
        };
        const resolveEffectiveExplore = () => prefs.exploreFollowsExecutor ? prefs.executor : prefs.explore;
        let agentReg = null;
        const installAgentTransform = async () => {
            if (agentReg) {
                await agentReg.dispose();
                agentReg = null;
            }
            agentReg = await context.agent.transform((editor) => {
                // Auto-register built-in planner & executor if the user has not defined custom ones
                if (!editor.get(BUILTIN_PLANNER_SPEC.id)) {
                    editor.update(BUILTIN_PLANNER_SPEC.id, (agent) => {
                        agent.name = BUILTIN_PLANNER_SPEC.name;
                        agent.mode = BUILTIN_PLANNER_SPEC.mode;
                        agent.description = BUILTIN_PLANNER_SPEC.description;
                        agent.system = BUILTIN_PLANNER_SPEC.system;
                        agent.permissions = [
                            ...agent.permissions,
                            ...BUILTIN_PLANNER_SPEC.permissions,
                        ];
                    });
                }
                if (!editor.get(BUILTIN_EXECUTOR_SPEC.id)) {
                    editor.update(BUILTIN_EXECUTOR_SPEC.id, (agent) => {
                        agent.name = BUILTIN_EXECUTOR_SPEC.name;
                        agent.mode = BUILTIN_EXECUTOR_SPEC.mode;
                        agent.description = BUILTIN_EXECUTOR_SPEC.description;
                        agent.system = BUILTIN_EXECUTOR_SPEC.system;
                        agent.permissions = [
                            ...agent.permissions,
                            ...BUILTIN_EXECUTOR_SPEC.permissions,
                        ];
                    });
                }
                if (prefs.planner) {
                    editor.update("planner", (agent) => {
                        agent.model = toAgentModelRef(prefs.planner);
                    });
                }
                if (prefs.executor) {
                    editor.update("executor", (agent) => {
                        agent.model = toAgentModelRef(prefs.executor);
                    });
                }
                const effectiveExplore = resolveEffectiveExplore();
                if (effectiveExplore && editor.get("explore")) {
                    editor.update("explore", (agent) => {
                        agent.model = toAgentModelRef(effectiveExplore);
                    });
                }
                for (const [id, choice] of Object.entries(prefs.extraOverrides)) {
                    if (id === "planner" || id === "executor" || id === "explore")
                        continue;
                    if (editor.get(id)) {
                        editor.update(id, (agent) => {
                            agent.model = toAgentModelRef(choice);
                        });
                    }
                }
            });
        };
        await installAgentTransform();
        async function buildState() {
            const [providersRes, modelsRes, agentsRes] = await Promise.all([
                context.provider.list(),
                context.model.list(),
                context.agent.list(),
            ]);
            const providerNameById = new Map();
            const disabledProviders = new Set();
            for (const p of providersRes.data) {
                providerNameById.set(p.id, p.name || p.id);
                if (p.activation === "disabled") {
                    disabledProviders.add(p.id);
                }
            }
            const grouped = new Map();
            const seenModels = new Set();
            for (const m of modelsRes.data) {
                if (m.enabled === false)
                    continue;
                if (m.type && m.type !== "chat")
                    continue;
                if (disabledProviders.has(m.providerID))
                    continue;
                const modelID = m.id || m.modelID;
                if (!modelID)
                    continue;
                const fullID = `${m.providerID}/${modelID}`;
                if (seenModels.has(fullID))
                    continue;
                seenModels.add(fullID);
                const variants = Array.isArray(m.variants)
                    ? m.variants
                        .map((v) => (v && typeof v.id === "string" ? v.id : ""))
                        .filter(Boolean)
                    : [];
                let group = grouped.get(m.providerID);
                if (!group) {
                    group = {
                        id: m.providerID,
                        name: providerNameById.get(m.providerID) || m.providerID,
                        models: [],
                    };
                    grouped.set(m.providerID, group);
                }
                group.models.push({
                    id: modelID,
                    name: m.name || modelID,
                    providerID: m.providerID,
                    fullID,
                    variants,
                });
            }
            const providers = Array.from(grouped.values())
                .map((g) => ({
                ...g,
                models: g.models.sort((a, b) => a.name.localeCompare(b.name)),
            }))
                .sort((a, b) => {
                if (a.id === "opencode" && b.id !== "opencode")
                    return 1;
                if (b.id === "opencode" && a.id !== "opencode")
                    return -1;
                return a.name.localeCompare(b.name);
            });
            const agentMap = new Map(agentsRes.data.map((a) => [a.id, a]));
            const agentChoice = (id) => {
                const model = agentMap.get(id)?.model;
                if (!model)
                    return null;
                const variant = typeof model.variant === "string" && model.variant.length > 0
                    ? model.variant
                    : undefined;
                return variant
                    ? { providerID: String(model.providerID), modelID: String(model.id), variant }
                    : { providerID: String(model.providerID), modelID: String(model.id) };
            };
            const planner = prefs.planner ?? agentChoice("planner");
            const executor = prefs.executor ?? agentChoice("executor");
            const explore = (prefs.exploreFollowsExecutor ? executor : prefs.explore) ??
                agentChoice("explore");
            const extraSubagents = [];
            for (const a of agentsRes.data) {
                const id = String(a.id);
                if (a.hidden)
                    continue;
                if (a.mode !== "subagent")
                    continue;
                if (id === "executor" || id === "explore")
                    continue;
                extraSubagents.push({
                    id,
                    name: a.name || id,
                    description: a.description || "",
                    model: prefs.extraOverrides[id] ?? agentChoice(id),
                });
            }
            extraSubagents.sort((a, b) => a.name.localeCompare(b.name));
            return {
                planner,
                executor,
                explore,
                exploreFollowsExecutor: prefs.exploreFollowsExecutor,
                extraSubagents,
                providers,
            };
        }
        const rpcReg = await context.rpc.register(SubagentModelRpc, {
            getState: async () => buildState(),
            setModels: async (input) => {
                if (!prefs.planner || !prefs.executor) {
                    const current = await buildState();
                    if (!prefs.planner && current.planner)
                        prefs.planner = current.planner;
                    if (!prefs.executor && current.executor)
                        prefs.executor = current.executor;
                    if (!prefs.explore && current.explore)
                        prefs.explore = current.explore;
                }
                if (input.planner !== undefined) {
                    prefs.planner = normalizeChoice(input.planner);
                }
                if (input.executor !== undefined) {
                    prefs.executor = normalizeChoice(input.executor);
                }
                if (input.exploreFollowsExecutor !== undefined) {
                    prefs.exploreFollowsExecutor = input.exploreFollowsExecutor;
                }
                if (input.explore !== undefined) {
                    prefs.explore = normalizeChoice(input.explore);
                }
                if (input.agentOverride !== undefined) {
                    const { id, model } = input.agentOverride;
                    if (id && id !== "planner" && id !== "executor" && id !== "explore") {
                        const normalized = normalizeChoice(model);
                        if (normalized) {
                            prefs.extraOverrides[id] = normalized;
                        }
                        else {
                            delete prefs.extraOverrides[id];
                        }
                    }
                }
                await context.storage.set(STORAGE_KEY, encodeStoredPrefs(prefs));
                syncAgentMarkdownBestEffort("planner.md", prefs.planner);
                syncAgentMarkdownBestEffort("executor.md", prefs.executor);
                syncExploreConfigBestEffort(resolveEffectiveExplore());
                await installAgentTransform();
                await context.agent.reload();
                const nextState = await buildState();
                await rpcReg.events.emit("changed", {
                    planner: nextState.planner,
                    executor: nextState.executor,
                    explore: nextState.explore,
                    exploreFollowsExecutor: nextState.exploreFollowsExecutor,
                    extraSubagents: nextState.extraSubagents,
                });
                return nextState;
            },
        });
        return async () => {
            await rpcReg.dispose();
            if (agentReg)
                await agentReg.dispose();
        };
    },
});
