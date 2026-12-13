import { Schema } from "effect";
export declare const PLUGIN_ID = "subagent-model-picker";
export declare const ModelChoiceSchema: Schema.Struct<{
    readonly providerID: Schema.String;
    readonly modelID: Schema.String;
    readonly variant: Schema.optional<Schema.String>;
}>;
export type ModelChoice = typeof ModelChoiceSchema.Type;
export declare const NullableModelChoiceSchema: Schema.Union<readonly [Schema.Struct<{
    readonly providerID: Schema.String;
    readonly modelID: Schema.String;
    readonly variant: Schema.optional<Schema.String>;
}>, Schema.Null]>;
export declare const ProviderModelItemSchema: Schema.Struct<{
    readonly id: Schema.String;
    readonly name: Schema.String;
    readonly providerID: Schema.String;
    readonly fullID: Schema.String;
    readonly variants: Schema.$Array<Schema.String>;
}>;
export declare const ProviderGroupSchema: Schema.Struct<{
    readonly id: Schema.String;
    readonly name: Schema.String;
    readonly models: Schema.$Array<Schema.Struct<{
        readonly id: Schema.String;
        readonly name: Schema.String;
        readonly providerID: Schema.String;
        readonly fullID: Schema.String;
        readonly variants: Schema.$Array<Schema.String>;
    }>>;
}>;
export declare const ExtraSubagentItemSchema: Schema.Struct<{
    readonly id: Schema.String;
    readonly name: Schema.String;
    readonly description: Schema.String;
    readonly model: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
}>;
export type ExtraSubagentItem = typeof ExtraSubagentItemSchema.Type;
export declare const StateOutputSchema: Schema.Struct<{
    readonly planner: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
    readonly executor: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
    readonly explore: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
    readonly exploreFollowsExecutor: Schema.Boolean;
    readonly extraSubagents: Schema.$Array<Schema.Struct<{
        readonly id: Schema.String;
        readonly name: Schema.String;
        readonly description: Schema.String;
        readonly model: Schema.Union<readonly [Schema.Struct<{
            readonly providerID: Schema.String;
            readonly modelID: Schema.String;
            readonly variant: Schema.optional<Schema.String>;
        }>, Schema.Null]>;
    }>>;
    readonly providers: Schema.$Array<Schema.Struct<{
        readonly id: Schema.String;
        readonly name: Schema.String;
        readonly models: Schema.$Array<Schema.Struct<{
            readonly id: Schema.String;
            readonly name: Schema.String;
            readonly providerID: Schema.String;
            readonly fullID: Schema.String;
            readonly variants: Schema.$Array<Schema.String>;
        }>>;
    }>>;
}>;
export type StateOutput = typeof StateOutputSchema.Type;
export declare const AgentOverrideInputSchema: Schema.Struct<{
    readonly id: Schema.String;
    readonly model: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
}>;
export declare const SetModelsInputSchema: Schema.Struct<{
    readonly planner: Schema.optional<Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>>;
    readonly executor: Schema.optional<Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>>;
    readonly explore: Schema.optional<Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>>;
    readonly exploreFollowsExecutor: Schema.optional<Schema.Boolean>;
    readonly agentOverride: Schema.optional<Schema.Struct<{
        readonly id: Schema.String;
        readonly model: Schema.Union<readonly [Schema.Struct<{
            readonly providerID: Schema.String;
            readonly modelID: Schema.String;
            readonly variant: Schema.optional<Schema.String>;
        }>, Schema.Null]>;
    }>>;
}>;
export type SetModelsInput = typeof SetModelsInputSchema.Type;
export declare const ChangedEventSchema: Schema.Struct<{
    readonly planner: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
    readonly executor: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
    readonly explore: Schema.Union<readonly [Schema.Struct<{
        readonly providerID: Schema.String;
        readonly modelID: Schema.String;
        readonly variant: Schema.optional<Schema.String>;
    }>, Schema.Null]>;
    readonly exploreFollowsExecutor: Schema.Boolean;
    readonly extraSubagents: Schema.$Array<Schema.Struct<{
        readonly id: Schema.String;
        readonly name: Schema.String;
        readonly description: Schema.String;
        readonly model: Schema.Union<readonly [Schema.Struct<{
            readonly providerID: Schema.String;
            readonly modelID: Schema.String;
            readonly variant: Schema.optional<Schema.String>;
        }>, Schema.Null]>;
    }>>;
}>;
export type ChangedEvent = typeof ChangedEventSchema.Type;
export declare const SubagentModelRpc: {
    readonly id: "subagent-model-picker";
    readonly methods: {
        readonly getState: {
            readonly input: import("effect/StandardSchema").StandardSchemaV1<{}, {}> & Schema.Struct<{}>;
            readonly output: import("effect/StandardSchema").StandardSchemaV1<{
                readonly planner: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly executor: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly explore: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly exploreFollowsExecutor: boolean;
                readonly extraSubagents: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly description: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                }[];
                readonly providers: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly models: readonly {
                        readonly id: string;
                        readonly name: string;
                        readonly providerID: string;
                        readonly fullID: string;
                        readonly variants: readonly string[];
                    }[];
                }[];
            }, {
                readonly planner: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly executor: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly explore: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly exploreFollowsExecutor: boolean;
                readonly extraSubagents: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly description: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                }[];
                readonly providers: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly models: readonly {
                        readonly id: string;
                        readonly name: string;
                        readonly providerID: string;
                        readonly fullID: string;
                        readonly variants: readonly string[];
                    }[];
                }[];
            }> & Schema.Struct<{
                readonly planner: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly executor: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly explore: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly exploreFollowsExecutor: Schema.Boolean;
                readonly extraSubagents: Schema.$Array<Schema.Struct<{
                    readonly id: Schema.String;
                    readonly name: Schema.String;
                    readonly description: Schema.String;
                    readonly model: Schema.Union<readonly [Schema.Struct<{
                        readonly providerID: Schema.String;
                        readonly modelID: Schema.String;
                        readonly variant: Schema.optional<Schema.String>;
                    }>, Schema.Null]>;
                }>>;
                readonly providers: Schema.$Array<Schema.Struct<{
                    readonly id: Schema.String;
                    readonly name: Schema.String;
                    readonly models: Schema.$Array<Schema.Struct<{
                        readonly id: Schema.String;
                        readonly name: Schema.String;
                        readonly providerID: Schema.String;
                        readonly fullID: Schema.String;
                        readonly variants: Schema.$Array<Schema.String>;
                    }>>;
                }>>;
            }>;
        };
        readonly setModels: {
            readonly input: import("effect/StandardSchema").StandardSchemaV1<{
                readonly planner?: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | undefined;
                readonly executor?: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | undefined;
                readonly explore?: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null | undefined;
                readonly exploreFollowsExecutor?: boolean | undefined;
                readonly agentOverride?: {
                    readonly id: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                } | undefined;
            }, {
                readonly planner?: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | undefined;
                readonly executor?: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | undefined;
                readonly explore?: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null | undefined;
                readonly exploreFollowsExecutor?: boolean | undefined;
                readonly agentOverride?: {
                    readonly id: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                } | undefined;
            }> & Schema.Struct<{
                readonly planner: Schema.optional<Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>>;
                readonly executor: Schema.optional<Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>>;
                readonly explore: Schema.optional<Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>>;
                readonly exploreFollowsExecutor: Schema.optional<Schema.Boolean>;
                readonly agentOverride: Schema.optional<Schema.Struct<{
                    readonly id: Schema.String;
                    readonly model: Schema.Union<readonly [Schema.Struct<{
                        readonly providerID: Schema.String;
                        readonly modelID: Schema.String;
                        readonly variant: Schema.optional<Schema.String>;
                    }>, Schema.Null]>;
                }>>;
            }>;
            readonly output: import("effect/StandardSchema").StandardSchemaV1<{
                readonly planner: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly executor: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly explore: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly exploreFollowsExecutor: boolean;
                readonly extraSubagents: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly description: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                }[];
                readonly providers: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly models: readonly {
                        readonly id: string;
                        readonly name: string;
                        readonly providerID: string;
                        readonly fullID: string;
                        readonly variants: readonly string[];
                    }[];
                }[];
            }, {
                readonly planner: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly executor: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly explore: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly exploreFollowsExecutor: boolean;
                readonly extraSubagents: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly description: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                }[];
                readonly providers: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly models: readonly {
                        readonly id: string;
                        readonly name: string;
                        readonly providerID: string;
                        readonly fullID: string;
                        readonly variants: readonly string[];
                    }[];
                }[];
            }> & Schema.Struct<{
                readonly planner: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly executor: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly explore: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly exploreFollowsExecutor: Schema.Boolean;
                readonly extraSubagents: Schema.$Array<Schema.Struct<{
                    readonly id: Schema.String;
                    readonly name: Schema.String;
                    readonly description: Schema.String;
                    readonly model: Schema.Union<readonly [Schema.Struct<{
                        readonly providerID: Schema.String;
                        readonly modelID: Schema.String;
                        readonly variant: Schema.optional<Schema.String>;
                    }>, Schema.Null]>;
                }>>;
                readonly providers: Schema.$Array<Schema.Struct<{
                    readonly id: Schema.String;
                    readonly name: Schema.String;
                    readonly models: Schema.$Array<Schema.Struct<{
                        readonly id: Schema.String;
                        readonly name: Schema.String;
                        readonly providerID: Schema.String;
                        readonly fullID: Schema.String;
                        readonly variants: Schema.$Array<Schema.String>;
                    }>>;
                }>>;
            }>;
        };
    };
    readonly events: {
        readonly changed: {
            readonly schema: import("effect/StandardSchema").StandardSchemaV1<{
                readonly planner: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly executor: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly explore: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly exploreFollowsExecutor: boolean;
                readonly extraSubagents: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly description: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                }[];
            }, {
                readonly planner: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly executor: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly explore: {
                    readonly providerID: string;
                    readonly modelID: string;
                    readonly variant?: string | undefined;
                } | null;
                readonly exploreFollowsExecutor: boolean;
                readonly extraSubagents: readonly {
                    readonly id: string;
                    readonly name: string;
                    readonly description: string;
                    readonly model: {
                        readonly providerID: string;
                        readonly modelID: string;
                        readonly variant?: string | undefined;
                    } | null;
                }[];
            }> & Schema.Struct<{
                readonly planner: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly executor: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly explore: Schema.Union<readonly [Schema.Struct<{
                    readonly providerID: Schema.String;
                    readonly modelID: Schema.String;
                    readonly variant: Schema.optional<Schema.String>;
                }>, Schema.Null]>;
                readonly exploreFollowsExecutor: Schema.Boolean;
                readonly extraSubagents: Schema.$Array<Schema.Struct<{
                    readonly id: Schema.String;
                    readonly name: Schema.String;
                    readonly description: Schema.String;
                    readonly model: Schema.Union<readonly [Schema.Struct<{
                        readonly providerID: Schema.String;
                        readonly modelID: Schema.String;
                        readonly variant: Schema.optional<Schema.String>;
                    }>, Schema.Null]>;
                }>>;
            }>;
        };
    };
};
