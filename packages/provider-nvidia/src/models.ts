import type { NvidiaModelId } from "@uag/sdk/models";

/** NVIDIA NIM models exposed by this adapter. IDs are defined in `@uag/sdk/models`. */
export { NVIDIA_MODELS as MODELS } from "@uag/sdk/models";

export type ModelName = NvidiaModelId | (string & {});
