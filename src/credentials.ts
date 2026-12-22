import { randomInt } from "node:crypto";
import { prisma } from "./db";
import type { UserRole } from "./generated/prisma/client";

const ROLE_PREFIX: Record<UserRole, string> = {
  SUPER_ADMIN: "ZSA",
  ADMIN: "ADM",
  CLIENT: "CLT",
};

/**
 * Generates a unique, human-readable sequential enrollment Login ID
 * e.g. ZSA-0001, ADM-1001, ADM-1002, CLT-2001, CLT-2002...
 */
export async function generateLoginId(
  role: UserRole,
  companySlug?: string | null
): Promise<string> {
  const prefix = ROLE_PREFIX[role];
  const baseNumber =
    role === "SUPER_ADMIN" ? 1 : role === "ADMIN" ? 1001 : 2001;

  // Include short uppercase company tag for Clients (e.g. CLT-BR-2001)
  const companyTag =
    role === "CLIENT" && companySlug
      ? companySlug
          .replace(/[^a-zA-Z0-9]/g, "")
          .toUpperCase()
          .slice(0, 3)
      : "";

  const pattern = companyTag ? `${prefix}-${companyTag}-` : `${prefix}-`;

  const existing = await prisma.user.findMany({
    where: { loginId: { startsWith: pattern } },
    select: { loginId: true },
  });

  let maxNum = baseNumber - 1;
  for (const row of existing) {
    const suffix = row.loginId.slice(pattern.length);
    const parsed = Number.parseInt(suffix, 10);
    if (!Number.isNaN(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }

  let candidateNum = maxNum + 1;
  for (let attempt = 0; attempt < 25; attempt++) {
    const padded = String(candidateNum).padStart(4, "0");
    const candidate = `${pattern}${padded}`;
    const conflict = await prisma.user.findUnique({
      where: { loginId: candidate },
      select: { id: true },
    });
    if (!conflict) return candidate;
    candidateNum += 1;
  }

  return `${pattern}${Date.now().toString().slice(-5)}`;
}

/**
 * Generates a readable, strong temporary password using crypto.randomInt
 * (avoids ambiguous chars like O/0, I/l/1).
 */
export function generateTemporaryPassword(role: UserRole): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const specials = "@#$!";
  const all = upper + lower + digits;

  const pick = (chars: string) => chars[randomInt(0, chars.length)] ?? "A";
  const tag = role === "ADMIN" ? "Adm" : role === "CLIENT" ? "Clt" : "Zsa";
  const randomBody = `${pick(upper)}${pick(lower)}${pick(lower)}${pick(digits)}${pick(digits)}${pick(all)}${pick(digits)}`;
  return `${tag}${pick(specials)}${randomBody}`;
}

