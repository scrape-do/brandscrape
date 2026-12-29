/**
 * @param {string} url
 * @param {{signal?: AbortSignal, timeout?: number, maxHeaderSize?: number}} [o]
 * @returns {Promise<{status: number, headers: {get(k: string): string|null}, text(): Promise<string>}>}
 */
export function get(url: string, { signal, timeout, maxHeaderSize }?: {
    signal?: AbortSignal;
    timeout?: number;
    maxHeaderSize?: number;
}): Promise<{
    status: number;
    headers: {
        get(k: string): string | null;
    };
    text(): Promise<string>;
}>;
