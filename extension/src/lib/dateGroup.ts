export function getDateLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;

  if (timestamp >= startOfToday) return "Today";
  if (timestamp >= startOfYesterday) return "Yesterday";

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function groupByDate<T>(
  items: T[],
  getTimestamp: (item: T) => number,
): Array<{ label: string; items: T[] }> {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const label = getDateLabel(getTimestamp(item));
    const group = groups.get(label);
    if (group) {
      group.push(item);
    } else {
      groups.set(label, [item]);
    }
  }

  return Array.from(groups, ([label, items]) => ({ label, items }));
}
