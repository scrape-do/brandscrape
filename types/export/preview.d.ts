/**
 * A heading with phrases styled apart (an inline-block word in another colour or font), drawn as one run of text in
 * reading order: the heading's own words, each phrase as a styled span where it reads. Words of the full text that
 * neither the heading nor a phrase shows (a rotating word waiting its turn) are left out, so nothing is stacked.
 * null when the heading's own words do not line up with its full text.
 */
export function inlineAccents(n: any): string;
/**
 * @param {object} b Brand from score() with probe-v6 layout trees
 * @returns {string|null} HTML, or null when the probe had no block data
 */
export function toPreview(b: object): string | null;
