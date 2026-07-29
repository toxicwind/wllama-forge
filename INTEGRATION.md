# Integration — Shoulder producer console

The console's chat rail has a model picker. `ondevice` routes through this wrapper instead of the server proxy:

- NIM cloud models (nemotron 49b, llama 70b, deepseek v3.1) -> POST /api/nim/chat -> NVIDIA, key held server-side in MySQL. Reasoning models (nemotron, deepseek) stream `reasoning_content` before `content` — clients must request >=1800 max_tokens and render both fields, or the model burns the whole budget thinking and the answer arrives empty.
- On-device -> wllama wasm in the tab, cached in OPFS after first load.

Server headers (api/boot.ts) ship COOP + COEP credentialless so multi-thread wasm works.

## On-device model registry (July 2026, hf.co + proxy fallback)

URLs default to **huggingface.co** (sends `access-control-allow-origin: *` — required since the download happens in the user's browser). If direct fetch fails (blocked network/CORS), the loader retries via the app's same-origin `/api/gguf` proxy (Range-passthrough, host-allowlisted, streams from hf-mirror).

| id | model | why |
|---|---|---|
| lfm25 (default) | LiquidAI/LFM2.5-1.2B-Instruct Q4_K_M | edge-native, fastest on weak CPUs, ~0.73 GB |
| default | unsloth Qwen3.5-2B Q4_K_M | community-standard balanced pick |
| thinker | Jackrong Qwen3.5-2B Claude-4.6-Opus-Reasoning-Distilled | reasoning-distilled agent brain |
| heretic | mradermacher Qwen3.5-2B HERETIC-UNCENSORED-THINKING | weird/unaligned, thinking traces |
| bitnet | microsoft bitnet-b1.58-2B-4T i2_s | ternary 1.58-bit, CPU-native, ~0.4 GB |
| lfm2 | LiquidAI LFM2-2.6B Q4_K_M | bigger edge option |

Known pitfall fixed Jul 2026: wllama 3.5.1 ESM has named exports only — `mod.default` is undefined and minifies to `S is not a constructor`. Use `mod.Wllama ?? mod.default`.

## Device profiles

- Pixel 9 Pro XL (Tensor G4): 4 perf-core threads, CPU over Mali GPU (10.3 vs 6.8 t/s on 3.8B class, ExecuTorch paper Mar 2026); thermal throttle on sustained runs.
- Generic mobile: 6 threads cap; Adreno favors GPU, CPU safe default.
- Desktop: 8 threads, 4k ctx, prefer GPU.
- `setMockDevice("pixel9")` forces the Tensor profile for desktop testing.

## Upstream sync

`.github/workflows/sync-upstream.yml` runs weekly + on dispatch: fetches `ngxson/wllama`, merges `--allow-unrelated-histories` (false-fork), pushes to main. If the file is absent, add it via the GitHub web UI, or run `scripts/setup-upstream.sh` locally and merge manually:

```bash
git fetch upstream && git merge upstream/master --allow-unrelated-histories -m "sync upstream"
```
