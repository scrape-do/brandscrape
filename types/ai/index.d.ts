/** The measured candidates for "the brand colour", deduplicated. */
export function primaryCandidates(b: any): any[];
/** Plain-language facts for the model (copy and measured style; no raw HTML). */
export function factsOf(b: any): string;
/**
 * @param {object} brand Brand from score()
 * @param {{provider?: 'anthropic', apiKey?: string, model?: string, client?: object, ask?: Function}} [opts]
 */
export function judge(brand: object, opts?: {
    provider?: "anthropic";
    apiKey?: string;
    model?: string;
    client?: object;
    ask?: Function;
}): Promise<any>;
