/** OKLab with chroma; cached. @param {string} hex */
export function oklab(hex: string): any;
/** Composite a translucent colour over a background; returns opaque "#RRGGBB". */
export function flat(hex: any, over: any): any;
/**
 * Parse a CSS colour (hex, rgb[a], hsl[a], oklch, oklab, a few names) to "#RRGGBB[:alpha]".
 * Returns null for transparent, currentColor, var() and anything it cannot read.
 * @param {string} input
 */
export function parseColor(input: string): any;
/** Every colour inside a CSS value such as a gradient, in order. */
export function colorsIn(value: any): any[];
export function hexRgb(h: string): number[];
export function alphaOf(h: string): number;
export function rgbHex(c: number[]): string;
export function dE(x: any, y: any): number;
export function hueGap(x: any, y: any): number;
export function luminance(hex: any): number;
export function contrast(a: any, b: any): number;
export function isNeutral(hex: any): boolean;
