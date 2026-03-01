import type { VideoMetadata } from "../../lib/types";

export function VideoInfo({ video }: { video: VideoMetadata }) {
  return (
    <div className="space-y-1">
      <h2 className="text-sm font-semibold leading-tight">{video.title}</h2>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {video.channel}
        {video.duration && ` · ${video.duration}`}
      </p>
    </div>
  );
}
