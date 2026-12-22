import { prisma } from "./db";
import type { UserRole } from "./generated/prisma/client";

export async function logAudit(params: {
  actor?: {
    id: string;
    email: string;
    role: UserRole;
    companyId: string | null;
  } | null;
  actorEmail?: string;
  actorRole?: UserRole | null;
  companyId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actor?.id ?? null,
        actorEmail: params.actor?.email ?? params.actorEmail ?? "system",
        actorRole: params.actor?.role ?? params.actorRole ?? null,
        companyId:
          params.companyId !== undefined
            ? params.companyId
            : (params.actor?.companyId ?? null),
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        summary: params.summary,
      },
    });
  } catch (err) {
    console.error("[audit] failed to write audit log:", err);
  }
}

