/**
 * sha256 (hex) of the compacted probe without a config: the identity of a probe build, for a script registry that
 * stores it by version.
 * @returns {string}
 */
export function probeSha256(): string;
/** Absolute path of the probe's source file (readable, commented; probeSource() is the compacted form that is sent). */
export const PROBE_FILE: string;
/** The config the probe reads, with the values the client uses. */
export const PROBE_DEFAULTS: Readonly<{
    width: 1440;
    height: 900;
    budget: 30000;
    wait: 1500;
}>;
/** The oldest probe payload version score() reads (v6 added the on-screen blocks the layout is built from); the newest is PROBE_VERSION. Static payloads have v: 'static'. */
export const MIN_PROBE_VERSION: 6;
import { probeSource } from './probe/index.js';
import { packedProbe } from './probe/index.js';
import { PROBE_VERSION } from './probe/index.js';
import { MAX_REQUEST_URL } from './probe/index.js';
import { MEASURED_URL_CAP } from './probe/index.js';
import { buildScrapeDoRequest } from './runner/request.js';
import { probeActions } from './runner/request.js';
import { queryValue } from './runner/request.js';
import { SCRAPEDO_API } from './runner/request.js';
export { probeSource, packedProbe, PROBE_VERSION, MAX_REQUEST_URL, MEASURED_URL_CAP, buildScrapeDoRequest, probeActions, queryValue, SCRAPEDO_API };
