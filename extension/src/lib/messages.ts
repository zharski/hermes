import type { VideoMetadata } from "./types";

export type ExtensionMessage =
  | { type: "VIDEO_DETECTED"; payload: VideoMetadata }
  | { type: "VIDEO_LEFT" }
  | { type: "GET_CURRENT_VIDEO" };
