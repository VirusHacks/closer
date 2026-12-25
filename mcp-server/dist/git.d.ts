export declare function resolveBase(cwd: string, base?: string): Promise<string>;
export declare function collectDiff(cwd: string, base?: string): Promise<{
    diff: string;
    base: string;
}>;
export declare function switchOrCreateBranch(cwd: string, branch: string): Promise<void>;
export declare function currentBranch(cwd: string): Promise<string | undefined>;
export declare function detectRepoFullName(cwd: string): Promise<string | undefined>;
export declare function runTests(cwd: string, command: string, timeoutMs?: number): Promise<string>;
