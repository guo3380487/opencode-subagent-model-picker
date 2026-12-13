import { For, Show, createEffect, createSignal, onCleanup } from "solid-js";
import {
  Command,
  ComposerPill,
  Plugin,
  SettingsPage,
  TitlebarItem,
  type SelectOption,
  type SessionScreen,
  type UiSelectOption,
} from "@opencode/plugin/gui";
import { i18n } from "./i18n.js";
import {
  SubagentModelRpc,
  type ExtraSubagentItem,
  type ModelChoice,
  type SetModelsInput,
  type StateOutput,
} from "./rpc.js";

const SETTINGS_ID = "subagent-models";
const FOLLOW_EXECUTOR_VALUE = "__FOLLOW_EXECUTOR__";
const RESET_INHERIT_VALUE = "__RESET_INHERIT__";
const DEFAULT_VARIANT_VALUE = "__DEFAULT_VARIANT__";

type CoreRole = "planner" | "executor" | "explore";

const KNOWN_EFFORTS = new Set([
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

function parseFull(value: string): { providerID: string; modelID: string } | null {
  const slash = value.indexOf("/");
  if (slash <= 0 || slash >= value.length - 1) return null;
  return {
    providerID: value.slice(0, slash),
    modelID: value.slice(slash + 1),
  };
}

function getVariantsForChoice(
  s: StateOutput | null,
  choice: ModelChoice | null | undefined
): readonly string[] {
  if (!s || !choice) return [];
  const provider = s.providers.find((p) => p.id === choice.providerID);
  const model = provider?.models.find((m) => m.id === choice.modelID);
  return model?.variants ?? [];
}

function choiceKey(
  choice:
    | { providerID: string; modelID: string; variant?: string }
    | null
    | undefined
): string {
  if (!choice) return "";
  return `${choice.providerID}/${choice.modelID}#${choice.variant ?? ""}`;
}

export default Plugin.define({
  i18n,
  setup(ctx) {
    const [state, setState] = createSignal<StateOutput | null>(null);
    const [loading, setLoading] = createSignal(false);
    const [saving, setSaving] = createSignal(false);

    let pendingPlannerSync: ModelChoice | null = null;
    let syncingFromPluginUntil = 0;
    let lastVisit: object | undefined;
    let lastOnPlanner = false;
    let lastObservedComposerKey = "";
    let composerSyncTimer: ReturnType<typeof setTimeout> | undefined;

    const isPlannerSession = (session: { id: string; server: { data: { session: { get(id: string): { agent?: string } | undefined } } } } | undefined): boolean => {
      if (!session) return false;
      try {
        return session.server.data.session.get(session.id)?.agent === "planner";
      } catch {
        return false;
      }
    };

    const applyChoiceToComposer = (screen: SessionScreen, choice: ModelChoice) => {
      syncingFromPluginUntil = Date.now() + 800;
      lastObservedComposerKey = choiceKey(choice);
      screen.composer.setModel({
        providerID: choice.providerID,
        modelID: choice.modelID,
      });
      screen.composer.setVariant(choice.variant);
    };

    const syncPlannerToOpenSessions = async (
      choice: ModelChoice,
      preferredScreen?: SessionScreen
    ) => {
      const currentSession = ctx.sessions.current();
      const targetScreen = preferredScreen ?? ctx.screen.current();
      let syncedActiveScreen = false;

      if (targetScreen && (!currentSession || isPlannerSession(currentSession))) {
        applyChoiceToComposer(targetScreen, choice);
        syncedActiveScreen = true;
      }

      if (!syncedActiveScreen) {
        pendingPlannerSync = choice;
      } else {
        pendingPlannerSync = null;
      }

      const modelPayload = choice.variant
        ? {
            providerID: choice.providerID,
            id: choice.modelID,
            variant: choice.variant,
          }
        : {
            providerID: choice.providerID,
            id: choice.modelID,
          };

      const openSessions = ctx.sessions.list();
      await Promise.allSettled(
        openSessions
          .filter((s) => isPlannerSession(s))
          .map((s) =>
            s.server.client.session.switchModel(
              { sessionID: s.id, model: modelPayload },
              { signal: ctx.signal }
            )
          )
      );
    };

    const formatEffort = (variant?: string): string => {
      if (!variant) return ctx.t("default");
      return KNOWN_EFFORTS.has(variant) ? ctx.t(`effort.${variant}`) : variant;
    };

    const formatFull = (
      choice: ModelChoice | null | undefined,
      fallbackKey: "unset" | "inherit" = "unset"
    ): string => {
      if (!choice) return ctx.t(fallbackKey);
      return choice.variant
        ? `${choice.providerID}/${choice.modelID} [${choice.variant}]`
        : `${choice.providerID}/${choice.modelID}`;
    };

    const formatModelOnly = (
      choice: ModelChoice | null | undefined,
      fallbackKey: "unset" | "inherit" = "unset"
    ): string =>
      choice ? `${choice.providerID}/${choice.modelID}` : ctx.t(fallbackKey);

    const formatShort = (choice: ModelChoice | null | undefined): string => {
      if (!choice) return ctx.t("unset");
      return choice.variant ? `${choice.modelID}(${choice.variant})` : choice.modelID;
    };

    const buildEffortSelectOptions = (
      variants: readonly string[]
    ): UiSelectOption<string>[] => [
      { value: DEFAULT_VARIANT_VALUE, label: ctx.t("default.full") },
      ...variants.map((v) => ({ value: v, label: formatEffort(v) })),
    ];

    const refresh = async (silent = true): Promise<StateOutput | null> => {
      setLoading(true);
      try {
        const location = ctx.sessions.current()?.location;
        const next = await ctx.client.rpc(SubagentModelRpc).getState(
          {},
          { signal: ctx.signal, location }
        );
        if (ctx.signal.aborted) return null;
        setState(next);
        return next;
      } catch (err) {
        if (!silent && !ctx.signal.aborted) {
          ctx.toast.show({
            title: ctx.t("toast.loadError"),
            description: err instanceof Error ? err.message : String(err),
            variant: "error",
          });
        }
        return null;
      } finally {
        if (!ctx.signal.aborted) setLoading(false);
      }
    };

    const applyUpdate = async (
      patch: SetModelsInput,
      toastTitle?: string,
      syncComposerScreen?: SessionScreen
    ) => {
      setSaving(true);
      try {
        const location = ctx.sessions.current()?.location;
        const next = await ctx.client.rpc(SubagentModelRpc).setModels(patch, {
          signal: ctx.signal,
          location,
        });
        if (ctx.signal.aborted) return;
        setState(next);

        if (patch.planner && next.planner) {
          await syncPlannerToOpenSessions(next.planner, syncComposerScreen);
        }

        if (!toastTitle) return;

        let desc: string;
        if (patch.planner) {
          desc = ctx.t("toast.descPlanner", { model: formatFull(next.planner) });
        } else if (patch.executor) {
          desc = next.exploreFollowsExecutor
            ? ctx.t("toast.descExecutorSynced", {
                model: formatFull(next.executor),
              })
            : ctx.t("toast.descExecutor", { model: formatFull(next.executor) });
        } else if (patch.agentOverride) {
          const updated = next.extraSubagents.find(
            (a) => a.id === patch.agentOverride?.id
          );
          desc = ctx.t("toast.descAgent", {
            id: patch.agentOverride.id,
            model: formatFull(updated?.model, "inherit"),
          });
        } else if (next.exploreFollowsExecutor) {
          desc = ctx.t("toast.descExploreFollow", {
            model: formatFull(next.explore),
          });
        } else {
          desc = ctx.t("toast.descExplore", { model: formatFull(next.explore) });
        }

        ctx.toast.show({
          title: toastTitle,
          description: desc,
          variant: "success",
        });
      } catch (err) {
        if (!ctx.signal.aborted) {
          ctx.toast.show({
            title: ctx.t("toast.saveError"),
            description: err instanceof Error ? err.message : String(err),
            variant: "error",
          });
        }
      } finally {
        if (!ctx.signal.aborted) setSaving(false);
      }
    };

    const setCoreVariant = async (
      role: CoreRole,
      variant: string | undefined,
      screen?: SessionScreen
    ) => {
      const latest = state() ?? (await refresh(false));
      if (!latest || ctx.signal.aborted) return;

      const base =
        role === "planner"
          ? latest.planner
          : role === "executor"
            ? latest.executor
            : latest.explore;

      if (!base) {
        ctx.toast.show({
          title: ctx.t("toast.selectModelFirst"),
          description: ctx.t("toast.selectModelFirstDesc", { role }),
          variant: "error",
        });
        return;
      }

      const nextChoice: ModelChoice = variant
        ? { providerID: base.providerID, modelID: base.modelID, variant }
        : { providerID: base.providerID, modelID: base.modelID };

      if (role === "planner") {
        await applyUpdate(
          { planner: nextChoice },
          ctx.t("toast.updatedPlannerEffort"),
          screen
        );
      } else if (role === "executor") {
        await applyUpdate(
          { executor: nextChoice },
          ctx.t("toast.updatedExecutorEffort")
        );
      } else {
        await applyUpdate(
          { explore: nextChoice, exploreFollowsExecutor: false },
          ctx.t("toast.updatedExploreEffort")
        );
      }
    };

    const setExtraAgentVariant = async (
      agent: ExtraSubagentItem,
      variant: string | undefined
    ) => {
      if (!agent.model) {
        ctx.toast.show({
          title: ctx.t("toast.selectModelFirst"),
          description: ctx.t("toast.selectModelFirstDesc", { role: agent.id }),
          variant: "error",
        });
        return;
      }
      const nextChoice: ModelChoice = variant
        ? {
            providerID: agent.model.providerID,
            modelID: agent.model.modelID,
            variant,
          }
        : { providerID: agent.model.providerID, modelID: agent.model.modelID };

      await applyUpdate(
        { agentOverride: { id: agent.id, model: nextChoice } },
        ctx.t("toast.updatedAgentEffort")
      );
    };

    const pickVariantForCore = async (role: CoreRole, screen?: SessionScreen) => {
      const latest = (await refresh(false)) ?? state();
      if (!latest || ctx.signal.aborted) return;

      const currentChoice =
        role === "planner"
          ? latest.planner
          : role === "executor"
            ? latest.executor
            : latest.explore;

      if (!currentChoice) {
        ctx.toast.show({
          title: ctx.t("toast.selectModelFirst"),
          description: ctx.t("toast.selectModelFirstDesc", { role }),
          variant: "error",
        });
        return;
      }

      const variants = getVariantsForChoice(latest, currentChoice);
      if (variants.length === 0) {
        ctx.toast.show({
          title: ctx.t("toast.noVariants"),
          description: ctx.t("toast.noVariantsDesc", {
            model: formatModelOnly(currentChoice),
          }),
        });
        return;
      }

      const options: SelectOption<string>[] = [
        {
          title: ctx.t("default.full"),
          value: DEFAULT_VARIANT_VALUE,
          description: ctx.t("default.desc"),
          group: ctx.t("group.effort"),
        },
        ...variants.map((v) => ({
          title: formatEffort(v),
          value: v,
          description: `variant: ${v}`,
          group: ctx.t("group.effort"),
        })),
      ];

      const picked = await ctx.dialogs.select({
        title: ctx.t("dialog.pickEffortTitle", { model: currentChoice.modelID }),
        placeholder: ctx.t("dialog.pickEffortPlaceholder"),
        options,
        current: currentChoice.variant ?? DEFAULT_VARIANT_VALUE,
      });

      if (!picked || ctx.signal.aborted) return;
      await setCoreVariant(
        role,
        picked === DEFAULT_VARIANT_VALUE ? undefined : picked,
        screen
      );
    };

    const buildProviderModelOptions = (
      latest: StateOutput
    ): SelectOption<string>[] => {
      const options: SelectOption<string>[] = [];
      for (const provider of latest.providers) {
        const groupLabel =
          provider.name && provider.name !== provider.id
            ? `${provider.name} (${provider.id})`
            : provider.id;
        for (const model of provider.models) {
          const variantHint =
            model.variants.length > 0
              ? ctx.t("settings.variantHint", {
                  levels: model.variants.join("/"),
                })
              : "";
          options.push({
            title: model.name,
            value: model.fullID,
            description: `${model.fullID}${variantHint}`,
            group: groupLabel,
          });
        }
      }
      return options;
    };

    const pickModelForCore = async (role: CoreRole, screen?: SessionScreen) => {
      const latest = (await refresh(false)) ?? state();
      if (!latest || ctx.signal.aborted) return;

      const options: SelectOption<string>[] = [];

      if (role === "explore") {
        options.push({
          title: ctx.t("follow.option"),
          value: FOLLOW_EXECUTOR_VALUE,
          description: ctx.t("follow.desc", {
            model: formatFull(latest.executor),
          }),
          group: ctx.t("group.quick"),
        });
      }

      options.push(...buildProviderModelOptions(latest));

      if (options.length === 0) {
        ctx.toast.show({
          title: ctx.t("toast.noModels"),
          description: ctx.t("toast.noModelsDesc"),
          variant: "error",
        });
        return;
      }

      const roleTitle: Record<CoreRole, string> = {
        planner: ctx.t("dialog.rolePlanner"),
        executor: ctx.t("dialog.roleExecutor"),
        explore: ctx.t("dialog.roleExplore"),
      };

      const prevChoice =
        role === "planner"
          ? latest.planner
          : role === "executor"
            ? latest.executor
            : latest.explore;

      const currentValue =
        role === "explore" && latest.exploreFollowsExecutor
          ? FOLLOW_EXECUTOR_VALUE
          : prevChoice
            ? `${prevChoice.providerID}/${prevChoice.modelID}`
            : undefined;

      const picked = await ctx.dialogs.select({
        title: roleTitle[role],
        placeholder: ctx.t("dialog.pickModelPlaceholder", {
          count: latest.providers.length,
        }),
        options,
        current: currentValue,
      });

      if (!picked || ctx.signal.aborted) return;

      if (role === "explore" && picked === FOLLOW_EXECUTOR_VALUE) {
        await applyUpdate(
          { exploreFollowsExecutor: true },
          ctx.t("toast.updatedExplore")
        );
        return;
      }

      const parsed = parseFull(picked);
      if (!parsed) return;

      const newModelVariants = getVariantsForChoice(latest, parsed);
      const preservedVariant =
        prevChoice?.variant && newModelVariants.includes(prevChoice.variant)
          ? prevChoice.variant
          : undefined;

      const choice: ModelChoice = preservedVariant
        ? { ...parsed, variant: preservedVariant }
        : parsed;

      if (role === "planner") {
        await applyUpdate(
          { planner: choice },
          ctx.t("toast.updatedPlanner"),
          screen
        );
      } else if (role === "executor") {
        await applyUpdate({ executor: choice }, ctx.t("toast.updatedExecutor"));
      } else {
        await applyUpdate(
          { explore: choice, exploreFollowsExecutor: false },
          ctx.t("toast.updatedExplore")
        );
      }
    };

    const pickModelForExtraAgent = async (agent: ExtraSubagentItem) => {
      const latest = (await refresh(false)) ?? state();
      if (!latest || ctx.signal.aborted) return;

      const options: SelectOption<string>[] = [
        {
          title: ctx.t("reset.inherit"),
          value: RESET_INHERIT_VALUE,
          description: ctx.t("reset.inherit.desc"),
          group: ctx.t("group.quick"),
        },
        ...buildProviderModelOptions(latest),
      ];

      const currentValue = agent.model
        ? `${agent.model.providerID}/${agent.model.modelID}`
        : RESET_INHERIT_VALUE;

      const picked = await ctx.dialogs.select({
        title: ctx.t("dialog.roleAgent", { name: agent.name, id: agent.id }),
        placeholder: ctx.t("dialog.pickModelPlaceholder", {
          count: latest.providers.length,
        }),
        options,
        current: currentValue,
      });

      if (!picked || ctx.signal.aborted) return;

      if (picked === RESET_INHERIT_VALUE) {
        await applyUpdate(
          { agentOverride: { id: agent.id, model: null } },
          ctx.t("toast.updatedAgent")
        );
        return;
      }

      const parsed = parseFull(picked);
      if (!parsed) return;

      const newModelVariants = getVariantsForChoice(latest, parsed);
      const preservedVariant =
        agent.model?.variant && newModelVariants.includes(agent.model.variant)
          ? agent.model.variant
          : undefined;

      const choice: ModelChoice = preservedVariant
        ? { ...parsed, variant: preservedVariant }
        : parsed;

      await applyUpdate(
        { agentOverride: { id: agent.id, model: choice } },
        ctx.t("toast.updatedAgent")
      );
    };

    const openQuickMenu = async (screen?: SessionScreen) => {
      const latest = (await refresh(true)) ?? state();
      if (ctx.signal.aborted) return;

      const plannerVariants = getVariantsForChoice(latest, latest?.planner);
      const executorVariants = getVariantsForChoice(latest, latest?.executor);
      const exploreVariants = getVariantsForChoice(latest, latest?.explore);

      const options: SelectOption<string>[] = [
        {
          title: ctx.t("action.pickPlanner"),
          value: "planner",
          description: ctx.t("settings.currentPrefix", {
            value: formatFull(latest?.planner),
          }),
          group: ctx.t("group.models"),
        },
        {
          title: ctx.t("action.pickExecutor"),
          value: "executor",
          description: ctx.t("settings.currentPrefix", {
            value: formatFull(latest?.executor),
          }),
          group: ctx.t("group.models"),
        },
        {
          title: ctx.t("action.pickExplore"),
          value: "explore",
          description: latest?.exploreFollowsExecutor
            ? ctx.t("settings.exploreDescFollow", {
                model: formatFull(latest?.explore),
              })
            : ctx.t("settings.currentPrefix", {
                value: formatFull(latest?.explore),
              }),
          group: ctx.t("group.models"),
        },
        {
          title: ctx.t("action.effortExecutor"),
          value: "executor-effort",
          description:
            executorVariants.length > 0
              ? ctx.t("settings.currentEffortWithOptions", {
                  current: formatEffort(latest?.executor?.variant),
                  options: executorVariants.join(" / "),
                })
              : ctx.t("settings.currentEffortNone"),
          group: ctx.t("group.effort"),
        },
        {
          title: ctx.t("action.effortPlanner"),
          value: "planner-effort",
          description:
            plannerVariants.length > 0
              ? ctx.t("settings.currentEffortWithOptions", {
                  current: formatEffort(latest?.planner?.variant),
                  options: plannerVariants.join(" / "),
                })
              : ctx.t("settings.currentEffortNone"),
          group: ctx.t("group.effort"),
        },
        {
          title: ctx.t("action.effortExplore"),
          value: "explore-effort",
          description:
            exploreVariants.length > 0
              ? ctx.t("settings.currentEffortWithOptions", {
                  current: formatEffort(latest?.explore?.variant),
                  options: exploreVariants.join(" / "),
                })
              : ctx.t("settings.currentEffortNone"),
          group: ctx.t("group.effort"),
        },
      ];

      for (const extra of latest?.extraSubagents ?? []) {
        options.push({
          title: ctx.t("action.pickAgent", { name: extra.name }),
          value: `extra:${extra.id}`,
          description: ctx.t("settings.currentPrefix", {
            value: formatFull(extra.model, "inherit"),
          }),
          group: ctx.t("group.otherSubagents"),
        });
      }

      options.push({
        title: ctx.t("action.openSettings"),
        value: "settings",
        description: ctx.t("settings.openSettingsDesc", {
          count: latest?.providers.length ?? 0,
        }),
        group: ctx.t("group.more"),
      });

      const action = await ctx.dialogs.select<string>({
        title: ctx.t("dialog.quickTitle"),
        placeholder: ctx.t("dialog.quickPlaceholder"),
        options,
      });

      if (!action || ctx.signal.aborted) return;
      if (action === "settings") {
        ctx.layout.settings(SETTINGS_ID);
        return;
      }
      if (action === "planner-effort") {
        await pickVariantForCore("planner", screen);
        return;
      }
      if (action === "executor-effort") {
        await pickVariantForCore("executor", screen);
        return;
      }
      if (action === "explore-effort") {
        await pickVariantForCore("explore", screen);
        return;
      }
      if (action.startsWith("extra:")) {
        const extraId = action.slice("extra:".length);
        const found = latest?.extraSubagents.find((a) => a.id === extraId);
        if (found) await pickModelForExtraAgent(found);
        return;
      }
      await pickModelForCore(action as CoreRole, screen);
    };

    void refresh(true);

    // Bidirectional sync between Planner model and bottom composer bar
    createEffect(() => {
      const session = ctx.sessions.current();
      const screen = ctx.screen.current();
      const composerModel = screen?.composer.model();

      if (!session || !screen) return;

      const onPlanner = isPlannerSession(session);
      const visitChanged = session.visit !== lastVisit;
      const enteredPlanner = !visitChanged && !lastOnPlanner && onPlanner;
      if (visitChanged) {
        lastVisit = session.visit;
        lastObservedComposerKey = choiceKey(composerModel);
      }
      lastOnPlanner = onPlanner;

      if (!onPlanner) return;

      // Apply pending change made while on Settings / non-session screen,
      // or snap to configured Planner model when switching an active session into Planner
      if (pendingPlannerSync) {
        const toApply = pendingPlannerSync;
        pendingPlannerSync = null;
        applyChoiceToComposer(screen, toApply);
        return;
      }

      if (enteredPlanner) {
        const configured = state()?.planner;
        if (configured && choiceKey(composerModel) !== choiceKey(configured)) {
          applyChoiceToComposer(screen, configured);
        } else {
          lastObservedComposerKey = choiceKey(composerModel);
        }
        return;
      }

      if (!composerModel) return;
      const currentKey = choiceKey(composerModel);

      // Only sync Bottom Bar -> Plugin when the user actively changes the bottom bar on the same visit
      if (visitChanged || currentKey === lastObservedComposerKey) return;
      lastObservedComposerKey = currentKey;

      if (Date.now() < syncingFromPluginUntil || saving()) return;

      const s = state();
      if (s && choiceKey(s.planner) === currentKey) return;

      if (composerSyncTimer) clearTimeout(composerSyncTimer);
      composerSyncTimer = setTimeout(() => {
        if (ctx.signal.aborted) return;
        const nextChoice: ModelChoice = composerModel.variant
          ? {
              providerID: composerModel.providerID,
              modelID: composerModel.modelID,
              variant: composerModel.variant,
            }
          : {
              providerID: composerModel.providerID,
              modelID: composerModel.modelID,
            };
        void applyUpdate({ planner: nextChoice });
      }, 200);
    });

    onCleanup(() => {
      if (composerSyncTimer) clearTimeout(composerSyncTimer);
    });

    const unsubChanged = ctx.client
      .rpc(SubagentModelRpc)
      .events.on(
        "changed",
        (ev) => {
          setState((prev) =>
            prev
              ? {
                  ...prev,
                  planner: ev.data.planner,
                  executor: ev.data.executor,
                  explore: ev.data.explore,
                  exploreFollowsExecutor: ev.data.exploreFollowsExecutor,
                  extraSubagents: ev.data.extraSubagents,
                }
              : null
          );
          if (!state()) void refresh(true);
        },
        { signal: ctx.signal }
      );

    // 1. Composer Pill
    ctx.add(ComposerPill, {
      id: "models",
      order: 10,
      show: (input) => {
        const s = state();
        const plannerVariants = getVariantsForChoice(s, s?.planner);
        const executorVariants = getVariantsForChoice(s, s?.executor);
        const composerModel = input.screen.composer.model();
        const onPlanner = isPlannerSession(input.session);
        const composerOutOfSync =
          onPlanner &&
          Boolean(s?.planner) &&
          Boolean(composerModel) &&
          choiceKey(composerModel) !== choiceKey(s?.planner);
        const label = s
          ? ctx.t("pill.label", {
              planner: formatShort(s.planner),
              executor: formatShort(s.executor),
            })
          : ctx.t("pill.default");
        const rows = [
          ...(composerOutOfSync && s?.planner
            ? [
                {
                  id: "sync-composer",
                  label: ctx.t("action.syncComposer"),
                  icon: "refresh" as const,
                  tone: "warning" as const,
                  detail: formatFull(s.planner),
                  run: () =>
                    void syncPlannerToOpenSessions(s.planner!, input.screen),
                },
              ]
            : []),
          {
            id: "pick-planner",
            label: ctx.t("action.pickPlanner"),
            icon: "brain" as const,
            detail: formatModelOnly(s?.planner),
            run: () => void pickModelForCore("planner", input.screen),
          },
          {
            id: "pick-planner-effort",
            label: ctx.t("action.effortPlanner"),
            icon: "sliders" as const,
            detail:
              plannerVariants.length > 0
                ? formatEffort(s?.planner?.variant)
                : ctx.t("unsupported"),
            run: () => void pickVariantForCore("planner", input.screen),
          },
          {
            id: "pick-executor",
            label: ctx.t("action.pickExecutor"),
            icon: "bolt" as const,
            detail: formatModelOnly(s?.executor),
            run: () => void pickModelForCore("executor", input.screen),
          },
          {
            id: "pick-executor-effort",
            label: ctx.t("action.effortExecutor"),
            icon: "sliders" as const,
            detail:
              executorVariants.length > 0
                ? formatEffort(s?.executor?.variant)
                : ctx.t("unsupported"),
            run: () => void pickVariantForCore("executor", input.screen),
          },
          {
            id: "pick-explore",
            label: ctx.t("action.pickExplore"),
            icon: "magnifying-glass" as const,
            detail: s?.exploreFollowsExecutor
              ? ctx.t("follow.short")
              : formatFull(s?.explore),
            run: () => void pickModelForCore("explore", input.screen),
          },
          {
            id: "open-settings",
            label: ctx.t("action.openSettings"),
            icon: "settings-gear" as const,
            detail: s
              ? ctx.t("settings.providersCount", { count: s.providers.length })
              : undefined,
            run: () => ctx.layout.settings(SETTINGS_ID),
          },
        ];
        return {
          label,
          icon: "models" as const,
          tone: composerOutOfSync ? ("warning" as const) : undefined,
          title: s
            ? ctx.t("pill.title", {
                planner: formatFull(s.planner),
                executor: formatFull(s.executor),
              })
            : ctx.t("titlebar.title"),
          rows,
        };
      },
    });

    // 2. Titlebar Item
    ctx.add(TitlebarItem, () => {
      const s = state();
      return {
        id: "picker",
        label: ctx.t("titlebar.label"),
        title: s
          ? ctx.t("pill.title", {
              planner: formatFull(s.planner),
              executor: formatFull(s.executor),
            })
          : ctx.t("titlebar.title"),
        icon: "models" as const,
        busy: saving(),
        run: () => void openQuickMenu(),
      };
    });

    // 3. Settings Page
    ctx.add(SettingsPage, {
      id: SETTINGS_ID,
      get title() {
        return ctx.t("settings.tab");
      },
      icon: "models",
      entries: [
        {
          id: "planner-model",
          title: "Planner model (planner)",
          description: "Primary planning and review model",
          keywords: "planner main model 主模型 规划",
        },
        {
          id: "planner-effort",
          title: "Planner thinking effort",
          description: "Reasoning effort level for planner",
          keywords: "planner effort variant thinking 思考 推理",
        },
        {
          id: "executor-model",
          title: "Executor model (executor)",
          description: "Strict execution subagent model",
          keywords: "executor subagent sub model 子模型 执行",
        },
        {
          id: "executor-effort",
          title: "Executor thinking effort",
          description: "Reasoning effort level for executor subagent",
          keywords: "executor subagent effort variant thinking 子智能体 思考 强度",
        },
        {
          id: "explore-follow",
          title: "Explore follows Executor",
          description: "Keep built-in explore synced with executor",
          keywords: "explore 探查 省钱",
        },
      ],
      render: () => {
        const plannerVariants = () =>
          getVariantsForChoice(state(), state()?.planner);
        const executorVariants = () =>
          getVariantsForChoice(state(), state()?.executor);
        const exploreVariants = () =>
          getVariantsForChoice(state(), state()?.explore);

        return (
          <ctx.ui.SettingsLayout
            title={ctx.t("settings.title")}
            description={ctx.t("settings.desc")}
            actions={
              <ctx.ui.Button
                icon="refresh"
                busy={loading()}
                onClick={() => void refresh(false)}
              >
                {ctx.t("action.refresh")}
              </ctx.ui.Button>
            }
          >
            <ctx.ui.SettingsSection title={ctx.t("settings.sectionPlanner")}>
              <ctx.ui.SettingsRow
                id="planner-model"
                title={ctx.t("settings.plannerRow")}
                description={ctx.t("settings.plannerDesc", {
                  model: formatModelOnly(state()?.planner),
                })}
              >
                <ctx.ui.Button
                  variant="contrast"
                  icon="models"
                  busy={saving()}
                  onClick={() => void pickModelForCore("planner")}
                >
                  {ctx.t("action.chooseModel")}
                </ctx.ui.Button>
              </ctx.ui.SettingsRow>

              <ctx.ui.SettingsRow
                id="planner-effort"
                title={ctx.t("settings.effortRow")}
                description={
                  plannerVariants().length > 0
                    ? ctx.t("settings.effortAvailable", {
                        levels: plannerVariants().join(" / "),
                      })
                    : ctx.t("settings.effortNone")
                }
              >
                <ctx.ui.Select
                  label={ctx.t("action.effortPlanner")}
                  placeholder={ctx.t("settings.effortPlaceholder")}
                  disabled={saving() || plannerVariants().length === 0}
                  options={buildEffortSelectOptions(plannerVariants())}
                  value={state()?.planner?.variant ?? DEFAULT_VARIANT_VALUE}
                  onChange={(val) =>
                    void setCoreVariant(
                      "planner",
                      val === DEFAULT_VARIANT_VALUE ? undefined : val
                    )
                  }
                />
              </ctx.ui.SettingsRow>
            </ctx.ui.SettingsSection>

            <ctx.ui.SettingsSection title={ctx.t("settings.sectionExecutor")}>
              <ctx.ui.SettingsRow
                id="executor-model"
                title={ctx.t("settings.executorRow")}
                description={ctx.t("settings.executorDesc", {
                  model: formatModelOnly(state()?.executor),
                })}
              >
                <ctx.ui.Button
                  variant="contrast"
                  icon="bolt"
                  busy={saving()}
                  onClick={() => void pickModelForCore("executor")}
                >
                  {ctx.t("action.chooseModel")}
                </ctx.ui.Button>
              </ctx.ui.SettingsRow>

              <ctx.ui.SettingsRow
                id="executor-effort"
                title={ctx.t("settings.effortRow")}
                description={
                  executorVariants().length > 0
                    ? ctx.t("settings.effortExecutorHint", {
                        levels: executorVariants().join(" / "),
                      })
                    : ctx.t("settings.effortNone")
                }
              >
                <ctx.ui.Select
                  label={ctx.t("action.effortExecutor")}
                  placeholder={ctx.t("settings.effortPlaceholder")}
                  disabled={saving() || executorVariants().length === 0}
                  options={buildEffortSelectOptions(executorVariants())}
                  value={state()?.executor?.variant ?? DEFAULT_VARIANT_VALUE}
                  onChange={(val) =>
                    void setCoreVariant(
                      "executor",
                      val === DEFAULT_VARIANT_VALUE ? undefined : val
                    )
                  }
                />
              </ctx.ui.SettingsRow>
            </ctx.ui.SettingsSection>

            <ctx.ui.SettingsSection title={ctx.t("settings.sectionExplore")}>
              <ctx.ui.SettingsRow
                id="explore-follow"
                title={ctx.t("settings.exploreFollowRow")}
                description={ctx.t("settings.exploreFollowDesc")}
              >
                <ctx.ui.Switch
                  label={ctx.t("settings.exploreFollowRow")}
                  hideLabel
                  checked={state()?.exploreFollowsExecutor ?? true}
                  disabled={saving()}
                  onChange={(checked) =>
                    void applyUpdate(
                      { exploreFollowsExecutor: checked },
                      checked ? ctx.t("toast.followOn") : ctx.t("toast.followOff")
                    )
                  }
                />
              </ctx.ui.SettingsRow>

              <ctx.ui.SettingsRow
                title={ctx.t("settings.exploreRow")}
                description={
                  state()?.exploreFollowsExecutor
                    ? ctx.t("settings.exploreDescFollow", {
                        model: formatFull(state()?.explore),
                      })
                    : ctx.t("settings.exploreDescCustom", {
                        model: formatFull(state()?.explore),
                      })
                }
              >
                <ctx.ui.Button
                  icon="magnifying-glass"
                  busy={saving()}
                  onClick={() => void pickModelForCore("explore")}
                >
                  {ctx.t("action.chooseModel")}
                </ctx.ui.Button>
              </ctx.ui.SettingsRow>

              <Show when={!state()?.exploreFollowsExecutor}>
                <ctx.ui.SettingsRow
                  title={ctx.t("settings.effortRow")}
                  description={
                    exploreVariants().length > 0
                      ? ctx.t("settings.effortAvailable", {
                          levels: exploreVariants().join(" / "),
                        })
                      : ctx.t("settings.effortNone")
                  }
                >
                  <ctx.ui.Select
                    label={ctx.t("action.effortExplore")}
                    placeholder={ctx.t("settings.effortPlaceholder")}
                    disabled={saving() || exploreVariants().length === 0}
                    options={buildEffortSelectOptions(exploreVariants())}
                    value={state()?.explore?.variant ?? DEFAULT_VARIANT_VALUE}
                    onChange={(val) =>
                      void setCoreVariant(
                        "explore",
                        val === DEFAULT_VARIANT_VALUE ? undefined : val
                      )
                    }
                  />
                </ctx.ui.SettingsRow>
              </Show>
            </ctx.ui.SettingsSection>

            <Show when={(state()?.extraSubagents.length ?? 0) > 0}>
              <ctx.ui.SettingsSection title={ctx.t("settings.sectionOthers")}>
                <For each={state()?.extraSubagents ?? []}>
                  {(agent) => {
                    const variants = () =>
                      getVariantsForChoice(state(), agent.model);
                    return (
                      <>
                        <ctx.ui.SettingsRow
                          title={`${agent.name} (${agent.id})`}
                          description={
                            agent.description
                              ? ctx.t("settings.otherAgentDesc", {
                                  model: formatFull(agent.model, "inherit"),
                                  desc: agent.description,
                                })
                              : ctx.t("settings.currentPrefix", {
                                  value: formatFull(agent.model, "inherit"),
                                })
                          }
                        >
                          <ctx.ui.Button
                            icon="models"
                            busy={saving()}
                            onClick={() => void pickModelForExtraAgent(agent)}
                          >
                            {ctx.t("action.chooseModel")}
                          </ctx.ui.Button>
                        </ctx.ui.SettingsRow>
                        <Show when={agent.model && variants().length > 0}>
                          <ctx.ui.SettingsRow
                            title={`${agent.name} · ${ctx.t("settings.effortRow")}`}
                            description={ctx.t("settings.effortAvailable", {
                              levels: variants().join(" / "),
                            })}
                          >
                            <ctx.ui.Select
                              label={`${agent.name} ${ctx.t("settings.effortRow")}`}
                              disabled={saving()}
                              options={buildEffortSelectOptions(variants())}
                              value={agent.model?.variant ?? DEFAULT_VARIANT_VALUE}
                              onChange={(val) =>
                                void setExtraAgentVariant(
                                  agent,
                                  val === DEFAULT_VARIANT_VALUE ? undefined : val
                                )
                              }
                            />
                          </ctx.ui.SettingsRow>
                        </Show>
                      </>
                    );
                  }}
                </For>
              </ctx.ui.SettingsSection>
            </Show>

            <ctx.ui.SettingsSection title={ctx.t("settings.sectionProviders")}>
              <Show
                when={(state()?.providers.length ?? 0) > 0}
                fallback={
                  <ctx.ui.SettingsRow
                    title={
                      loading()
                        ? ctx.t("settings.loadingProviders")
                        : ctx.t("settings.noProviders")
                    }
                    description={ctx.t("settings.noProvidersDesc")}
                  />
                }
              >
                <For each={state()?.providers ?? []}>
                  {(provider) => (
                    <ctx.ui.SettingsRow
                      title={`${provider.name} (${provider.id})`}
                      description={ctx.t("settings.providerModels", {
                        count: provider.models.length,
                      })}
                    />
                  )}
                </For>
              </Show>
            </ctx.ui.SettingsSection>
          </ctx.ui.SettingsLayout>
        );
      },
    });

    // 4. Commands & Slash Commands
    ctx.add(Command, {
      id: "pick-menu",
      get title() {
        return ctx.t("cmd.menu.title");
      },
      get description() {
        return ctx.t("cmd.menu.desc");
      },
      keywords: "planner executor subagent model effort 主模型 子模型 思考强度",
      section: "model",
      slash: { name: "submodel" },
      run: () => void openQuickMenu(),
    });

    ctx.add(Command, {
      id: "pick-planner",
      get title() {
        return ctx.t("cmd.planner.title");
      },
      get description() {
        return ctx.t("cmd.planner.desc");
      },
      keywords: "planner main model 主模型",
      section: "model",
      slash: { name: "mainmodel" },
      run: () => void pickModelForCore("planner"),
    });

    ctx.add(Command, {
      id: "pick-executor",
      get title() {
        return ctx.t("cmd.executor.title");
      },
      get description() {
        return ctx.t("cmd.executor.desc");
      },
      keywords: "executor subagent model 子模型",
      section: "model",
      run: () => void pickModelForCore("executor"),
    });

    ctx.add(Command, {
      id: "pick-executor-effort",
      get title() {
        return ctx.t("cmd.executorEffort.title");
      },
      get description() {
        return ctx.t("cmd.executorEffort.desc");
      },
      keywords: "executor subagent effort variant thinking 子模型 思考强度",
      section: "model",
      slash: { name: "subeffort" },
      run: () => void pickVariantForCore("executor"),
    });

    ctx.add(Command, {
      id: "pick-planner-effort",
      get title() {
        return ctx.t("cmd.plannerEffort.title");
      },
      get description() {
        return ctx.t("cmd.plannerEffort.desc");
      },
      keywords: "planner main effort variant thinking 主模型 思考强度",
      section: "model",
      slash: { name: "maineffort" },
      run: () => void pickVariantForCore("planner"),
    });

    return () => {
      unsubChanged();
    };
  },
});
