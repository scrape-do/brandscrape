// Model provider for the optional --ai mode. Needs `npm i @anthropic-ai/sdk zod` and ANTHROPIC_API_KEY.
import Client from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

export const DEFAULT_MODEL = 'claude-haiku-5-5';

export const Verdict = z.object({
  personality: z.object({
    tone: z.enum(['professional', 'playful', 'modern', 'traditional', 'minimalist', 'bold', 'luxurious', 'friendly', 'technical']),
    energy: z.enum(['low', 'medium', 'high']),
    audience: z.string().describe('who the site speaks to, at most 6 words'),
    voice: z.string().describe('one sentence on how the copy sounds'),
  }),
  primary: z.object({
    choice: z.number().int().describe('index of the candidate that is the brand identity colour'),
    confidence: z.enum(['low', 'medium', 'high']),
    reason: z.string().describe('one short sentence'),
  }),
});

const SYSTEM = `You judge a website's brand from measurements taken in a browser. You never invent values:
you pick between the measured candidates you are given and classify the copy. Be literal and brief.`;

/**
 * @param {{facts: string, candidates: {hex: string, label: string}[]}} input
 * @param {{apiKey?: string, model?: string, client?: object}} opts
 * @returns {Promise<{verdict: z.infer<typeof Verdict>|null, stop: string, usage: object|null, error?: string}>}
 */
export async function askModel(input, opts = {}) {
  const client = opts.client || new Client(opts.apiKey ? { apiKey: opts.apiKey } : {});
  const list = input.candidates.map((c, i) => `${i}. ${c.hex} (${c.label})`).join('\n');
  try {
    const response = await client.messages.parse({
      model: opts.model || DEFAULT_MODEL,
      max_tokens: 2000,
      system: SYSTEM,
      output_config: { effort: 'low', format: zodOutputFormat(Verdict) },
      messages: [{ role: 'user', content: `${input.facts}\n\nPrimary colour candidates:\n${list}\n\nWhich candidate is the brand's identity colour (what a designer would call "the brand colour", not just the button colour), and what is the brand's personality?` }],
    });
    if (response.stop_reason === 'refusal') return { verdict: null, stop: 'refusal', usage: response.usage, error: response.stop_details?.category || 'refused' };
    return { verdict: response.parsed_output ?? null, stop: response.stop_reason, usage: response.usage };
  } catch (error) {
    if (error instanceof Client.AuthenticationError) return { verdict: null, stop: 'error', usage: null, error: 'invalid or missing ANTHROPIC_API_KEY' };
    if (error instanceof Client.RateLimitError) return { verdict: null, stop: 'error', usage: null, error: 'rate limited' };
    if (error instanceof Client.APIError) return { verdict: null, stop: 'error', usage: null, error: `API error ${error.status}: ${error.message}` };
    throw error;
  }
}
