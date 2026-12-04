/** 按最长行估算字号，保证一条题刻尽量一行放下。 */
export function fitTextSize(
  value: string | null | undefined,
  options: { budget?: number; min?: number; max?: number } = {},
): number {
  const { budget = 500, min = 13, max = 19 } = options;
  const longest = (value ?? '')
    .split('\n')
    .map((line) => [...line.trim()].length)
    .reduce((longestLine, length) => Math.max(longestLine, length), 0);
  if (!longest) return max;
  return Math.max(min, Math.min(max, Math.floor(budget / longest)));
}

