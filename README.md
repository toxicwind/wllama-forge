# wllama-forge

**Purpose:** the most cutting-edge CPU-first llama.cpp inference **inside client-side Chromium** — WASM/WebGPU, OPFS-cached, zero server round-trips. Nothing the user prompts ever leaves their machine. This is the on-device brain behind [Shoulder](../..) (the over-your-shoulder Ableton co-producer) and any future app that needs a private, offline-capable LLM in a browser tab.

## Why this repo exists (the false-fork)

This is a **standalone private repo wired back to `ngxson/wllama` as an alternate upstream** — not a GitHub-network fork. Deliberate, for three reasons:

1. **Privacy.** A network fork of a public repo stays public-adjacent; we needed a private place to land app-specific patches, benchmarks, and half-tested merges without opening a PR-shaped window into the work.
2. **Multi-upstream merging.** We don't just track `ngxson/wllama` — we selectively pull from the whole llama.cpp fork constellation (`ik_llama.cpp`, `beellama.cpp`, WebGPU branches). A plain fork models one upstream; a plain repo models as many remotes as we add.
3. **No fork-network sync constraints.** We merge upstream *when it suits the app*, not when the fork button says we're behind. `scripts/setup-upstream.sh` wires the remotes; syncs land as reviewed merges, not blind fast-forwards.

The cost of the false-fork: GitHub treats the repos as unrelated, so upstream diffs are manual (`git fetch upstream && git merge upstream/main`) and the optional `sync-upstream.yml` Actions workflow must be added via the web UI (the push token lacks `workflow` scope — expected, not a bug).

## Landed so far (July 2026)

- **Named-import fix** — wllama 3.5.1 ESM has *named exports only*; `mod.default` is `undefined` and dies as `S is not a constructor` in minified builds. `src/ondevice.ts` resolves `mod.Wllama ?? mod.default`.
- **CORS-correct model loading** — GGUFs load in the user's browser, so the origin matters. `hf-mirror.com` sends `ACAO: https://hf-mirror.com` (rejected cross-origin); `huggingface.co` sends `*`. Default URLs are hf.co, with automatic fallback to a same-origin server proxy (`/api/gguf`, Range-passthrough, host-allowlisted) for networks where hf.co is unreachable.
- **Streaming chat** — `createCompletionGenerator` with a `createCompletion` fallback.
- **Device profiles** — UA-based tuning (threads/ctx/GPU hint) plus `setMockDevice("pixel9")` for testing the mobile-Tensor path from a desktop.

## Model registry (July 2026 meta)

| ID | Model | Size | Why |
|---|---|---|---|
| `lfm25` | LiquidAI LFM2.5-1.2B-Instruct Q4_K_M | ~0.73 GB | **Default.** Edge-native architecture, fastest decode per byte |
| `default` | Qwen3.5-2B Q4_K_M | ~1.5 GB | Balanced quality; fits the 2 GB ArrayBuffer cap, no split needed |
| `thinker` | Qwen3.5-2B Claude-4.6-Opus-Reasoning-Distilled | ~1.5 GB | Agentic reasoning distilled into a 2B body |
| `heretic` | Qwen3.5-2B HERETIC-UNCENSORED-THINKING | ~1.5 GB | Abliterated weird cousin — for when the brief says uncensored |
| `bitnet` | Microsoft BitNet b1.58-2B i2_s | ~0.4 GB | Ternary 1.58-bit; CPU-native math, tiny download |
| `lfm2` | LiquidAI LFM2-2.6B Q4_K_M | ~1.6 GB | Bigger Liquid edge model |

All pulled as GGUF from huggingface.co (mirror fallback via proxy). Meta notes: MTP (multi-token prediction) drafts are landing in the ecosystem, LFM2.5 is the edge-native family to watch, and BitNet-class ternary models are the CPU long game.

## Device reality (Pixel 9 Pro XL reference)

From the ExecuTorch paper and llama.cpp benchmarks (Mar–Jul 2026): on Tensor G4, **4 performance CPU threads beat the Mali GPU** for decode (≈10.3 vs 6.8 t/s on a 3.8B-class model). Expect roughly 0.6B ≈ 47 t/s · 1B ≈ 30 t/s · 3.8B ≈ 10 t/s. Sustained runs thermal-throttle — the profile caps at 4 threads / 2048 ctx and keeps chats short. Desktop Chromium multi-thread WASM is far above phone speeds.

## Cutting-edge merge blueprint

| Source | Tech | Status |
|---|---|---|
| `ngxson/wllama` 3.5.1 | WASM llama.cpp, OPFS cache, `loadModelFromUrl` streaming | **base** |
| WebGPU (`reeselevine` → mainline) | compute-shader inference, merged upstream Nov 2025 | adopt via upstream bump |
| `ik_llama.cpp` | row-interleaved packing (up to 7× CPU on some quants), IQ_K quants; mainlined Mar 2026 | adopt via llama.cpp bump |
| `Anbeeld/beellama.cpp` | DFlash speculative decode, KVarN KV tail, TurboQuant | port CPU-safe parts; DFlash is CUDA-leaning — skip in WASM |
| `ngxson/wllama-split-models` | >2 GB models as OPFS chunks (ArrayBuffer cap) | needed for 4B+ ceiling tests |

## Runtime requirements

Cross-origin isolation for multi-thread WASM: `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless` on the host app.

## Layout

- `src/ondevice.ts` — the live wrapper: model registry, loader with progress + proxy fallback, streaming chat, device profiles, Pixel 9 mock.
- `INTEGRATION.md` — how Shoulder wires it as a chat-rail model option.
- `scripts/setup-upstream.sh` — one-shot upstream remote wiring.
- `.github/workflows/sync-upstream.yml` — upstream sync to PR (**add via web UI**; token lacks `workflow` scope).
