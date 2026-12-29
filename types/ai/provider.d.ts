/**
 * @param {{facts: string, candidates: {hex: string, label: string}[]}} input
 * @param {{apiKey?: string, model?: string, client?: object}} opts
 * @returns {Promise<{verdict: z.infer<typeof Verdict>|null, stop: string, usage: object|null, error?: string}>}
 */
export function askModel(input: {
    facts: string;
    candidates: {
        hex: string;
        label: string;
    }[];
}, opts?: {
    apiKey?: string;
    model?: string;
    client?: object;
}): Promise<{
    verdict: z.infer<typeof Verdict> | null;
    stop: string;
    usage: object | null;
    error?: string;
}>;
export const DEFAULT_MODEL: "claude-haiku-5-5";
export const Verdict: z.ZodObject<{
    personality: z.ZodObject<{
        tone: z.ZodEnum<{
            bold: "bold";
            professional: "professional";
            playful: "playful";
            modern: "modern";
            traditional: "traditional";
            minimalist: "minimalist";
            luxurious: "luxurious";
            friendly: "friendly";
            technical: "technical";
        }>;
        energy: z.ZodEnum<{
            high: "high";
            medium: "medium";
            low: "low";
        }>;
        audience: z.ZodString;
        voice: z.ZodString;
    }, z.core.$strip>;
    primary: z.ZodObject<{
        choice: z.ZodNumber;
        confidence: z.ZodEnum<{
            high: "high";
            medium: "medium";
            low: "low";
        }>;
        reason: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
import { z } from 'zod';
