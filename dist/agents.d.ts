export declare const BUILTIN_PLANNER_SPEC: {
    id: string;
    name: string;
    mode: "primary";
    description: string;
    permissions: ({
        action: string;
        resource: string;
        effect: "deny";
    } | {
        action: string;
        resource: string;
        effect: "allow";
    })[];
    system: string;
};
export declare const BUILTIN_EXECUTOR_SPEC: {
    id: string;
    name: string;
    mode: "subagent";
    description: string;
    permissions: {
        action: string;
        resource: string;
        effect: "deny";
    }[];
    system: string;
};
