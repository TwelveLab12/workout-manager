/** Jour local au format `YYYY-MM-DD` (et non UTC : une séance du soir reste celle du jour). */
export function toLocalDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** « mer. 7 oct. 2026 » à partir de `2026-10-07`, sans décalage de fuseau. */
export function formatLongDate(isoDate: string): string {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

/** Durée d'une pause : `2:00`, `0:45`, `12:30`. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Temps écoulé d'une séance : `0:42` (heures:minutes). */
export function formatElapsed(fromIso: string, toIso: string): string {
  const minutes = Math.max(0, Math.floor((Date.parse(toIso) - Date.parse(fromIso)) / 60_000));
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Poids ou répétitions à la française : `62,5`. */
export function formatNumber(value: number): string {
  return String(value).replace(".", ",");
}
