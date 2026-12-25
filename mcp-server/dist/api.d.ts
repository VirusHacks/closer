export declare class MissingConfigError extends Error {
    constructor();
}
export declare function api<T = unknown>(path: string, init?: RequestInit): Promise<T>;
