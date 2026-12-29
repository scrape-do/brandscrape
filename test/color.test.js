import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseColor, colorsIn, dE, contrast, flat, isNeutral, oklab, hueGap } from '../src/color.js';

test('parseColor reads hex, rgb, hsl, oklch and names', () => {
  assert.equal(parseColor('#fff'), '#FFFFFF');
  assert.equal(parseColor('#0061fe'), '#0061FE');
  assert.equal(parseColor('#00000080'), '#000000:0.50');
  assert.equal(parseColor('rgb(255, 56, 92)'), '#FF385C');
  assert.equal(parseColor('rgb(255 56 92 / 50%)'), '#FF385C:0.50');
  assert.equal(parseColor('rgba(0,0,0,0)'), null);
  assert.equal(parseColor('hsl(0, 100%, 50%)'), '#FF0000');
  assert.equal(parseColor('white'), '#FFFFFF');
  assert.equal(parseColor('oklch(0.6279 0.2577 29.23)'), '#FF0000');
  assert.equal(parseColor('oklch(62.79% 0.2577 29.23)'), '#FF0000');
  assert.equal(parseColor('var(--x)'), null);
  assert.equal(parseColor('currentColor'), null);
});

test('colorsIn pulls the stops out of a gradient', () => {
  assert.deepEqual(colorsIn('linear-gradient(90deg, rgb(0, 196, 204) 0%, #7d2ae8 100%)'), ['#00C4CC', '#7D2AE8']);
});

test('dE, contrast and neutrals behave', () => {
  assert.equal(dE('#FF385C', '#FF385C'), 0);
  assert.ok(dE('#FF385C', '#DA1249') > 0.05);
  assert.ok(Math.abs(contrast('#000000', '#FFFFFF') - 21) < 0.01);
  assert.ok(isNeutral('#222222'));
  assert.ok(!isNeutral('#0061FE'));
  assert.ok(oklab('#FFFFFF').L > 0.99);
  assert.ok(hueGap('#FF385C', '#DA1249') < 12);
});

test('flat composites translucent colours over a background', () => {
  assert.equal(flat('#000000:0.50', '#FFFFFF'), '#808080');
  assert.equal(flat('#0061FE', '#000000'), '#0061FE');
});
