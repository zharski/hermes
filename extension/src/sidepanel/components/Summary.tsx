import type { SummaryResult } from "../../lib/types";

export function Summary({ summary }: { summary: SummaryResult }) {
  const hasChapters = summary.chapters && summary.chapters.length > 0;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          TL;DR
        </h3>
        <p className="mt-1 text-sm leading-relaxed">{summary.tldr}</p>
      </div>

      {hasChapters ? (
        <div className="space-y-3">
          {summary.chapters!.map((chapter, i) => (
            <div key={i}>
              <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                {chapter.title}
                {chapter.timestamp && (
                  <span className="ml-1.5 font-normal text-gray-400 dark:text-gray-500">
                    ({chapter.timestamp})
                  </span>
                )}
              </h3>
              {chapter.points.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm">
                  {chapter.points.map((point, j) => (
                    <li key={j}>{point}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      ) : (
        summary.points.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Key Points
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
              {summary.points.map((point, i) => (
                <li key={i}>{point}</li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  );
}
