const WLLAMA_URL = "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/esm/index.js";

// NOTE: model files load in the USER'S BROWSER, so CORS is mandatory.
// huggingface.co sends access-control-allow-origin: * — hf-mirror.com does NOT
// (it sends ACAO: https://hf-mirror.com, which browsers reject cross-origin).
// Direct hf.co first; if unreachable (blocked network), fall back to our
// same-origin server proxy at /api/gguf which streams from the mirror.
const HF = "https://huggingface.co";
const MIRROR = "https://hf-mirror.com";

export function toProxyUrl(directUrl: string): string {
  return `/api/gguf?u=${encodeURIComponent(directUrl.replace(HF, MIRROR))}`;
}

export const ONDEVICE_MODELS = {
  lfm25: {
    label: "lfm2.5-1.2b instruct (edge-native, fastest)",
    url: `${HF}/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/main/LFM2.5-1.2B-Instruct-Q4_K_M.gguf`,
  },
  default: {
    label: "qwen3.5-2b (balanced)",
    url: `${HF}/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf`,
  },
  thinker: {
    label: "qwen3.5-2b claude-opus distilled (agent brain)",
    url: `${HF}/Jackrong/Qwen3.5-2B-Claude-4.6-Opus-Reasoning-Distilled-GGUF/resolve/main/Qwen3.5-2B.Q4_K_M.gguf`,
  },
  heretic: {
    label: "qwen3.5-2b heretic uncensored thinking (weird)",
    url: `${HF}/mradermacher/Qwen3.5-2B-Claude-4.6-OS-Auto-Variable-HERETIC-UNCENSORED-THINKING-GGUF/resolve/main/Qwen3.5-2B-Claude-4.6-OS-Auto-Variable-HERETIC-UNCENSORED-THINKING.Q4_K_M.gguf`,
  },
  bitnet: {
    label: "bitnet b1.58 2b (ternary, cpu-native)",
    url: `${HF}/microsoft/bitnet-b1.58-2B-4T-gguf/resolve/main/ggml-model-i2_s.gguf`,
  },
  lfm2: {
    label: "lfm2-2.6b (liquid edge)",
    url: `${HF}/LiquidAI/LFM2-2.6B-GGUF/resolve/main/LFM2-2.6B-Q4_K_M.gguf`,
  },
} as const;

export type OnDeviceModelId = keyof typeof ONDEVICE_MODELS;

let currentId: OnDeviceModelId = "lfm25";

export interface LoadProgress {
  loaded: number;
  total: number;
}

let instance: any = null;
let loading: Promise<any> | null = null;

export async function loadOnDevice(
  onProgress?: (p: LoadProgress) => void,
  modelId: OnDeviceModelId = "lfm25",
): Promise<any> {
  if (instance && modelId === currentId) return instance;
  if (loading && modelId === currentId) return loading;
  currentId = modelId;
  instance = null;
  loading = (async () => {
    const mod: any = await import(/* @vite-ignore */ WLLAMA_URL);
    const Wllama = mod.Wllama ?? mod.default;
    if (typeof Wllama !== "function")
      throw new Error("wllama module loaded but Wllama class not found in exports");
    const w = new Wllama({
      "single-thread/wllama.wasm": "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/src/single-thread/wllama.wasm",
      "multi-thread/wllama.wasm": "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/src/multi-thread/wllama.wasm",
    });
    const direct = ONDEVICE_MODELS[modelId].url;
    const attempts = [direct, toProxyUrl(direct)];
    let lastErr: unknown = null;
    for (const target of attempts) {
      try {
        await w.loadModelFromUrl(target, {
          n_ctx: deviceProfile().ctx,
          n_threads: deviceProfile().threads,
          progressCallback: onProgress,
        });
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
        // direct hf.co unreachable or CORS-blocked → retry via same-origin proxy
      }
    }
    if (lastErr) throw lastErr;
    instance = w;
    return w;
  })();
  return loading;
}

export async function* onDeviceChat(
  w: any,
  messages: { role: string; content: string }[],
): AsyncGenerator<string> {
  const prompt = messages
    .map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>`)
    .join("\n") + "\n<|im_start|>assistant\n";
  yield* w.createCompletionGenerator
    ? w.createCompletionGenerator(prompt, { nPredict: 400, temp: 0.7 })
    : (async function* () {
        const out = await w.createCompletion(prompt, { nPredict: 400, temp: 0.7 });
        yield out;
      })();
}

export interface DeviceProfile {
  threads: number;
  ctx: number;
  gpu: "prefer-cpu" | "prefer-gpu" | "unknown";
  tier: "mobile-tensor" | "mobile" | "desktop";
  note: string;
}

let mockDevice: "pixel9" | null = null;

export function setMockDevice(d: "pixel9" | null) {
  mockDevice = d;
}

const PIXEL9_PROFILE: DeviceProfile = {
  threads: 4,
  ctx: 2048,
  gpu: "prefer-cpu",
  tier: "mobile-tensor",
  note: "MOCK pixel 9 pro xl: 4 perf cores, cpu over mali gpu (10.3 vs 6.8 t/s on 3.8b class). testing mobile-tuned path.",
};

export function deviceProfile(): DeviceProfile {
  if (mockDevice === "pixel9") return PIXEL9_PROFILE;
  const ua = navigator.userAgent;
  const hc = navigator.hardwareConcurrency ?? 4;
  const mem = (navigator as any).deviceMemory ?? 8;
  const isTensor = /Pixel (6|7|8|9|10)/.test(ua) || /Tensor/.test(ua);
  const isMobile = /Android|iPhone|iPad/.test(ua);
  if (isTensor) {
    return {
      threads: Math.min(hc, 4),
      ctx: 2048,
      gpu: "prefer-cpu",
      tier: "mobile-tensor",
      note: "tensor g4: 4 perf cores beat mali gpu for decode (10.3 vs 6.8 t/s on 3.8b class). expect ~8-12 t/s on 2b. sustained runs throttle — keep chats short.",
    };
  }
  if (isMobile) {
    return {
      threads: Math.min(hc, 6),
      ctx: 2048,
      gpu: "unknown",
      tier: "mobile",
      note: `mobile: ${mem}gb device ram, using ${Math.min(hc, 6)} threads. snapdragon/adreno favors gpu; cpu is the safe default.`,
    };
  }
  return {
    threads: Math.min(hc, 8),
    ctx: 4096,
    gpu: "prefer-gpu",
    tier: "desktop",
    note: `desktop: ${hc} cores — multi-thread wasm. far above phone speeds; 2b should fly.`,
  };
}

export const ONDEVICE_META = {
  name: "on-device qwen3.5-2b (wllama)",
  size: "~1.5 GB, downloads once then caches",
  note: "runs fully in your browser via llama.cpp wasm — nothing leaves your machine",
  benchmarks: "pixel 9 pro xl (tensor g4, llama.cpp cpu, 4 threads): 0.6b ≈ 47 t/s · 1b ≈ 30 t/s · 3.8b ≈ 10 t/s decode (executorch paper, mar 2026)",
};
