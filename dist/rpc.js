import { Schema } from "effect";
import { Rpc } from "@opencode/plugin/rpc";
export const PLUGIN_ID = "subagent-model-picker";
export const ModelChoiceSchema = Schema.Struct({
    providerID: Schema.String,
    modelID: Schema.String,
    variant: Schema.optional(Schema.String),
});
export const NullableModelChoiceSchema = Schema.Union([
    ModelChoiceSchema,
    Schema.Null,
]);
export const ProviderModelItemSchema = Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    providerID: Schema.String,
    fullID: Schema.String,
    variants: Schema.Array(Schema.String),
});
export const ProviderGroupSchema = Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    models: Schema.Array(ProviderModelItemSchema),
});
export const ExtraSubagentItemSchema = Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    description: Schema.String,
    model: NullableModelChoiceSchema,
});
export const StateOutputSchema = Schema.Struct({
    planner: NullableModelChoiceSchema,
    executor: NullableModelChoiceSchema,
    explore: NullableModelChoiceSchema,
    exploreFollowsExecutor: Schema.Boolean,
    extraSubagents: Schema.Array(ExtraSubagentItemSchema),
    providers: Schema.Array(ProviderGroupSchema),
});
export const AgentOverrideInputSchema = Schema.Struct({
    id: Schema.String,
    model: NullableModelChoiceSchema,
});
export const SetModelsInputSchema = Schema.Struct({
    planner: Schema.optional(ModelChoiceSchema),
    executor: Schema.optional(ModelChoiceSchema),
    explore: Schema.optional(NullableModelChoiceSchema),
    exploreFollowsExecutor: Schema.optional(Schema.Boolean),
    agentOverride: Schema.optional(AgentOverrideInputSchema),
});
export const ChangedEventSchema = Schema.Struct({
    planner: NullableModelChoiceSchema,
    executor: NullableModelChoiceSchema,
    explore: NullableModelChoiceSchema,
    exploreFollowsExecutor: Schema.Boolean,
    extraSubagents: Schema.Array(ExtraSubagentItemSchema),
});
export const SubagentModelRpc = Rpc.define({
    id: PLUGIN_ID,
    methods: {
        getState: {
            input: Schema.toStandardSchemaV1(Schema.Struct({})),
            output: Schema.toStandardSchemaV1(StateOutputSchema),
        },
        setModels: {
            input: Schema.toStandardSchemaV1(SetModelsInputSchema),
            output: Schema.toStandardSchemaV1(StateOutputSchema),
        },
    },
    events: {
        changed: {
            schema: Schema.toStandardSchemaV1(ChangedEventSchema),
        },
    },
});
