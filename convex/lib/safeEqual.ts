/** Compares two strings without stopping at the first difference. */
export function safeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < left.length; i++) {
    diff |= left[i] ^ (right[i % (right.length || 1)] ?? 0);
  }
  return diff === 0;
}
