import type { LeadStatus } from "./generated/prisma/client";

export interface ScoreBreakdown {
  total: number;
  tier: "HOT" | "WARM" | "COLD";
  factors: Array<{ label: string; points: number }>;
}

const STATUS_WEIGHTS: Record<LeadStatus, number> = {
  NEW: 15,
  CONTACTED: 32,
  QUALIFIED: 58,
  WON: 90,
  LOST: 5,
};

const SOURCE_WEIGHTS: Record<string, number> = {
  referral: 18,
  partner: 16,
  website: 12,
  linkedin: 11,
  event: 10,
  "cold outreach": 5,
};

export function computeLeadScore(input: {
  status: LeadStatus;
  source?: string | null | undefined;
  phone?: string | null | undefined;
  company?: string | null | undefined;
  value?: number | null | undefined;
  noteCount?: number | undefined;
}): ScoreBreakdown {
  const factors: Array<{ label: string; points: number }> = [];

  const statusPts = STATUS_WEIGHTS[input.status] ?? 15;
  factors.push({ label: `Stage (${input.status})`, points: statusPts });

  const sourceKey = (input.source || "").trim().toLowerCase();
  const sourcePts = SOURCE_WEIGHTS[sourceKey] ?? (sourceKey ? 6 : 0);
  if (sourcePts > 0) {
    factors.push({ label: `Source (${input.source})`, points: sourcePts });
  }

  let profilePts = 0;
  if (input.phone && input.phone.trim()) profilePts += 5;
  if (input.company && input.company.trim()) profilePts += 5;
  if (profilePts > 0) {
    factors.push({ label: "Profile completeness", points: profilePts });
  }

  const dealValue = input.value ?? 0;
  let valuePts = 0;
  if (dealValue >= 500000) valuePts = 14;
  else if (dealValue >= 200000) valuePts = 10;
  else if (dealValue >= 50000) valuePts = 6;
  else if (dealValue > 0) valuePts = 3;
  if (valuePts > 0) {
    factors.push({ label: "Estimated deal value", points: valuePts });
  }

  const notePts = Math.min((input.noteCount ?? 0) * 4, 16);
  if (notePts > 0) {
    factors.push({ label: `Engagement (${input.noteCount} notes)`, points: notePts });
  }

  const rawTotal = factors.reduce((sum, f) => sum + f.points, 0);
  const total = Math.max(0, Math.min(100, input.status === "LOST" ? Math.min(rawTotal, 20) : rawTotal));

  const tier: "HOT" | "WARM" | "COLD" =
    total >= 70 ? "HOT" : total >= 40 ? "WARM" : "COLD";

  return { total, tier, factors };
}

export function isOverdue(targetDate: Date | string | null | undefined, status: string): boolean {
  if (!targetDate) return false;
  if (status === "COMPLETED" || status === "REJECTED") return false;
  return new Date(targetDate).getTime() < Date.now();
}

export function computeDaysUntil(targetDate: Date | string | null | undefined): number | null {
  if (!targetDate) return null;
  const diff = new Date(targetDate).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function generateRequirementCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const suffix = Math.floor(10 + Math.random() * 89);
  return `REQ-${num}${suffix}`;
}

