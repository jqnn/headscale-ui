/** How often an SSH connection must be confirmed again: "always", "90m", "1h30m". */
export function periodMinutes(period: string): number | null {
  const match = /^(?=\d)(?:(\d+)h)?(?:(\d+)m)?$/.exec(period);
  return match ? Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0) : null;
}

/** Headscale accepts one minute to seven days. */
export function validPeriod(period: string): boolean {
  if (period === "" || period === "always") return true;
  const minutes = periodMinutes(period);
  return minutes !== null && minutes >= 1 && minutes <= 168 * 60;
}
