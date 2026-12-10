# NEXUS X OS API docs

OpenAPI 3.1 JSON: [`/openapi.json`](./openapi.json)

## `POST /v1/system/engine`

Set the active generation backend. Request JSON: `{ "mode": "zerogpu" | "oci" | "webgpu", "hfSpaceUrl"?: "https://...", "hfToken"?: "...", "ociWorkerUrl"?: "https://..." }`. Tokens are never returned by the endpoint.

## `GET /v1/system/engine/health`

Reports configured backend reachability and circuit-breaker state.

## `POST /v1/factory/generations`

Accepts `{ "prompt": "...", "durationSec": 5, "agent": "video" | "visual", "mode"?: "zerogpu" | "oci" | "webgpu" }`. Provider order is preferred provider, alternate provider, then a local MoviePy storyboard. Successful renders are saved under `public/renders/` and served at `/renders/<jobId>.mp4`.
