export const WLLAMA_URL = "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/esm/index.js";
export const MODEL_URL = "https://hf-mirror.com/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf";

let instance: any = null;
let loading: Promise<any> | null = null;

export async function loadOnDevice(onProgress?: (p: { loaded: number; total: number }) => void) {
  if (instance) return instance;
  if (loading) return loading;
  loading = (async () => {
    const mod = await import(/* @vite-ignore */ WLLAMA_URL);
    const Wllama = mod.default;
    const w = new Wllama({
      "single-thread/wllama.wasm": "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/src/single-thread/wllama.wasm",
      "multi-thread/wllama.wasm": "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/src/multi-thread/wllama.wasm",
    });
    await w.loadModelFromUrl(MODEL_URL, { n_ctx: 2048, n_threads: 2, progressCallback: onProgress });
    instance = w;
    return w;
  })();
  return loading;
}

export async function* onDeviceChat(w: any, messages: { role: string; content: string }[]) {
  const prompt =
    messages.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>`).join("\n") +
    "\n<|im_start|>assistant\n";
  const out = await w.createCompletion(prompt, { nPredict: 400, temp: 0.7 });
  yield out as string;
}
