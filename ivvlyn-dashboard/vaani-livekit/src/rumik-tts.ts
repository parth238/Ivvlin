import { AudioFrame } from '@livekit/rtc-node';
import { randomUUID } from 'node:crypto';
import { tts, type APIConnectOptions } from '@livekit/agents';

const SAMPLE_RATE = 24_000;
const model = process.env.RUMIK_TTS_MODEL?.trim() || 'mulberry';
const apiKey = process.env.RUMIK_API_KEY?.trim();
const speaker = process.env.RUMIK_MULBERRY_SPEAKER?.trim();

function speechText(value: string) {
  return value
    .replace(/^\s*\[(brightly|warmly|curious|reassuringly|gently|lightly|happily|happy|neutral)\]\s*/gi, '')
    .replace(/\[\w+\]/g, '')
    .replace(/<\w+>/g, '')
    .replace(/\bLIG\b/gi, 'L I G')
    .replace(/\bcommercials\b/gi, 'commercial')
    .replace(/\bplots\b/gi, 'plots').replace(/\bplot\b/gi, 'plot')
    .replace(/\bproperties\b/gi, 'properties').replace(/\bproperty\b/gi, 'property')
    .replace(/\bflats\b/gi, 'flats').replace(/\bflat\b/gi, 'flat')
    .replace(/\bcommercial\b/gi, 'commercial').replace(/\bresidential\b/gi, 'residential')
    .replace(/\bfloors\b/gi, 'फ्लोर्स').replace(/\bfloor\b/gi, 'फ्लोर')
    .replace(/\bdhanyava?d\b/gi, 'धन्यवाद').replace(/\bBHK\b/g, 'बी एच के').replace(/\bRERA\b/g, 'रेरा')
    .replace(/\bsq\.?\s*ft\.?\b/gi, 'square feet').replace(/\b(?:2|two)\s+minutes?\b/gi, 'दो मिनट').replace(/₹\s*/g, 'रुपये ');
}

function mulberryDescription() {
  return 'an exceptionally natural, energetic and charming 26-year-old Indian woman sales advisor named Vaani; she speaks in fluent, lively Hinglish with a bright, smiling, and enthusiastic personality; she takes natural subtle micro-breaths, uses light cheerful chuckles, and speaks with genuine confidence, warmth, and respectful Indian friendliness; her tone is upbeat, quick-witted, and engaging, never robotic, sluggish, or flat; pronounce residential, commercial, flat, flats, and plot in standard Indian English; plot must start with the consonant blend /pl/ (never /flot/)';
}

import { WebSocket } from 'ws';

function getRumikApiKey(): string {
  return process.env.RUMIK_API_KEY?.trim() || '';
}

async function mintRumik(text: string, signal: AbortSignal, onChunk: (chunk: ArrayBuffer) => void): Promise<void> {
  const currentKey = getRumikApiKey();
  if (!currentKey) throw new Error('RUMIK_API_KEY is not configured on the LiveKit agent.');
  const speakable = speechText(text);
  // Mint a websocket session so the first PCM chunk can reach LiveKit while
  // Rumik is still generating the rest of the sentence.
  const mint = await fetch('https://silk-api.rumik.ai/v1/tts/ws-connect', {
    method: 'POST',
    headers: { Authorization: `Bearer ${currentKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      text: speakable,
    }),
    signal,
  });
  const session = await mint.json() as { ws_url?: string; token?: string; error?: string };
  if (!mint.ok || !session.ws_url || !session.token) throw new Error(session.error || 'Rumik stream could not be created.');
  const socket = new WebSocket(`${session.ws_url}${session.ws_url.includes('?') ? '&' : '?'}token=${encodeURIComponent(session.token)}`);
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', abort);
      try { socket.close(); } catch { /* Ignore */ }
      error ? reject(error) : resolve();
    };
    const abort = () => finish();
    signal.addEventListener('abort', abort, { once: true });
    socket.on('open', () => {
      socket.send(JSON.stringify({
        text: speakable,
        ...(model === 'mulberry' && speaker ? { speaker, f0_up_key: 0 } : {}),
        ...(model === 'mulberry' ? { description: mulberryDescription() } : {}),
      }));
    });
    socket.on('error', (err) => finish(err instanceof Error ? err : new Error('Rumik websocket failed.')));
    socket.on('close', () => finish());
    socket.on('message', (data: Buffer | ArrayBuffer | string, isBinary: boolean) => {
      if (!isBinary) {
        try {
          const textMsg = typeof data === 'string' ? data : data.toString('utf8');
          const parsed = JSON.parse(textMsg) as { type?: string };
          if (parsed.type === 'done') finish();
        } catch { /* Ignore non-json control frames. */ }
        return;
      }
      if (Buffer.isBuffer(data)) {
        if (!signal.aborted && data.byteLength) {
          const ab = new Uint8Array(data).buffer as ArrayBuffer;
          onChunk(ab);
        }
      } else if (data instanceof ArrayBuffer) {
        if (!signal.aborted && data.byteLength) onChunk(data);
      }
    });
  });
}

class RumikStream extends tts.SynthesizeStream {
  label = 'rumik';

  constructor(owner: tts.TTS, connOptions?: APIConnectOptions) { super(owner, connOptions); }

  protected async run() {
    let text = '';
    for await (const value of this.input) {
      if (value === tts.SynthesizeStream.FLUSH_SENTINEL) {
        if (text.trim()) await this.emitAudio(text);
        text = '';
      } else text += value;
    }
    if (text.trim()) await this.emitAudio(text);
    this.queue.put(tts.SynthesizeStream.END_OF_STREAM);
  }

  private async emitAudio(text: string) {
    this.markStarted();
    const requestId = randomUUID();
    const segmentId = randomUUID();
    let pending: Int16Array | null = null;
    let oddByte: number | null = null;
    await mintRumik(text, this.abortSignal, (chunk) => {
      const bytes = new Uint8Array(chunk);
      const joined = oddByte === null ? bytes : new Uint8Array([oddByte, ...bytes]);
      oddByte = joined.byteLength % 2 ? (joined[joined.byteLength - 1] ?? null) : null;
      const usable = joined.byteLength - (joined.byteLength % 2);
      if (!usable) return;
      const current = new Int16Array(joined.buffer, joined.byteOffset, usable / 2).slice();
      if (pending) this.queue.put({ requestId, segmentId, frame: new AudioFrame(pending, SAMPLE_RATE, 1, pending.length), deltaText: text, final: false });
      pending = current;
    });
    const finalFrame = pending as Int16Array | null;
    if (finalFrame !== null) this.queue.put({ requestId, segmentId, frame: new AudioFrame(finalFrame, SAMPLE_RATE, 1, finalFrame.length), deltaText: text, final: true });
  }
}

class RumikChunkedStream extends tts.ChunkedStream {
  label = 'rumik';

  constructor(text: string, owner: tts.TTS, connOptions?: APIConnectOptions, abortSignal?: AbortSignal) {
    super(text, owner, connOptions, abortSignal);
  }

  protected async run() {
    const requestId = randomUUID();
    const segmentId = randomUUID();
    let pending: Int16Array | null = null;
    let oddByte: number | null = null;
    await mintRumik(this.inputText, this.abortSignal, (chunk) => {
      const bytes = new Uint8Array(chunk);
      const joined = oddByte === null ? bytes : new Uint8Array([oddByte, ...bytes]);
      oddByte = joined.byteLength % 2 ? (joined[joined.byteLength - 1] ?? null) : null;
      const usable = joined.byteLength - (joined.byteLength % 2);
      if (!usable) return;
      const current = new Int16Array(joined.buffer, joined.byteOffset, usable / 2).slice();
      if (pending) this.queue.put({ requestId, segmentId, frame: new AudioFrame(pending, SAMPLE_RATE, 1, pending.length), deltaText: this.inputText, final: false });
      pending = current;
    });
    const finalFrame = pending as Int16Array | null;
    if (finalFrame !== null) {
      this.queue.put({ requestId, segmentId, frame: new AudioFrame(finalFrame, SAMPLE_RATE, 1, finalFrame.length), deltaText: this.inputText, final: true });
    }
  }
}

export class RumikTTS extends tts.TTS {
  label = 'rumik';

  constructor() { super(SAMPLE_RATE, 1, { streaming: true }); }
  override get model() { return model; }
  override get provider() { return 'rumik'; }
  override synthesize(text: string, connOptions?: APIConnectOptions, abortSignal?: AbortSignal) { return new RumikChunkedStream(text, this, connOptions, abortSignal); }
  override stream(options?: { connOptions?: APIConnectOptions }) { return new RumikStream(this, options?.connOptions); }
}
