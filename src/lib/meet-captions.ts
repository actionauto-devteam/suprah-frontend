import type { TranscriptEvent } from 'amazon-chime-sdk-js';

export type CaptionStatus = 'off' | 'starting' | 'on' | 'stopping' | 'interrupted' | 'failed';
export type CaptionBlocker = 'unsupported' | 'denied' | 'unavailable';
export type CaptionSource = 'chime' | 'speech';

export interface CaptionLine {
  id: string;
  resultId: string;
  speakerId: string;
  attendeeId: string;
  speakerName?: string;
  text: string;
  partial: boolean;
  updatedAt: number;
  startTimeMs: number;
  source?: CaptionSource;
}

export function updateCaptionLines(previous: CaptionLine[], event: TranscriptEvent, now: number): CaptionLine[] {
  if (!('results' in event)) return previous;
  let next = previous;
  for (const result of event.results) {
    if (!result.resultId || next.some((line) => line.resultId === result.resultId && !line.partial)) continue;
    const alternative = result.alternatives?.[0];
    if (!alternative?.transcript?.trim()) continue;
    const groups: { speakerId: string; attendeeId: string; words: string[] }[] = [];
    for (const item of alternative.items ?? []) {
      const attendeeId = item.attendee?.attendeeId || groups.at(-1)?.attendeeId || '';
      const externalId = item.attendee?.externalUserId || '';
      const speakerId = externalId.split('#')[0]
        || (groups.at(-1)?.attendeeId === attendeeId ? groups.at(-1)?.speakerId : '') || '';
      let group = groups.at(-1);
      if (!group || group.attendeeId !== attendeeId) {
        group = { speakerId, attendeeId, words: [] };
        groups.push(group);
      }
      group.words.push(item.content || '');
    }
    if (!groups.length) groups.push({ speakerId: '', attendeeId: '', words: [] });
    const lines = groups.map((group, index): CaptionLine => ({
      id: `${result.resultId}:${index}`, resultId: result.resultId,
      speakerId: group.speakerId, attendeeId: group.attendeeId,
      text: groups.length === 1 ? alternative.transcript.trim()
        : group.words.join(' ').replace(/\s+([,.!?;:])/g, '$1').trim(),
      partial: result.isPartial, updatedAt: now, startTimeMs: result.startTimeMs,
      source: 'chime',
    })).filter((line) => line.text);
    next = [...next.filter((line) => line.resultId !== result.resultId), ...lines];
  }
  return dedupeCaptionLines([...next].sort((a, b) => a.startTimeMs - b.startTimeMs));
}

export interface SpeechResultEvent {
  resultIndex?: number;
  results: ArrayLike<{ isFinal: boolean; 0?: { transcript?: string } }>;
}

export interface SpeechCaptionUpdate {
  id: string;
  text: string;
  partial: boolean;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

interface SpeechHost {
  SpeechRecognition?: SpeechCtor;
  webkitSpeechRecognition?: SpeechCtor;
}

/** Browser speech recognition, when this device can turn the microphone into text. */
export function speechRecognitionConstructor(scope?: SpeechHost | null): SpeechCtor | null {
  const target = scope === undefined
    ? (typeof window === 'undefined' ? null : window as unknown as SpeechHost)
    : scope;
  if (!target) return null;
  return target.SpeechRecognition || target.webkitSpeechRecognition || null;
}

export function readSpeechTranscript(event: SpeechResultEvent): { finalText: string; interimText: string } {
  let finalText = '';
  let interimText = '';
  const start = event.resultIndex ?? 0;
  for (let index = start; index < event.results.length; index += 1) {
    const result = event.results[index];
    const transcript = (result?.[0]?.transcript || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!transcript) continue;
    if (result.isFinal) finalText = `${finalText} ${transcript}`.trim();
    else interimText = `${interimText} ${transcript}`.trim();
  }
  return { finalText: finalText.slice(0, 500), interimText: interimText.slice(0, 500) };
}

/** Errors that should stop recognition until the person tries again. `no-speech` and `aborted` are recoverable. */
export function speechCaptionBlocker(error: string): CaptionBlocker | null {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'denied';
    case 'audio-capture':
    case 'network':
      return 'unavailable';
    case 'language-not-supported':
      return 'unsupported';
    default:
      return null;
  }
}

export type SpeechCaptionFailure = 'ignore' | 'gesture' | 'retry' | CaptionBlocker;

/**
 * A recognizer started from a data-channel message is not a click. Chrome often
 * reports `not-allowed` for that even when the microphone is already allowed,
 * and `audio-capture` when the meeting is already using the microphone.
 * Those have to be retried. A click that is still denied is a real permission block.
 */
export function speechCaptionFailure(error: string, userGesture: boolean): SpeechCaptionFailure {
  switch (error) {
    case 'no-speech':
    case 'aborted':
    case 'bad-grammar':
      return 'ignore';
    case 'audio-capture':
    case 'network':
      return 'retry';
    case 'not-allowed':
    case 'service-not-allowed':
      return userGesture ? 'denied' : 'gesture';
    case 'language-not-supported':
      return 'unsupported';
    default:
      return 'ignore';
  }
}

const captionKey = (text: string) => text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();

/** Hide the same phrase when server transcription and a peer caption both deliver it. */
export function dedupeCaptionLines(lines: CaptionLine[]): CaptionLine[] {
  const kept: CaptionLine[] = [];
  for (const line of lines) {
    const key = captionKey(line.text);
    if (!key) continue;
    const duplicate = kept.some((other) => {
      if ((other.source ?? 'chime') === (line.source ?? 'chime')) return false;
      const otherKey = captionKey(other.text);
      if (!otherKey || otherKey !== key) {
        if (!otherKey) return false;
        const recent = Math.abs(other.updatedAt - line.updatedAt) <= 10_000;
        if (!recent) return false;
        const shorter = key.length < otherKey.length ? key : otherKey;
        const longer = key.length < otherKey.length ? otherKey : key;
        return shorter.length >= 12 && longer.includes(shorter);
      }
      return true;
    });
    if (!duplicate) kept.push(line);
  }
  return kept.slice(-20);
}

const cleanCaptionText = (value: string) => value
  .replace(/[\u0000-\u001F\u007F]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 500);

/** Merge one shared caption into the visible list. A late partial cannot replace text that already finalized. */
export function applySharedCaption(previous: CaptionLine[], incoming: CaptionLine, now: number): CaptionLine[] {
  const text = cleanCaptionText(incoming.text || '');
  if (!incoming.id || !text) return previous;
  const existing = previous.find((line) => line.id === incoming.id);
  if (existing && !existing.partial && incoming.partial) return previous;
  const line: CaptionLine = {
    ...incoming,
    text,
    partial: incoming.partial,
    updatedAt: now,
    startTimeMs: existing?.startTimeMs ?? incoming.startTimeMs ?? now,
    source: incoming.source ?? 'speech',
  };
  return dedupeCaptionLines([...previous.filter((item) => item.id !== line.id), line]
    .sort((a, b) => a.startTimeMs - b.startTimeMs));
}

export type CaptionSignal =
  | { kind: 'want'; on: boolean }
  | { kind: 'line'; caption: CaptionLine };

/** Parse a room data-channel payload. Anything unexpected is ignored. */
export function parseCaptionSignal(payload: unknown, senderAttendeeId: string, now: number): CaptionSignal | null {
  if (!payload || typeof payload !== 'object' || !senderAttendeeId) return null;
  const body = payload as Record<string, unknown>;
  if (body.t === 'caption-want') return { kind: 'want', on: body.on === true };
  if (body.t !== 'caption') return null;
  if (typeof body.id !== 'string' || body.id.length < 1 || body.id.length > 80) return null;
  if (typeof body.text !== 'string') return null;
  const text = cleanCaptionText(body.text);
  if (!text) return null;
  const speakerName = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  const speakerId = typeof body.speakerId === 'string' ? body.speakerId.slice(0, 120) : '';
  const id = `${senderAttendeeId}:${body.id}`.slice(0, 200);
  return {
    kind: 'line',
    caption: {
      id,
      resultId: id,
      speakerId,
      attendeeId: senderAttendeeId,
      speakerName,
      text,
      partial: body.partial === true,
      updatedAt: now,
      startTimeMs: now,
      source: 'speech',
    },
  };
}

export interface SpeechCaptionController {
  start: (userGesture?: boolean) => void;
  stop: () => void;
  /** Allow another attempt after a permission or device failure. */
  retry: () => void;
  readonly active: boolean;
}

export function createSpeechCaptionController(options: {
  getConstructor: () => SpeechCtor | null;
  onUpdate: (update: SpeechCaptionUpdate) => void;
  onBlocked: (reason: CaptionBlocker) => void;
  onListening: () => void;
  /** The microphone is busy or the speech service blipped. Try again; do not give up. */
  onRetryable?: (reason: 'audio-capture' | 'network') => void;
  /** Automatic start was rejected. The next click in the meeting can start it. */
  onNeedsGesture?: () => void;
  schedule?: (fn: () => void, delayMs: number) => void;
}): SpeechCaptionController {
  let recognition: SpeechRecognitionLike | null = null;
  let stopped = true;
  let blocked: CaptionBlocker | null = null;
  let utterance = 0;
  let pending: (() => void) | null = null;
  const prefix = `s${Math.random().toString(36).slice(2, 10)}`;
  const schedule = options.schedule ?? ((fn, delayMs) => { setTimeout(fn, delayMs); });

  const stop = () => {
    stopped = true;
    pending = null;
    const current = recognition;
    recognition = null;
    if (!current) return;
    current.onresult = null;
    current.onerror = null;
    current.onend = null;
    try { current.abort(); } catch { try { current.stop(); } catch { /* already stopped */ } }
  };

  const begin = (userGesture = false) => {
    if (blocked || (!stopped && recognition)) return;
    const Ctor = options.getConstructor();
    if (!Ctor) {
      blocked = 'unsupported';
      options.onBlocked('unsupported');
      return;
    }
    stopped = false;
    const rec = new Ctor();
    recognition = rec;
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      if (stopped || recognition !== rec) return;
      const { finalText, interimText } = readSpeechTranscript(event);
      if (finalText) {
        options.onUpdate({ id: `${prefix}-${utterance}`, text: finalText, partial: false });
        utterance += 1;
      }
      if (interimText) options.onUpdate({ id: `${prefix}-${utterance}`, text: interimText, partial: true });
    };
    rec.onerror = (event) => {
      if (stopped || recognition !== rec) return;
      const failure = speechCaptionFailure(event.error || '', userGesture);
      if (failure === 'ignore') return;
      stopped = true;
      try { rec.abort(); } catch { /* ignore */ }
      if (failure === 'gesture') {
        options.onNeedsGesture?.();
        return;
      }
      if (failure === 'retry') {
        options.onRetryable?.(event.error === 'network' ? 'network' : 'audio-capture');
        return;
      }
      blocked = failure;
      options.onBlocked(failure);
    };
    rec.onend = () => {
      if (recognition === rec) recognition = null;
      if (stopped || blocked) return;
      pending = () => { if (!stopped && !blocked) begin(false); };
      schedule(() => { const run = pending; pending = null; run?.(); }, 300);
    };
    try {
      rec.start();
      options.onListening();
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'InvalidStateError') return;
      blocked = 'unavailable';
      stopped = true;
      recognition = null;
      options.onBlocked('unavailable');
    }
  };

  return {
    start: begin,
    stop,
    retry() { blocked = null; },
    get active() { return !stopped && Boolean(recognition); },
  };
}
