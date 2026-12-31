/**
 * Applies the room audio policy from `clientAudio` on this device's microphone.
 * Anyone in the room can change the policy; there is no per-person opt-out.
 *
 * Order: browser constraints, Amazon Chime Voice Focus when it can load,
 * then the compressor / makeup gain from the policy. None of this rejoins
 * the meeting. Echo reduction is requested when the Chime room is created;
 * changing it later waits for the next media room (`echoReductionTiming`).
 */

export interface VolumeLevelingPolicy {
  enabled: boolean;
  targetRms?: number;
  maxGainDb?: number;
  compressor?: { threshold: number; knee: number; ratio: number; attack: number; release: number };
}

export interface ClientAudioPolicy {
  noiseSuppression: boolean;
  autoGainControl: boolean;
  echoCancellation: boolean;
  voiceFocus: boolean;
  echoReduction: boolean;
  volumeLeveling: VolumeLevelingPolicy;
}

export interface RoomAudioFlags {
  noiseCancellation: boolean;
  volumeLeveling: boolean;
  echoReduction: boolean;
  echoReductionTiming: "on-create" | "next-chime-room" | null;
  clientAudio: ClientAudioPolicy;
}

export type MicPath = "voice-focus" | "browser" | "off";

/** Matches the backend default: every flag on. */
export const DEFAULT_CLIENT_AUDIO: ClientAudioPolicy = {
  noiseSuppression: true,
  autoGainControl: true,
  echoCancellation: true,
  voiceFocus: true,
  echoReduction: true,
  volumeLeveling: {
    enabled: true,
    targetRms: 0.08,
    maxGainDb: 12,
    compressor: { threshold: -24, knee: 18, ratio: 6, attack: 0.003, release: 0.25 },
  },
};

export const DEFAULT_ROOM_AUDIO: RoomAudioFlags = {
  noiseCancellation: true,
  volumeLeveling: true,
  echoReduction: true,
  echoReductionTiming: null,
  clientAudio: DEFAULT_CLIENT_AUDIO,
};

type VoiceFocusTransformer = {
  createTransformDevice: (deviceId: string) => Promise<{
    createAudioNode?: (context: AudioContext) => Promise<{ start: AudioNode; end: AudioNode } | undefined>;
  } | undefined>;
};

let transformerPromise: Promise<VoiceFocusTransformer | null> | null = null;
const liveAudioContexts = new Set<AudioContext>();

/** Resume every room AudioContext after the tab or app was backgrounded. */
export function resumeMeetingAudioContexts(): void {
  for (const ctx of liveAudioContexts) {
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  }
}

/** True when a Voice Focus or compressor graph was closed while the page was away. */
export function meetingAudioGraphNeedsRebuild(): boolean {
  for (const ctx of liveAudioContexts) {
    if (ctx.state === "closed") return true;
  }
  return false;
}

function rememberAudioContext(ctx: AudioContext): AudioContext {
  liveAudioContexts.add(ctx);
  return ctx;
}

function forgetAudioContext(ctx: AudioContext): void {
  liveAudioContexts.delete(ctx);
}

async function voiceFocusTransformer(): Promise<VoiceFocusTransformer | null> {
  if (!transformerPromise) {
    transformerPromise = (async () => {
      try {
        const mod = await import("amazon-chime-sdk-js") as {
          VoiceFocusDeviceTransformer?: {
            isSupported: () => Promise<boolean>;
            create: (spec?: { variant?: string }) => Promise<VoiceFocusTransformer>;
          };
        };
        const Factory = mod.VoiceFocusDeviceTransformer;
        if (!Factory || !(await Factory.isSupported())) return null;
        return await Factory.create({ variant: "c20" });
      } catch {
        return null;
      }
    })();
  }
  return transformerPromise;
}

export interface PreparedMic {
  device: unknown;
  path: MicPath;
  stop: () => void;
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function micConstraints(deviceId: string, policy: ClientAudioPolicy): MediaTrackConstraints {
  return {
    deviceId: deviceId ? { exact: deviceId } : undefined,
    noiseSuppression: policy.noiseSuppression,
    echoCancellation: policy.echoCancellation,
    autoGainControl: policy.autoGainControl,
  };
}

function audioContext(): AudioContext | null {
  const Ctx = window.AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctx ? rememberAudioContext(new Ctx()) : null;
}

/** Build the microphone Chime should send. `stop` releases the Web Audio graph. */
export async function openRoomMicrophone(deviceId: string, policy: ClientAudioPolicy): Promise<PreparedMic> {
  const path: MicPath = policy.noiseSuppression || policy.voiceFocus ? "browser" : "off";

  // Voice Focus is a Chime transform device. Chime feeds the microphone into it.
  // A custom graph around that device is silent unless the mic is connected to
  // the node's input, so a failed graph falls back to the device itself.
  if (policy.voiceFocus) {
    const transformer = await voiceFocusTransformer();
    if (transformer) {
      try {
        const focused = await transformer.createTransformDevice(deviceId);
        if (focused) {
          if (policy.volumeLeveling.enabled) {
            const leveled = await levelVoiceFocus(deviceId, focused, policy);
            if (leveled) return leveled;
          }
          return { device: focused, path: "voice-focus", stop: () => undefined };
        }
      } catch { /* browser constraints still apply */ }
    }
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(deviceId, policy) });
  } catch {
    return { device: deviceId, path, stop: () => undefined };
  }
  const release = () => stream.getTracks().forEach((track) => track.stop());
  if (!policy.volumeLeveling.enabled) {
    return { device: stream, path, stop: release };
  }
  const graph = await compressStream(stream, policy);
  if (!graph) return { device: stream, path, stop: release };
  return {
    device: graph.stream,
    path,
    stop: () => {
      graph.stop();
      release();
    },
  };
}

async function levelVoiceFocus(
  deviceId: string,
  focused: { createAudioNode?: (context: AudioContext) => Promise<{ start: AudioNode; end: AudioNode } | undefined> },
  policy: ClientAudioPolicy,
): Promise<PreparedMic | null> {
  if (!focused.createAudioNode) return null;
  const ctx = audioContext();
  if (!ctx) return null;
  let stream: MediaStream | null = null;
  try {
    if (ctx.state === "suspended") await ctx.resume();
    if (ctx.state !== "running") throw new Error("AudioContext suspended");
    stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(deviceId, policy) });
    const graph = await focused.createAudioNode(ctx);
    if (!graph?.start || !graph?.end) throw new Error("Voice Focus node has no input");
    // The node does not open the microphone. Without this connection its
    // output is silence and the room hears nobody.
    const source = ctx.createMediaStreamSource(stream);
    source.connect(graph.start);
    const dest = ctx.createMediaStreamDestination();
    const stopLevel = connectLeveler(ctx, graph.end, dest, policy);
    const captured = stream;
    return {
      device: dest.stream,
      path: "voice-focus",
      stop: () => {
        stopLevel();
        captured.getTracks().forEach((track) => track.stop());
        forgetAudioContext(ctx);
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    stream?.getTracks().forEach((track) => track.stop());
    forgetAudioContext(ctx);
    void ctx.close().catch(() => undefined);
    return null;
  }
}

async function compressStream(stream: MediaStream, policy: ClientAudioPolicy): Promise<{ stream: MediaStream; stop: () => void } | null> {
  const ctx = audioContext();
  if (!ctx) return null;
  try {
    if (ctx.state === "suspended") await ctx.resume();
    if (ctx.state !== "running") throw new Error("AudioContext suspended");
    const source = ctx.createMediaStreamSource(stream);
    const dest = ctx.createMediaStreamDestination();
    const stopLevel = connectLeveler(ctx, source, dest, policy);
    return {
      stream: dest.stream,
      stop: () => {
        stopLevel();
        forgetAudioContext(ctx);
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    forgetAudioContext(ctx);
    void ctx.close().catch(() => undefined);
    return null;
  }
}

/** Compressor, then makeup gain aimed at targetRms and capped by maxGainDb. */
function connectLeveler(ctx: AudioContext, source: AudioNode, dest: AudioNode, policy: ClientAudioPolicy): () => void {
  const leveling = policy.volumeLeveling;
  const settings = leveling.compressor;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = num(settings?.threshold, -24);
  compressor.knee.value = num(settings?.knee, 18);
  compressor.ratio.value = num(settings?.ratio, 6);
  compressor.attack.value = num(settings?.attack, 0.003);
  compressor.release.value = num(settings?.release, 0.25);
  const makeup = ctx.createGain();
  const maxGain = Math.pow(10, num(leveling.maxGainDb, 12) / 20);
  makeup.gain.value = 1;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 2;
  limiter.ratio.value = 18;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.08;
  source.connect(compressor);
  compressor.connect(makeup);
  makeup.connect(limiter);
  limiter.connect(dest);

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  makeup.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const target = num(leveling.targetRms, 0.08);
  const timer = window.setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    const rms = Math.sqrt(sum / samples.length);
    if (rms < 0.002) return;
    const next = Math.min(maxGain, Math.max(0.5, target / rms));
    makeup.gain.setTargetAtTime(next, ctx.currentTime, 0.2);
  }, 200);
  return () => window.clearInterval(timer);
}

export function parseRoomAudio(raw: unknown): RoomAudioFlags | null {
  if (!raw || typeof raw !== "object") return null;
  const audio = raw as Partial<RoomAudioFlags> & { clientAudio?: Partial<ClientAudioPolicy> };
  const client = audio.clientAudio;
  if (!client || typeof client !== "object") return null;
  const leveling = client.volumeLeveling;
  const enabled = Boolean(leveling && leveling.enabled !== false && audio.volumeLeveling !== false);
  return {
    noiseCancellation: audio.noiseCancellation !== false,
    volumeLeveling: audio.volumeLeveling !== false,
    echoReduction: audio.echoReduction !== false,
    echoReductionTiming: audio.echoReductionTiming === "next-chime-room" || audio.echoReductionTiming === "on-create"
      ? audio.echoReductionTiming
      : null,
    clientAudio: {
      noiseSuppression: client.noiseSuppression !== false,
      autoGainControl: client.autoGainControl !== false,
      echoCancellation: client.echoCancellation !== false,
      voiceFocus: client.voiceFocus !== false,
      echoReduction: client.echoReduction !== false,
      volumeLeveling: enabled
        ? {
            enabled: true,
            targetRms: num(leveling?.targetRms, 0.08),
            maxGainDb: num(leveling?.maxGainDb, 12),
            compressor: {
              threshold: num(leveling?.compressor?.threshold, -24),
              knee: num(leveling?.compressor?.knee, 18),
              ratio: num(leveling?.compressor?.ratio, 6),
              attack: num(leveling?.compressor?.attack, 0.003),
              release: num(leveling?.compressor?.release, 0.25),
            },
          }
        : { enabled: false },
    },
  };
}
