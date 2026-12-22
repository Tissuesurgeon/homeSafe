import { decode, downsampler, encode, freshState, RATE } from "./codec";

export type MicProblem = "blocked" | "missing" | "unsupported" | "failed";
export type Mic = { stop: () => void };

const WORKLET = `registerProcessor("tap", class extends AudioWorkletProcessor {
  process([input]) { if (input[0]) this.port.postMessage(input[0].slice()); return true; }
});`;

/**
 * Starts the microphone. Call it from a tap: phones refuse sound otherwise.
 * `onPiece` gets one second of sound at a time, `onLevel` a loudness from 0 to 1.
 */
export async function openMic(on: {
  piece: (bytes: ArrayBuffer) => void; level: (level: number) => void; ended: () => void;
}): Promise<Mic | MicProblem> {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) return "unsupported";
  const context = new AudioContext();
  let stream: MediaStream | undefined;
  const close = () => {
    stream?.getTracks().forEach((t) => t.stop());
    if (context.state !== "closed") void context.close();
  };
  try {
    // Room sound matters here, so the phone mustn't filter it out as noise.
    const asked = navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    });
    void context.resume();
    stream = await asked;
    const module = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    try { await context.audioWorklet.addModule(module); } finally { URL.revokeObjectURL(module); }
    const tap = new AudioWorkletNode(context, "tap", { numberOfOutputs: 1 });
    const silent = context.createGain();
    silent.gain.value = 0;
    // Some browsers only run a node that leads to the speakers.
    context.createMediaStreamSource(stream).connect(tap).connect(silent).connect(context.destination);

    const shrink = downsampler(context.sampleRate);
    const state = freshState();
    let waiting: number[] = [];
    tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      waiting.push(...shrink(data));
      if (waiting.length < RATE) return;
      const second = Float32Array.from(waiting.slice(0, RATE));
      waiting = waiting.slice(RATE);
      on.level(loudness(second));
      on.piece(encode(second, state));
    };
    stream.getAudioTracks()[0].addEventListener("ended", on.ended);
    return { stop: close };
  } catch (error) {
    close();
    const name = (error as DOMException)?.name;
    if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
    return name === "NotFoundError" ? "missing" : "failed";
  }
}

export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.min(1, Math.sqrt(sum / Math.max(1, samples.length)) * 5);
}

/** Plays pieces back to back. Create it from a tap. */
export function openSpeaker() {
  // Without this, an iPhone's silent switch would mute the call.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) try { session.type = "playback"; } catch { /* not supported */ }
  const context = new AudioContext();
  const wake = () => void context.resume();
  wake();
  document.addEventListener("visibilitychange", wake);
  let next = 0;
  return {
    play(bytes: ArrayBuffer): number {
      const samples = decode(bytes);
      if (!samples.length) return 0;
      const buffer = context.createBuffer(1, samples.length, RATE);
      buffer.copyToChannel(samples, 0);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      // After a gap, wait a moment so small delays don't cause clicks.
      if (next < context.currentTime) next = context.currentTime + 0.3;
      // Far behind after a weak signal: play a little faster until caught up.
      const speed = next - context.currentTime > 3 ? 1.25 : 1;
      source.playbackRate.value = speed;
      source.start(next);
      next += buffer.duration / speed;
      return loudness(samples);
    },
    close() {
      document.removeEventListener("visibilitychange", wake);
      if (context.state !== "closed") void context.close();
    },
  };
}
