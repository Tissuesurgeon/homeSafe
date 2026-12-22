/**
 * IMA ADPCM: 16-bit sound squeezed to 4 bits a sample. Plain code rather than
 * MediaRecorder, because Android and iPhone record formats the other may not play.
 * Each piece carries its own starting state, so a lost one harms nothing else.
 */
export const RATE = 16_000;
const HEADER = 4;

const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107,
  118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894,
  6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
];
const SHIFTS = [-1, -1, -1, -1, 2, 4, 6, 8];
export type State = { value: number; index: number };
export const freshState = (): State => ({ value: 0, index: 0 });
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

function advance(state: State, code: number) {
  const step = STEPS[state.index];
  const size = (step >> 3) + (code & 4 ? step : 0) + (code & 2 ? step >> 1 : 0) + (code & 1 ? step >> 2 : 0);
  state.value = clamp(state.value + (code & 8 ? -size : size), -32768, 32767);
  state.index = clamp(state.index + SHIFTS[code & 7], 0, 88);
}

/** Takes an even number of samples from -1 to 1. Updates `state` for the next piece. */
export function encode(samples: Float32Array, state: State): ArrayBuffer {
  const out = new Uint8Array(HEADER + (samples.length >> 1));
  const view = new DataView(out.buffer);
  view.setInt16(0, state.value, true);
  view.setUint8(2, state.index);
  for (let i = 0; i < (samples.length & ~1); i++) {
    const step = STEPS[state.index];
    let gap = Math.round(clamp(samples[i], -1, 1) * 32767) - state.value;
    let code = 0;
    if (gap < 0) { code = 8; gap = -gap; }
    if (gap >= step) { code |= 4; gap -= step; }
    if (gap >= step >> 1) { code |= 2; gap -= step >> 1; }
    if (gap >= step >> 2) code |= 1;
    advance(state, code);
    out[HEADER + (i >> 1)] |= i & 1 ? code << 4 : code;
  }
  return out.buffer;
}

export function decode(bytes: ArrayBuffer): Float32Array<ArrayBuffer> {
  if (bytes.byteLength < HEADER) return new Float32Array(0);
  const view = new DataView(bytes);
  const state = { value: view.getInt16(0, true), index: clamp(view.getUint8(2), 0, 88) };
  const samples = new Float32Array((bytes.byteLength - HEADER) * 2);
  for (let i = 0; i < samples.length; i++) {
    const pair = view.getUint8(HEADER + (i >> 1));
    advance(state, i & 1 ? pair >> 4 : pair & 15);
    samples[i] = state.value / 32768;
  }
  return samples;
}

/** Averages the microphone's rate down to RATE, keeping its place between blocks. */
export function downsampler(from: number) {
  const ratio = from / RATE;
  let held: number[] = [];
  let offset = 0;
  return (input: Float32Array): number[] => {
    for (const s of input) held.push(s);
    const out: number[] = [];
    while (Math.ceil(offset + ratio) <= held.length) {
      const start = Math.floor(offset);
      const end = Math.max(start + 1, Math.floor(offset + ratio));
      let sum = 0;
      for (let i = start; i < end; i++) sum += held[i];
      out.push(sum / (end - start));
      offset += ratio;
    }
    const used = Math.floor(offset);
    held = held.slice(used);
    offset -= used;
    return out;
  };
}
