import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "./db";
import type { UserRole } from "./generated/prisma/client";

const JWT_SECRET =
  process.env.JWT_SECRET || "zolvit-crm-dev-secret-change-in-production";

if (!process.env.JWT_SECRET) {
  console.warn(
    "[auth] JWT_SECRET is not set in .env — using fallback dev secret."
  );
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export interface AuthTokenPayload {
  sub: string;
  loginId: string;
  email: string;
  name: string;
  role: UserRole;
  companyId: string | null;
  iat: number;
  exp: number;
}

export interface AuthenticatedUser {
  id: string;
  loginId: string;
  email: string;
  name: string;
  role: UserRole;
  title: string | null;
  phone: string | null;
  companyId: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const salt = parts[0];
  const expectedHex = parts[1];
  if (!salt || !expectedHex) return false;

  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function base64UrlDecode(input: string): string {
  const padded = input + "=".repeat((4 - (input.length % 4)) % 4);
  const normalized = padded.replaceAll("-", "+").replaceAll("_", "/");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function signSegment(data: string): string {
  return base64UrlEncode(
    createHmac("sha256", JWT_SECRET).update(data).digest()
  );
}

export function signToken(user: {
  id: string;
  loginId: string;
  email: string;
  name: string;
  role: UserRole;
  companyId: string | null;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload: AuthTokenPayload = {
    sub: user.id,
    loginId: user.loginId,
    email: user.email,
    name: user.name,
    role: user.role,
    companyId: user.companyId,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = signSegment(`${header}.${body}`);
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token: string): AuthTokenPayload | null {
  const segments = token.split(".");
  if (segments.length !== 3) return null;
  const [header, body, signature] = segments;
  if (!header || !body || !signature) return null;

  const expectedSig = signSegment(`${header}.${body}`);
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as AuthTokenPayload;
    if (!parsed.sub || !parsed.exp || !parsed.role) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    const token = header.slice("Bearer ".length).trim();
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: "Invalid or expired session token" });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        loginId: true,
        email: true,
        name: true,
        role: true,
        title: true,
        phone: true,
        companyId: true,
        isActive: true,
        mustChangePassword: true,
        company: {
          select: { isActive: true },
        },
      },
    });

    if (!user || !user.isActive) {
      res.status(401).json({ error: "Account is inactive or no longer exists" });
      return;
    }

    if (user.role !== "SUPER_ADMIN" && user.company && !user.company.isActive) {
      res.status(403).json({
        error: "Your company workspace is currently suspended. Contact Super Admin.",
      });
      return;
    }

    req.user = {
      id: user.id,
      loginId: user.loginId,
      email: user.email,
      name: user.name,
      role: user.role,
      title: user.title,
      phone: user.phone,
      companyId: user.companyId,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowed.join(" or ")}.`,
      });
      return;
    }
    next();
  };
}

export function sanitizeUser<T extends { passwordHash?: string }>(user: T): Omit<T, "passwordHash"> {
  const { passwordHash: _removed, ...safe } = user;
  return safe;
}

