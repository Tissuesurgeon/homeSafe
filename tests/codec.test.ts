import { expect, test } from "vitest";
import { decode, downsampler, encode, freshState, RATE } from "../src/codec";

const speechLike = Float32Array.from({ length: RATE * 2 }, (_, i) =>
  (0.35 * Math.sin((2 * Math.PI * 220 * i) / RATE) + 0.15 * Math.sin((2 * Math.PI * 1300 * i) / RATE)) * (0.6 + 0.4 * Math.sin((2 * Math.PI * 3 * i) / RATE)));

test("squeezing sound and restoring it gives a close match", () => {
  const state = freshState();
  const pieces = [0, 1].map((n) => encode(speechLike.slice(n * RATE, (n + 1) * RATE), state));
  expect(pieces[0].byteLength).toBe(RATE / 2 + 4); // about 8 KB a second
  const back = pieces.flatMap((p) => [...decode(p)]);
  let signal = 0, error = 0;
  speechLike.forEach((s, i) => { signal += s * s; error += (s - back[i]) ** 2; });
  expect(10 * Math.log10(signal / error)).toBeGreaterThan(20);
});

test("a piece plays on its own, and junk does no harm", () => {
  const state = freshState();
  encode(speechLike.slice(0, RATE), state);
  const second = decode(encode(speechLike.slice(RATE), state));
  expect(Math.abs(second[500] - speechLike[RATE + 500])).toBeLessThan(0.05);
  expect(decode(new ArrayBuffer(1))).toHaveLength(0);
  expect(decode(new Uint8Array(20).fill(255).buffer).every(Number.isFinite)).toBe(true);
});

test.each([44_100, 48_000, 16_000])("a %i Hz microphone gives the right length", (rate) => {
  const shrink = downsampler(rate);
  let count = 0;
  for (let i = 0; i < rate * 2; i += 128) count += shrink(new Float32Array(128).fill(0.5)).length;
  expect(Math.abs(count - RATE * 2)).toBeLessThan(200);
});
