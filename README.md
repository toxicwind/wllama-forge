# wllama-forge

Private false-fork of `ngxson/wllama` (3.5.1), linked back to upstream for future pulls — see `scripts/setup-upstream.sh` and `.github/workflows/sync-upstream.yml`.

Goal: the most cutting-edge CPU/WASM/WebGPU llama.cpp inference **inside client-side Chromium** — no server, nothing leaves the machine.

## Cutting-edge merge blueprint

| Source | Tech | Status |
|---|---|---|
| `ngxson/wllama` 3.5.1 | WASM llama.cpp, OPFS model cache, `loadModelFromUrl` streaming | **base** |
| `reeselevine/llama.cpp` WebGPU | WebGPU compute shaders, merged upstream Nov 2025 | adopt via upstream |
| `Anbeeld/beellama.cpp` | DFlash speculative decoding, KVarN KV-cache precision tail, TurboQuant/TCQ | port CPU-safe parts; DFlash is CUDA-leaning — skip in wasm |
| `ik_llama.cpp` (ikawrakow) | row-interleaved packing (up to 7x CPU on some quants), IQ_K quants; merged mainline Mar 2026 | adopt via llama.cpp bump |
| `ngxson/wllama-split-models` | >2 GB models as OPFS chunks (ArrayBuffer cap) | needed for 4B+ |

## Model strategy (July 2026)

- Daily driver: **Qwen3.5-2B Q4_K_M** (~1.5 GB) — fits the 2 GB ArrayBuffer limit, no split needed. Pulled via `hf-mirror.com/unsloth/Qwen3.5-2B-GGUF`.
- Ceiling test: Qwen3.5-4B via split-model path.
- Reference: 7B @ 5-10 tok/s on Pixel 9 Pro XL (Termux llama.cpp); desktop Chromium multi-thread is far above that.

## Runtime requirements

Cross-origin isolation: `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless`.

## Layout

- `src/ondevice.ts` — live wrapper (loader + chat + progress).
- `INTEGRATION.md` — how Shoulder wires it as a chat-rail model option.
- `scripts/setup-upstream.sh` — one-shot upstream remote wiring.
- `.github/workflows/sync-upstream.yml` — server-side upstream sync to PR.
