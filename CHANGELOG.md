# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `failed_attempts` in `delegate_task` and `get_task_result`: provider, model, time and error of each model that failed.
- `UAG_ATTEMPT_TIMEOUT_MS`: how long one model may take before the next is tried (default 120 seconds).
- `health` reports `unavailable_models` and the reason a provider is unhealthy.
- Lint for the gateway packages, `pnpm verify`, CI, and the MIT licence.

### Changed

- `thinkingmachines/inkling-2-small` replaces `nvidia/nemotron-3-super-120b-a12b`, which NVIDIA retired on 2026-10-03.
- `health` checks API keys and live model lists. Its status is `degraded` when any provider or model is missing.
- Model IDs are defined once, in `packages/sdk/src/models.ts`. Tool descriptions and `list_routing` read their chains from the router.

### Fixed

- `specific_model` runs only on the provider that serves the model. Before, it was sent to every provider in the chain.
- A model that hangs no longer uses up the whole delegate timeout.
- A successful retry clears the error of the failed attempt.
