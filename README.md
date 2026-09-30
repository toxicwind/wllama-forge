# wllama-forge

> **The most cutting-edge CPU-first llama.cpp inference — inside client-side Chromium.** WASM/WebGPU, OPFS-cached, zero server round-trips. Nothing the user prompts ever leaves their machine. The on-device brain behind the Shoulder producer console's chat rail, and any future app that needs a private, offline-capable LLM in a browser tab.

<div align="right">

[![wllama](https://img.shields.io/badge/wllama-3.5.1%20ESM-blue?style=for-the-badge)](src/ondevice.ts)
[![runtime](https://img.shields.io/badge/runtime-Chromium%20WASM%20%2B%20WebGPU-green?style=for-the-badge)](#runtime-requirements)
[![privacy](https://img.shields.io/badge/prompts-never%20leave%20the%20device-red?style=for-the-badge)](#security)
[![models](https://img.shields.io/badge/models-GGUF%20via%20huggingface.co-orange?style=for-the-badge)](#model-registry)

</div>

## Why you should care

Server-side inference means your users' prompts travel the network, sit in someone's logs, and die when the connection does. **wllama-forge** puts a real LLM in the browser tab itself: llama.cpp compiled to WASM, models cached in OPFS after first load, streaming tokens with no backend. Private by construction, offline-capable, and free at the margin.

**Security posture (up front):** prompts never leave the device — there is no server round-trip in the inference path. The only network traffic is the one-time GGUF download from `huggingface.co` (CORS-correct, `access-control-allow-origin: *`), or via your app's own same-origin `/api/gguf` proxy (Range-passthrough, host-allowlisted) when hf.co is unreachable. No telemetry, no keys, no accounts.

## Features

- **WASM llama.cpp in the tab** — pinned to `@wllama/wllama@3.5.1` ESM via jsDelivr CDN, with the named-export fix (`mod.Wllama ?? mod.default`) that minified builds need.
- **OPFS model cache** — GGUFs download once, then load from the origin-private filesystem. Offline after first run.
- **CORS-correct loading** — `huggingface.co` first (sends `*`); automatic fallback to a same-origin proxy streaming from `hf-mirror.com` (which rejects cross-origin).
- **Streaming chat** — `onDeviceChat()` async generator, with a `createCompletion` fallback path.
- **Device profiles** — UA-based thread/ctx/GPU tuning; `setMockDevice("pixel9")` tests the mobile-Tensor path from a desktop.
- **Multi-upstream forge** — not a GitHub fork: a standalone repo with remotes into the whole llama.cpp fork constellation, merged on your schedule (see [Why the false-fork](#why-the-false-fork)).

## How it works

```mermaid
flowchart LR
    A["🖱 user prompt<br/>(never leaves device)"] --> B["📦 ondevice.ts<br/>loader + chat wrapper"]
    B --> C{"💾 OPFS cache<br/>model present?"}
    C -->|yes| D["⚙ wllama WASM<br/>llama.cpp in-tab"]
    C -->|no| E["⬇ huggingface.co<br/>GGUF download"]
    E -->|blocked| F["🔀 /api/gguf proxy<br/>same-origin, Range-passthrough"]
    F --> D
    E --> D
    D --> G["💬 streaming tokens<br/>onDeviceChat()"]
```

## Quick start

One-time upstream wiring:

```bash
bash scripts/setup-upstream.sh
```

Then in your app (cross-origin-isolated page — see [Runtime requirements](#runtime-requirements)):

```ts
import { loadOnDevice, onDeviceChat } from "./ondevice";

const wllama = await loadOnDevice((p) => console.log(`loading ${p.loaded}/${p.total}`), "lfm25");

for await (const token of onDeviceChat(wllama, [{ role: "user", content: "hello from the edge" }])) {
  process.stdout.write(token);
}
```

## Model registry

| ID | Model | Size | Why |
|---|---|---|---|
| `lfm25` | LiquidAI LFM2.5-1.2B-Instruct Q4_K_M | ~0.73 GB | **Default.** Edge-native architecture, fastest decode per byte |
| `default` | Qwen3.5-2B Q4_K_M | ~1.5 GB | Balanced quality; fits the 2 GB ArrayBuffer cap, no split needed |
| `thinker` | Qwen3.5-2B Claude-4.6-Opus-Reasoning-Distilled | ~1.5 GB | Agentic reasoning distilled into a 2B body |
| `heretic` | Qwen3.5-2B HERETIC-UNCENSORED-THINKING | ~1.5 GB | Abliterated weird cousin — for when the brief says uncensored |
| `bitnet` | Microsoft BitNet b1.58-2B i2_s | ~0.4 GB | Ternary 1.58-bit; CPU-native math, tiny download |
| `lfm2` | LiquidAI LFM2-2.6B Q4_K_M | ~1.6 GB | Bigger Liquid edge option |

All pulled as GGUF from `huggingface.co` (proxy fallback to the mirror). Ecosystem notes: MTP (multi-token prediction) drafts are landing, LFM2.5 is the edge-native family to watch, and BitNet-class ternary models are the CPU long game.

## Architecture

| Piece | File | What it does |
|---|---|---|
| Live wrapper | [`src/ondevice.ts`](src/ondevice.ts) | Model registry, loader with progress + proxy fallback, streaming chat, device profiles, Pixel 9 mock |
| Integration guide | [`INTEGRATION.md`](INTEGRATION.md) | How the Shoulder console wires this as a chat-rail model option (registry, device profiles, upstream sync) |
| Upstream wiring | [`scripts/setup-upstream.sh`](scripts/setup-upstream.sh) | One-shot: adds `ngxson/wllama` (and friends) as remotes |
| Upstream sync | [`.github/workflows/sync-upstream.yml`](.github/workflows/sync-upstream.yml) | Weekly + on-dispatch fetch-and-merge to PR (**add via GitHub web UI** — the push token lacks `workflow` scope; expected, not a bug) |

### Why the false-fork

This is a **standalone private repo wired back to `ngxson/wllama` as an alternate upstream** — not a GitHub-network fork. Deliberate, for three reasons:

1. **Privacy.** A network fork of a public repo stays public-adjacent; this needed a private place for app-specific patches and half-tested merges.
2. **Multi-upstream merging.** It tracks the whole llama.cpp fork constellation (`ik_llama.cpp`, `beellama.cpp`, WebGPU branches) — a plain fork models one upstream; a plain repo models as many remotes as you add.
3. **No fork-network sync constraints.** Upstream merges land when they suit the app, not when the fork button says you're behind.

The cost: GitHub treats the repos as unrelated, so upstream diffs are manual (`git fetch upstream && git merge upstream/main`) and reviewed merges replace blind fast-forwards.

### Cutting-edge merge blueprint

| Source | Tech | Status |
|---|---|---|
| `ngxson/wllama` 3.5.1 | WASM llama.cpp, OPFS cache, `loadModelFromUrl` streaming | **base** |
| WebGPU (`reeselevine` → mainline) | Compute-shader inference, merged upstream Nov 2025 | adopt via upstream bump |
| `ik_llama.cpp` | Row-interleaved packing (up to 7× CPU on some quants), IQ_K quants; mainlined Mar 2026 | adopt via llama.cpp bump |
| `Anbeeld/beellama.cpp` | DFlash speculative decode, KVarN KV tail, TurboQuant | port CPU-safe parts; DFlash is CUDA-leaning — skip in WASM |
| `ngxson/wllama-split-models` | >2 GB models as OPFS chunks (ArrayBuffer cap) | needed for 4B+ ceiling tests |

## Device reality

Reference: Pixel 9 Pro XL (Tensor G4). From the ExecuTorch paper and llama.cpp benchmarks (Mar–Jul 2026): **4 performance CPU threads beat the Mali GPU** for decode (≈10.3 vs 6.8 t/s on a 3.8B-class model). Rule of thumb: 0.6B ≈ 47 t/s · 1B ≈ 30 t/s · 3.8B ≈ 10 t/s. Sustained runs thermal-throttle — the profile caps at 4 threads / 2048 ctx and keeps chats short. Desktop Chromium multi-thread WASM is far above phone speeds.

## Config

### Runtime requirements

Cross-origin isolation is mandatory for multi-thread WASM. The host app must serve:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
```

(Reference: `api/boot.ts` in the consuming app ships these headers.)

### API surface (`src/ondevice.ts`)

| Export | Signature | Purpose |
|---|---|---|
| `ONDEVICE_MODELS` | record of model IDs → `{ label, url }` | Registry (table above) |
| `loadOnDevice` | `(onProgress?, modelId = "lfm25") => Promise<wllama>` | Load + cache model; dedupes concurrent loads |
| `onDeviceChat` | `(w, messages) => AsyncGenerator<string>` | Streaming chat (`<|im_start|>`-formatted prompts) |
| `setMockDevice` | `("pixel9" \| null) => void` | Force the Tensor profile for desktop testing |
| `deviceProfile` | `() => DeviceProfile` | UA-based threads/ctx/GPU tuning |
| `toProxyUrl` | `(directUrl) => string` | Rewrite an hf.co URL to the same-origin `/api/gguf` proxy |

## Development & contributing

```bash
bash scripts/setup-upstream.sh                                    # wire upstream remotes
git fetch upstream && git merge upstream/main                     # pull latest wllama (reviewed, not blind)
```

Upstream merges are reviewed, not fast-forwarded — that's the point of the forge. Benchmarks and half-tested merges are welcome as branches; land them via the sync workflow's PR.

## License & security

No license file has been declared yet — all rights reserved by default until one is added.

- **Prompts stay on-device.** The inference path makes zero network calls after the model is cached.
- **Model downloads are CORS-pinned.** `huggingface.co` only, with a host-allowlisted same-origin proxy fallback — no arbitrary URL fetching.
- **No credentials in this repo.** The `/api/gguf` proxy lives in the consuming app; this repo holds only the client wrapper.
