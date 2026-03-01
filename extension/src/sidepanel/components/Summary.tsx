import type { SummaryResult } from "../../lib/types";

export function Summary({ summary }: { summary: SummaryResult }) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          TL;DR
        </h3>
        <p className="mt-1 text-sm leading-relaxed">{summary.tldr}</p>
      </div>
      {summary.points.length > 0 && (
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
      )}
    </div>
  );
}
