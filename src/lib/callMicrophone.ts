const STORAGE_KEY = "suprah:call-microphone";

export interface MicrophoneOption {
  id: string;
  label: string;
}

export function savedMicrophoneId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function rememberMicrophone(id: string) {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

export type MicrophoneProblem = "blocked" | "missing" | "busy" | "unknown";

export const MICROPHONE_PROBLEM_MESSAGES: Record<MicrophoneProblem, string> = {
  blocked: "Allow microphone access for Suprah in your browser, then try again.",
  missing: "We can't find that microphone. Pick another one, or check that it's connected.",
  busy: "Your microphone is being used by another app or call. Close it, then try again.",
  unknown: "We couldn't start your microphone. Try again.",
};

export function microphoneProblem(error: unknown): MicrophoneProblem {
  const name = typeof error === "object" && error !== null && "name" in error ? String((error as { name?: unknown }).name || "") : "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "blocked";
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") return "missing";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  return "unknown";
}

function usedDeviceId(stream: MediaStream, fallback: string): string {
  const track = stream.getAudioTracks()[0];
  const settings = track && typeof track.getSettings === "function" ? track.getSettings() : null;
  return settings?.deviceId || fallback;
}

export async function openMicrophone(deviceId: string, exact = false): Promise<{ stream: MediaStream; deviceId: string; fellBack: boolean }> {
  const media = navigator.mediaDevices;
  if (!deviceId) {
    const stream = await media.getUserMedia({ audio: true });
    return { stream, deviceId: usedDeviceId(stream, ""), fellBack: false };
  }
  try {
    const stream = await media.getUserMedia({ audio: exact ? { deviceId: { exact: deviceId } } : { deviceId } });
    return { stream, deviceId: usedDeviceId(stream, deviceId), fellBack: false };
  } catch (error) {
    const problem = microphoneProblem(error);
    if (problem === "blocked") throw error;
    const stream = await media.getUserMedia({ audio: true });
    if (problem === "missing") rememberMicrophone("");
    return { stream, deviceId: usedDeviceId(stream, ""), fellBack: true };
  }
}

export async function listMicrophones(): Promise<MicrophoneOption[]> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === "audioinput" && device.deviceId)
    .map((device, index) => ({ id: device.deviceId, label: device.label || `Microphone ${index + 1}` }));
}
