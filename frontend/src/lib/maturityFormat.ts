import type { MaturityLevel } from "@/api/types";
import type { useFormatter } from "next-intl";

export function getLevelNumber(
  levelName: string | null | undefined,
  levels?: MaturityLevel[] | null
): number | null {
  if (!levelName) return null;

  const normalized = levelName.trim().toLowerCase();
  const list = levels?.length
    ? [...levels].sort((a, b) => a.number - b.number)
    : [];

  for (const lvl of list) {
    if (lvl.name && lvl.name.trim().toLowerCase() === normalized) {
      return lvl.number;
    }
  }

  const levelMap: Record<string, number> = {
    "not implemented": 1,
    initial: 2,
    managed: 3,
    defined: 4,
    optimised: 5,
    optimized: 5,
  };

  if (levelMap[normalized]) {
    return levelMap[normalized];
  }

  const levelMatch = normalized.match(/level\s+(\d+)/);
  if (levelMatch) {
    return Number(levelMatch[1]);
  }

  return null;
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
  format?: ReturnType<typeof useFormatter>
): string {
  if (avg == null) return "—";
  const n = Number(avg);
  return Number.isFinite(n) ? `${format ? format.number(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : n.toFixed(1)} / ${scaleN}` : "—";
}
