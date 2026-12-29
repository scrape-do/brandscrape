// Optional judgement step: tone, audience and the brand-vs-button colour question. Picks between measured
// candidates only; every field it sets is recorded under meta.ai so measured and model values stay apart.
import { dE } from '../color.js';

/** The measured candidates for "the brand colour", deduplicated. */
export function primaryCandidates(b) {
  const out = [];
  const push = (hex, label) => { if (hex && !out.some(c => dE(c.hex, hex) < 0.03)) out.push({ hex, label }); };
  push(b.colors.primary, `measured primary: ${b.evidence?.primary?.slice(0, 2).join('; ') || 'no evidence'}`);
  push(b.colors.logo, 'the logo colour');
  for (const h of b.logo?.colors || []) push(h, 'a colour in the logo');
  push(b.colors.action, 'the main call-to-action button fill');
  for (const d of b.declaredBrandColors || []) push(d.hex, `declared in CSS as ${d.var}`);
  push(b.colors.secondary, 'measured secondary');
  return out.slice(0, 6);
}

/** Plain-language facts for the model (copy and measured style; no raw HTML). */
export function factsOf(b) {
  const c = b.copy || {}, T = b.typography;
  return [
    `Brand: ${b.brandName} (${b.url}). ${b.colorScheme} theme${b.monochrome ? ', looks monochrome' : ''}.`,
    `Headline: ${(c.h1 || []).join(' / ') || '(none)'}`,
    `Section headings: ${(c.h2 || []).slice(0, 6).join(' / ') || '(none)'}`,
    `Buttons: ${(c.ctas || []).slice(0, 8).join(', ') || '(none)'}`,
    `Fonts: ${T.fontFamilies.heading} for headings, ${T.fontFamilies.body} for text. Button radius ${b.radius?.button || 'unknown'}.`,
    `Colours: background ${b.colors.background}, text ${b.colors.textPrimary}${b.colors.accent ? `, accent ${b.colors.accent}` : ''}.`,
  ].join('\n');
}

/**
 * @param {object} brand Brand from score()
 * @param {{provider?: 'anthropic', apiKey?: string, model?: string, client?: object, ask?: Function}} [opts]
 */
export async function judge(brand, opts = {}) {
  const candidates = primaryCandidates(brand);
  const ask = opts.ask || (await import('./provider.js')).askModel;
  const res = await ask({ facts: factsOf(brand), candidates }, opts);
  const b = { ...brand, colors: { ...brand.colors }, meta: { ...brand.meta } };
  b.meta.ai = { provider: opts.provider || 'anthropic', model: opts.model || 'claude-haiku-5-5', stop: res.stop, error: res.error || null, usage: res.usage ? { input: res.usage.input_tokens, output: res.usage.output_tokens } : null, changed: [] };
  if (!res.verdict) return b;
  const v = res.verdict;
  b.personality = { ...v.personality, source: 'model' };
  const pick = candidates[v.primary.choice];
  b.meta.ai.primary = pick ? { hex: pick.hex, from: pick.label, confidence: v.primary.confidence, reason: v.primary.reason } : null;
  // only a confident choice of a different measured candidate replaces the measured primary
  if (pick && v.primary.confidence === 'high' && dE(pick.hex, brand.colors.primary) > 0.03) {
    b.colors.primaryMeasured = brand.colors.primary;
    b.colors.primary = pick.hex;
    b.meta.ai.changed.push('colors.primary');
  }
  return b;
}
