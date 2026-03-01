import type { VideoMetadata } from "./types.js";

export type Message =
  | { type: "VIDEO_DETECTED"; payload: VideoMetadata }
  | { type: "VIDEO_LEFT" }
  | { type: "GET_CURRENT_VIDEO" };
