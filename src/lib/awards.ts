// Award scheme sums. The rules are the ones the school publishes for its Student Awards Scheme:
// one nomination for every 30 points in the same category, points carry over between years,
// and awards are reached at set numbers of nominations.
import type { ManualItem, Participation } from "./types";

export const POINTS_PER_NOMINATION = 30;

export const AWARD_LEVELS = [
  { name: "Bronze award", nominations: 4 },
  { name: "Silver award", nominations: 8 },
  { name: "Gold award", nominations: 13 },
  { name: "Platinum award", nominations: 18 },
  { name: "School Plaque", nominations: 24 },
  { name: "The School Trophy", nominations: 30 },
  { name: "Nathan McDonnell Award", nominations: 37 },
  { name: "Joseph Coates Award", nominations: 44 },
] as const;

/** The scheme's categories as the school lists them, offered when the student types in points. */
export const AWARD_CATEGORIES = [
  "Academic",
  "Sports",
  "Co-Curricular Teams",
  "Co-Curricular Performing Arts",
  "High Spirit",
  "School & Community Service, Clubs and Societies",
  "Leadership",
  "Presentation Night & Co-Curricular Awards",
];

export interface CategorySummary {
  key: string;
  name: string;
  verified: number;
  manual: number;
  points: number;
  nominations: number;
  /** Points still needed for this category's next nomination. */
  toNext: number;
}

export interface AwardsSummary {
  categories: CategorySummary[];
  verified: number;
  manual: number;
  total: number;
  nominations: number;
  /** Nominations from SBHS points alone. */
  verifiedNominations: number;
  reached: (typeof AWARD_LEVELS)[number] | null;
  next: (typeof AWARD_LEVELS)[number] | null;
}

const norm = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
const NO_CATEGORY = "No category";

function categoryOf(p: Participation): { key: string; name: string } {
  if (p.categoryName) return { key: norm(p.categoryName), name: p.categoryName };
  if (p.category) return { key: `#${p.category}`, name: `Category ${p.category}` };
  return { key: "", name: NO_CATEGORY };
}

/** Category names to choose from: the ones SBHS sent for this student, then the school's list. */
export function categoryNames(rows: Participation[]): string[] {
  const seen = new Map<string, string>();
  for (const name of [...rows.map((p) => p.categoryName), ...AWARD_CATEGORIES]) {
    if (name && !seen.has(norm(name))) seen.set(norm(name), name);
  }
  return [...seen.values()];
}

/** Adds up points from every year, per category, and turns them into nominations and levels. */
export function summariseAwards(rows: Participation[], manualEntries: ManualItem[]): AwardsSummary {
  const map = new Map<string, { name: string; verified: number; manual: number }>();
  const bucket = (key: string, name: string) => {
    let b = map.get(key);
    if (!b) map.set(key, (b = { name, verified: 0, manual: 0 }));
    return b;
  };
  for (const p of rows) {
    const { key, name } = categoryOf(p);
    bucket(key, name).verified += p.points;
  }
  for (const e of manualEntries) {
    const name = (e["category"] ?? "").trim();
    bucket(name ? norm(name) : "", name || NO_CATEGORY).manual += Number(e["points"]) || 0;
  }

  let verifiedNominations = 0;
  const categories = [...map.entries()].map(([key, b]): CategorySummary => {
    const points = b.verified + b.manual;
    // Points without a category can't be matched to a nomination.
    const counts = key !== "";
    const nominations = counts ? Math.floor(points / POINTS_PER_NOMINATION) : 0;
    if (counts) verifiedNominations += Math.floor(b.verified / POINTS_PER_NOMINATION);
    return { key, ...b, points, nominations, toNext: counts ? POINTS_PER_NOMINATION - (points % POINTS_PER_NOMINATION) : 0 };
  }).sort((a, b) => b.points - a.points);

  const verified = categories.reduce((sum, c) => sum + c.verified, 0);
  const manual = categories.reduce((sum, c) => sum + c.manual, 0);
  const nominations = categories.reduce((sum, c) => sum + c.nominations, 0);
  return {
    categories, verified, manual, total: verified + manual, nominations, verifiedNominations,
    reached: AWARD_LEVELS.filter((l) => l.nominations <= nominations).at(-1) ?? null,
    next: AWARD_LEVELS.find((l) => l.nominations > nominations) ?? null,
  };
}
