import { afterEach, describe, expect, it, vi } from 'vitest';
import { EchoSoundEngine } from './soundEngine';

function makeFakeAudioParam(initial = 0) {
  const param = {
    value: initial,
    setValueAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    linearRampToValueAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    exponentialRampToValueAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    setTargetAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    cancelScheduledValues: vi.fn(),
  };
  return param;
}

function createFakeAudioContext(initialState: AudioContextState = 'running') {
  const startedSources: Array<{
    buffer: unknown;
    loop: boolean;
    started: boolean;
    stopped: boolean;
    onended: (() => void) | null;
  }> = [];

  const ctx = {
    state: initialState as AudioContextState,
    currentTime: 1.0,
    destination: {},
    onstatechange: null as (() => void) | null,
    resume: vi.fn(async () => {
      ctx.state = 'running';
      ctx.onstatechange?.();
    }),
    createDynamicsCompressor: vi.fn(() => ({
      threshold: makeFakeAudioParam(-5),
      knee: makeFakeAudioParam(10),
      ratio: makeFakeAudioParam(5),
      attack: makeFakeAudioParam(0.004),
      release: makeFakeAudioParam(0.12),
      connect: vi.fn(),
    })),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: makeFakeAudioParam(1000),
      Q: makeFakeAudioParam(0.5),
      connect: vi.fn(),
    })),
    createGain: vi.fn(() => ({
      gain: makeFakeAudioParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBufferSource: vi.fn(() => {
      const record = {
        buffer: null as unknown,
        loop: false,
        started: false,
        stopped: false,
        onended: null as (() => void) | null,
      };
      startedSources.push(record);
      return {
        get buffer() {
          return record.buffer;
        },
        set buffer(v: unknown) {
          record.buffer = v;
        },
        get loop() {
          return record.loop;
        },
        set loop(v: boolean) {
          record.loop = v;
        },
        playbackRate: makeFakeAudioParam(1),
        get onended() {
          return record.onended;
        },
        set onended(fn: (() => void) | null) {
          record.onended = fn;
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(() => {
          record.started = true;
        }),
        stop: vi.fn(() => {
          record.stopped = true;
        }),
      };
    }),
    decodeAudioData: vi.fn(async (ab: ArrayBuffer) => ({ byteLength: ab.byteLength }) as unknown as AudioBuffer),
  };

  return { ctx, startedSources };
}

describe('EchoSoundEngine', () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    vi.useRealTimers();
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      globalThis.window = originalWindow;
    }
    globalThis.fetch = originalFetch;
  });

  it('never recurses infinitely when onRunning invokes startOpeningCinemaBed and playOpeningCinemaBeat', async () => {
    vi.useFakeTimers();
    const { ctx, startedSources } = createFakeAudioContext('running');
    const fetchedUrls: string[] = [];

    (globalThis as Record<string, unknown>).window = {
      AudioContext: vi.fn(() => ctx),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      fetchedUrls.push(url);
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/octet-stream' }),
        arrayBuffer: async () => new ArrayBuffer(128),
      } as Response;
    });

    const engine = new EchoSoundEngine();
    let onRunningCalls = 0;

    engine.ensureBgm('opening');
    engine.onRunning(() => {
      onRunningCalls += 1;
      engine.startOpeningCinemaBed();
      engine.playOpeningCinemaBeat(0, true);
    });

    // Triggering additional unlock / ensureBgm calls while already running must NOT re-fire listeners
    engine.unlock();
    engine.ensureBgm('opening');
    engine.startOpeningCinemaBed();

    await vi.runAllTimersAsync();

    expect(onRunningCalls).toBe(1);
    expect(fetchedUrls.some((u) => u.endsWith('audio/voices/intro-1.mp3'))).toBe(true);
    expect(fetchedUrls.some((u) => u.endsWith('audio/sfx/opening-piano.mp3'))).toBe(true);
    expect(startedSources.some((s) => s.started && !s.loop)).toBe(true);
    expect(startedSources.some((s) => s.started && s.loop)).toBe(true);
  });

  it('retries voice loading after a transient fetch error instead of caching null forever', async () => {
    const { ctx, startedSources } = createFakeAudioContext('running');
    let introAttempts = 0;

    (globalThis as Record<string, unknown>).window = {
      AudioContext: vi.fn(() => ctx),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('audio/voices/ending-light.mp3')) {
        introAttempts += 1;
        if (introAttempts === 1) {
          return { ok: false, status: 503 } as Response;
        }
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(64),
      } as Response;
    });

    const engine = new EchoSoundEngine();
    engine.unlock();

    // First attempt fails (HTTP 503)
    engine.playVoiceClip('ending-light', 0.94);
    await new Promise((r) => setTimeout(r, 10));
    expect(introAttempts).toBe(1);

    // Second attempt retries cleanly and plays via WebAudio
    engine.playVoiceClip('ending-light', 0.94);
    await new Promise((r) => setTimeout(r, 10));
    expect(introAttempts).toBe(2);
    expect(startedSources.some((s) => s.started && !s.loop)).toBe(true);

    // stopSpeech cleanly stops the active WebAudio voice source
    engine.stopSpeech();
    expect(startedSources.some((s) => s.stopped)).toBe(true);
  });

  it('never recurses infinitely when resumeUrbanAmbience or startUrbanAmbience runs while AudioContext is running', async () => {
    const { ctx, startedSources } = createFakeAudioContext('running');

    (globalThis as Record<string, unknown>).window = {
      AudioContext: vi.fn(() => ctx),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(128),
    }) as Response);

    const engine = new EchoSoundEngine();
    engine.ensureBgm('title');
    // Simulates clicking "翻过这一页，走入雨夜 300 米" while AudioContext is already running
    expect(() => {
      engine.unlock();
      engine.resumeUrbanAmbience();
      engine.startUrbanAmbience();
    }).not.toThrow();

    await new Promise((r) => setTimeout(r, 15));
    expect(startedSources.filter((s) => s.started && s.loop).length).toBeGreaterThanOrEqual(2);
  });
});
