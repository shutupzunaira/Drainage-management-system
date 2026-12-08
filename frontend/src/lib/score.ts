/**
 * TypeScript mirror of backend/app/services/health_score.py — LIVE PREVIEW ONLY.
 * The server score is the source of truth. Keep both in sync (tests cover the same cases).
 */
import type { Status, Turbidity } from "./types";

export const MAX_SCORE = 10;
export const PH_MIN = 6.5;
export const PH_MAX = 8.5;

export type DeductionKey =
  | "blockage"
  | "larvae"
  | "stagnation"
  | "smell"
  | "floating_waste"
  | "colour_abnormal"
  | "ph"
  | "turbidity";

export const DEDUCTIONS: readonly { key: DeductionKey; label: string; points: number }[] = [
  { key: "blockage", label: "Drain blocked or water not flowing", points: 3 },
  { key: "larvae", label: "Mosquito larvae seen", points: 3 },
  { key: "stagnation", label: "Water standing more than a day", points: 2 },
  { key: "smell", label: "Bad smell present", points: 2 },
  { key: "floating_waste", label: "Plastic or garbage in water", points: 1 },
  { key: "colour_abnormal", label: "Dark or unusual colour", points: 1 },
  { key: "ph", label: "pH outside 6.5–8.5", points: 1 },
  { key: "turbidity", label: "Very turbid", points: 1 },
] as const;

export interface ScoreInput {
  blockage: boolean;
  larvae: boolean;
  stagnation: boolean;
  smell: boolean;
  floating_waste: boolean;
  colour_abnormal: boolean;
  ph_value: number;
  turbidity: Turbidity;
}

export interface ScoreResult {
  score: number;
  status: Status;
  deductions: { key: DeductionKey; label: string; points: number }[];
}

export function statusForScore(score: number): Status {
  if (score >= 8) return "Good";
  if (score >= 5) return "Moderate";
  return "Poor";
}

export function computeHealthScore(input: ScoreInput): ScoreResult {
  const ph = Number(input.ph_value);
  const triggered: Record<DeductionKey, boolean> = {
    blockage: !!input.blockage,
    larvae: !!input.larvae,
    stagnation: !!input.stagnation,
    smell: !!input.smell,
    floating_waste: !!input.floating_waste,
    colour_abnormal: !!input.colour_abnormal,
    ph: ph < PH_MIN || ph > PH_MAX,
    turbidity: input.turbidity === "Very turbid",
  };
  const deductions = DEDUCTIONS.filter((d) => triggered[d.key]);
  const score = Math.max(0, MAX_SCORE - deductions.reduce((sum, d) => sum + d.points, 0));
  return { score, status: statusForScore(score), deductions: [...deductions] };
}
