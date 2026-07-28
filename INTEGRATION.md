# Integration — Shoulder producer console

The console's chat rail has a model picker. `ondevice` routes through this wrapper instead of the server proxy:

- NIM cloud models (nemotron 49b, llama 70b, deepseek v3.1) -> POST /api/nim/chat -> NVIDIA, key held server-side in MySQL.
- On-device -> wllama wasm in the tab, Qwen3.5-2B from hf-mirror, cached in OPFS after first load.

Server headers (api/boot.ts) ship COOP + COEP credentialless so multi-thread wasm works.

Fallback: if the model download fails, the rail falls back to nemotron with a notice.

## Upstream sync (workflow scope note)

`.github/workflows/sync-upstream.yml` could not be pushed via API (token lacks `workflow` scope).
Add it via the GitHub web UI, or run `scripts/setup-upstream.sh` locally and merge manually:

```bash
git fetch upstream && git merge upstream/master -m "sync upstream"
```
