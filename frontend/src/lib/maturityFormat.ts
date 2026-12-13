import type { MaturityLevel } from "@/api/types";
import type { useFormatter } from "next-intl";

export function getLevelNumber(
  levelName: string | null | undefined,
  levels?: MaturityLevel[] | null
): number | null {
  if (!levelName) return null;

  const normalized = levelName.trim().toLowerCase();
  const matches = (levels ?? []).filter(level => level.name?.trim().toLowerCase() === normalized);
  return matches.length === 1 ? matches[0].number : null;
}

export function formatLevelWithNumber(
  levelName: string | null | undefined,
  levels: MaturityLevel[] | null | undefined,
  scaleN: number,
  label: (values: { name: string; level: number; total: number }) => string,
  unavailable: string
): string {
  if (!levelName) return unavailable;
  const levelNumber = getLevelNumber(levelName, levels ?? null);
  return levelNumber != null
    ? label({ name: levelName, level: levelNumber, total: scaleN })
    : levelName;
}

export function formatScore1ToN(
  avg: number | null | undefined,
  scaleN: number,
  format: ReturnType<typeof useFormatter>
): string {
  if (avg == null) return "—";
  const n = Number(avg);
  return Number.isFinite(n) ? `${format.number(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / ${scaleN}` : "—";
}
