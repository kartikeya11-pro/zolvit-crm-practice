import "dotenv/config";
import express from "express";
import cors from "cors";
import { z } from "zod";
import { prisma } from "./db";
import {
  hashPassword,
  requireAuth,
  requireRoles,
  sanitizeUser,
  signToken,
  verifyPassword,
} from "./auth";
import {
  computeLeadScore,
  generateRequirementCode,
  isOverdue,
} from "./scoring";
import {
  generateLoginId,
  generateTemporaryPassword,
} from "./credentials";
import { logAudit } from "./audit";
import {
  CompanyPlan,
  LeadStatus,
  NoteType,
  type Prisma,
  RequirementPriority,
  RequirementStatus,
  UserRole,
} from "./generated/prisma/client";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

function paramStr(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function queryStr(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim().length > 0) return value.trim();
  return undefined;
}

function parseOptionalDate(val: string | null | undefined): Date | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === "") return null;
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key as keyof T] = value as T[keyof T];
    }
  }
  return out;
}

async function recalculateRequirementProgress(requirementId: string): Promise<number> {
  const milestones = await prisma.requirementMilestone.findMany({
    where: { requirementId },
    select: { isDone: true },
  });
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.isDone).length;
  const progress = Math.round((done / milestones.length) * 100);
  await prisma.requirement.update({
    where: { id: requirementId },
    data: { progress },
  });
  return progress;
}

// ==========================================
// Validation Schemas
// ==========================================
const loginSchema = z.object({
  identifier: z.string().min(1, "Login ID or email is required").optional(),
  email: z.string().min(1).optional(),
  password: z.string().min(1, "Password is required"),
  expectedRole: z.nativeEnum(UserRole).optional(),
});

const completeFirstLoginSchema = z.object({
  currentPassword: z.string().min(1, "Temporary password is required"),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
});

const updateProfileSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6).optional(),
});

const createCompanySchema = z.object({
  name: z.string().min(2, "Company name is required"),
  slug: z
    .string()
    .min(2)
    .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens")
    .optional(),
  industry: z.string().optional(),
  website: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  address: z.string().optional(),
  logoColor: z.string().optional(),
  plan: z.nativeEnum(CompanyPlan).optional(),
  isActive: z.boolean().optional(),
});

const updateCompanySchema = createCompanySchema.partial();

const createUserSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters").optional(),
  role: z.nativeEnum(UserRole),
  title: z.string().optional(),
  phone: z.string().optional(),
  companyId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

const resetCredentialsSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters").optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  title: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  password: z.string().min(6).optional(),
  companyId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

const createLeadSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().optional(),
  company: z.string().optional(),
  companyId: z.string().nullable().optional(),
  status: z.nativeEnum(LeadStatus).optional(),
  source: z.string().optional(),
  value: z.number().min(0).optional(),
  nextFollowUpAt: z.string().nullable().optional(),
});

const updateLeadSchema = createLeadSchema.partial();

const createNoteSchema = z.object({
  content: z.string().min(1, "Content is required"),
  type: z.nativeEnum(NoteType).optional(),
});

const createRequirementSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  category: z.string().min(1).optional(),
  description: z.string().min(5, "Please describe the requirement"),
  priority: z.nativeEnum(RequirementPriority).optional(),
  budget: z.number().min(0).nullable().optional(),
  targetDate: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  companyId: z.string().optional(),
  clientId: z.string().optional(),
  assignedAdminId: z.string().nullable().optional(),
});

const updateRequirementSchema = z.object({
  title: z.string().min(3).optional(),
  category: z.string().min(1).optional(),
  description: z.string().min(5).optional(),
  status: z.nativeEnum(RequirementStatus).optional(),
  priority: z.nativeEnum(RequirementPriority).optional(),
  budget: z.number().min(0).nullable().optional(),
  targetDate: z.string().nullable().optional(),
  progress: z.number().min(0).max(100).optional(),
  tags: z.array(z.string()).optional(),
  assignedAdminId: z.string().nullable().optional(),
});

const createCommentSchema = z.object({
  body: z.string().min(1, "Message cannot be empty"),
  isInternal: z.boolean().optional(),
});

const createMilestoneSchema = z.object({
  title: z.string().min(2, "Milestone title is required"),
  dueDate: z.string().nullable().optional(),
});

const updateMilestoneSchema = z.object({
  title: z.string().min(2).optional(),
  isDone: z.boolean().optional(),
  dueDate: z.string().nullable().optional(),
});

// ==========================================
// Public Routes
// ==========================================
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/auth/portal-info", (_req, res) => {
  res.json({
    enrollmentPolicy: "STRICT_INVITE_ONLY",
    predefinedSuperAdminId: process.env.SUPER_ADMIN_ID || "ZSA-0001",
    predefinedSuperAdminEmail: (
      process.env.SUPER_ADMIN_EMAIL || "superadmin@zolvit.io"
    ).trim().toLowerCase(),
  });
});

app.post("/auth/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const rawIdentifier = (parsed.identifier || parsed.email || "").trim();
    if (!rawIdentifier) {
      res.status(400).json({ error: "Please enter your Login ID or email address." });
      return;
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: rawIdentifier.toLowerCase(), mode: "insensitive" } },
          { loginId: { equals: rawIdentifier.toUpperCase(), mode: "insensitive" } },
        ],
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            industry: true,
            logoColor: true,
            plan: true,
            isActive: true,
          },
        },
      },
    });

    if (!user || !verifyPassword(parsed.password, user.passwordHash)) {
      res.status(401).json({ error: "Invalid Login ID / email or password" });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: "Your account has been deactivated. Contact your administrator.",
      });
      return;
    }

    if (parsed.expectedRole && user.role !== parsed.expectedRole) {
      res.status(403).json({
        error: `This ID (${user.loginId}) is registered as ${user.role.replace("_", " ")}. Please switch to the matching sign-in tab.`,
      });
      return;
    }

    if (user.role !== UserRole.SUPER_ADMIN && user.company && !user.company.isActive) {
      res.status(403).json({
        error: "Your company workspace is currently suspended. Contact Super Admin.",
      });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signToken({
      id: user.id,
      loginId: user.loginId,
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: user.companyId,
    });

    await logAudit({
      actor: {
        id: user.id,
        email: user.email,
        role: user.role,
        companyId: user.companyId,
      },
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      summary: `${user.name} [${user.loginId}] (${user.role}) signed in.`,
    });

    res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// Self-registration is intentionally disabled: every Admin ID is issued by Super Admin
// and every Client ID is issued by their Company Admin (or Super Admin).
app.post("/auth/register-client", (_req, res) => {
  res.status(403).json({
    error:
      "Self-registration is disabled. Please ask your Company Admin to enroll your account and issue your Client ID and password.",
  });
});

app.post("/auth/complete-first-login", requireAuth, async (req, res, next) => {
  try {
    const data = completeFirstLoginSchema.parse(req.body);
    const existing = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { company: true },
    });

    if (!existing) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    if (!verifyPassword(data.currentPassword, existing.passwordHash)) {
      res.status(400).json({ error: "Temporary password is incorrect." });
      return;
    }

    if (data.currentPassword === data.newPassword) {
      res.status(400).json({ error: "Please choose a different password from your temporary one." });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        passwordHash: hashPassword(data.newPassword),
        mustChangePassword: false,
      },
      include: { company: true },
    });

    await logAudit({
      actor: {
        id: updated.id,
        email: updated.email,
        role: updated.role,
        companyId: updated.companyId,
      },
      action: "FIRST_LOGIN_PASSWORD_SET",
      entityType: "User",
      entityId: updated.id,
      summary: `${updated.name} [${updated.loginId}] completed first-login password setup.`,
    });

    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// Authenticated Profile & Summary
// ==========================================
app.get("/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: {
        company: true,
      },
    });
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

app.patch("/auth/profile", requireAuth, async (req, res, next) => {
  try {
    const data = updateProfileSchema.parse(req.body);
    const updateData: Prisma.UserUpdateInput = {};
    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.title !== undefined) updateData.title = data.title;

    if (data.newPassword) {
      const existing = await prisma.user.findUnique({
        where: { id: req.user!.id },
        select: { passwordHash: true },
      });
      if (!existing || !data.currentPassword || !verifyPassword(data.currentPassword, existing.passwordHash)) {
        res.status(400).json({ error: "Current password is incorrect" });
        return;
      }
      updateData.passwordHash = hashPassword(data.newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: updateData,
      include: { company: true },
    });

    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
});

app.get("/dashboard/summary", requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const companyFilterId =
      user.role === UserRole.SUPER_ADMIN
        ? queryStr(req.query.companyId)
        : (user.companyId ?? "__none__");

    if (user.role === UserRole.CLIENT) {
      const requirements = await prisma.requirement.findMany({
        where: { clientId: user.id },
        orderBy: { updatedAt: "desc" },
        include: {
          assignedAdmin: { select: { id: true, name: true, email: true, title: true, phone: true } },
          company: { select: { id: true, name: true, email: true, phone: true, website: true, logoColor: true, industry: true } },
          _count: { select: { comments: { where: { isInternal: false } }, milestones: true } },
        },
      });

      const byStatus: Record<string, number> = {};
      for (const s of Object.values(RequirementStatus)) byStatus[s] = 0;
      let totalBudget = 0;
      let overdueCount = 0;
      let awaitingApproval = 0;
      let avgProgressSum = 0;

      for (const r of requirements) {
        byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
        totalBudget += r.budget ?? 0;
        avgProgressSum += r.progress;
        if (isOverdue(r.targetDate, r.status)) overdueCount += 1;
        if (r.status === RequirementStatus.AWAITING_CLIENT) awaitingApproval += 1;
      }

      res.json({
        role: user.role,
        kpis: {
          totalRequirements: requirements.length,
          activeRequirements: requirements.filter(
            (r) => r.status !== RequirementStatus.COMPLETED && r.status !== RequirementStatus.REJECTED
          ).length,
          awaitingApproval,
          completedRequirements: byStatus.COMPLETED ?? 0,
          overdueRequirements: overdueCount,
          totalBudget,
          avgProgress: requirements.length ? Math.round(avgProgressSum / requirements.length) : 0,
        },
        requirementBreakdown: byStatus,
        alerts: requirements
          .filter((r) => isOverdue(r.targetDate, r.status) || r.status === RequirementStatus.AWAITING_CLIENT)
          .slice(0, 6)
          .map((r) => ({
            id: r.id,
            code: r.code,
            title: r.title,
            type: r.status === RequirementStatus.AWAITING_CLIENT ? "APPROVAL" : "OVERDUE",
            priority: r.priority,
            targetDate: r.targetDate,
          })),
        recentRequirements: requirements.slice(0, 5),
      });
      return;
    }

    // SUPER_ADMIN or ADMIN
    const leadWhere = companyFilterId ? { companyId: companyFilterId } : {};
    const reqWhere = companyFilterId ? { companyId: companyFilterId } : {};
    const userWhere = companyFilterId ? { companyId: companyFilterId } : {};

    const [companies, users, leads, requirements, recentAudits] = await Promise.all([
      user.role === UserRole.SUPER_ADMIN
        ? prisma.company.findMany({
            orderBy: { createdAt: "desc" },
            include: {
              _count: { select: { users: true, leads: true, requirements: true } },
              users: { select: { role: true, isActive: true } },
              leads: { select: { status: true, value: true } },
              requirements: { select: { status: true, targetDate: true, budget: true } },
            },
          })
        : prisma.company.findMany({
            where: { id: user.companyId ?? "__none__" },
            include: {
              _count: { select: { users: true, leads: true, requirements: true } },
              users: { select: { role: true, isActive: true } },
              leads: { select: { status: true, value: true } },
              requirements: { select: { status: true, targetDate: true, budget: true } },
            },
          }),
      prisma.user.findMany({
        where: userWhere,
        select: { id: true, role: true, isActive: true },
      }),
      prisma.lead.findMany({
        where: leadWhere,
        orderBy: { score: "desc" },
        include: {
          companyRef: { select: { id: true, name: true, logoColor: true } },
          _count: { select: { notes: true } },
        },
      }),
      prisma.requirement.findMany({
        where: reqWhere,
        orderBy: { updatedAt: "desc" },
        include: {
          client: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true, logoColor: true } },
        },
      }),
      prisma.auditLog.findMany({
        where: companyFilterId ? { companyId: companyFilterId } : {},
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    const leadBreakdown: Record<string, number> = {};
    for (const s of Object.values(LeadStatus)) leadBreakdown[s] = 0;
    let totalPipelineValue = 0;
    let wonValue = 0;
    const staleThreshold = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const staleLeads: typeof leads = [];

    for (const l of leads) {
      leadBreakdown[l.status] = (leadBreakdown[l.status] ?? 0) + 1;
      const val = l.value ?? 0;
      if (l.status !== LeadStatus.LOST) totalPipelineValue += val;
      if (l.status === LeadStatus.WON) wonValue += val;
      if (
        (l.status === LeadStatus.NEW || l.status === LeadStatus.CONTACTED || l.status === LeadStatus.QUALIFIED) &&
        l.updatedAt.getTime() < staleThreshold
      ) {
        staleLeads.push(l);
      }
    }

    const reqBreakdown: Record<string, number> = {};
    for (const s of Object.values(RequirementStatus)) reqBreakdown[s] = 0;
    let overdueReqs = 0;
    let urgentReqs = 0;
    let totalReqBudget = 0;

    for (const r of requirements) {
      reqBreakdown[r.status] = (reqBreakdown[r.status] ?? 0) + 1;
      totalReqBudget += r.budget ?? 0;
      if (isOverdue(r.targetDate, r.status)) overdueReqs += 1;
      if (
        r.priority === RequirementPriority.URGENT &&
        r.status !== RequirementStatus.COMPLETED &&
        r.status !== RequirementStatus.REJECTED
      ) {
        urgentReqs += 1;
      }
    }

    const companyLeaderboard = companies.map((c) => {
      const adminsCount = c.users.filter((u) => u.role === UserRole.ADMIN).length;
      const clientsCount = c.users.filter((u) => u.role === UserRole.CLIENT).length;
      const pipeline = c.leads
        .filter((l) => l.status !== LeadStatus.LOST)
        .reduce((sum, l) => sum + (l.value ?? 0), 0);
      const openReqs = c.requirements.filter(
        (r) => r.status !== RequirementStatus.COMPLETED && r.status !== RequirementStatus.REJECTED
      ).length;
      const overdueCount = c.requirements.filter((r) => isOverdue(r.targetDate, r.status)).length;
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        plan: c.plan,
        industry: c.industry,
        logoColor: c.logoColor,
        isActive: c.isActive,
        adminsCount,
        clientsCount,
        leadsCount: c._count.leads,
        requirementsCount: c._count.requirements,
        openRequirements: openReqs,
        overdueRequirements: overdueCount,
        pipelineValue: pipeline,
      };
    });

    const alerts = [
      ...requirements
        .filter((r) => isOverdue(r.targetDate, r.status))
        .map((r) => ({
          id: r.id,
          kind: "REQUIREMENT",
          severity: "CRITICAL",
          title: `${r.code} overdue: ${r.title}`,
          subtitle: `${r.company.name} · Client: ${r.client.name}`,
          date: r.targetDate,
        })),
      ...requirements
        .filter(
          (r) =>
            r.priority === RequirementPriority.URGENT &&
            r.status !== RequirementStatus.COMPLETED &&
            r.status !== RequirementStatus.REJECTED &&
            !isOverdue(r.targetDate, r.status)
        )
        .map((r) => ({
          id: r.id,
          kind: "REQUIREMENT",
          severity: "WARNING",
          title: `Urgent requirement: ${r.title}`,
          subtitle: `${r.code} · ${r.company.name}`,
          date: r.targetDate,
        })),
      ...staleLeads.slice(0, 4).map((l) => ({
        id: l.id,
        kind: "LEAD",
        severity: "INFO",
        title: `Follow-up due: ${l.name}`,
        subtitle: `${l.company || "No company"} · Score ${l.score}`,
        date: l.updatedAt,
      })),
    ].slice(0, 8);

    res.json({
      role: user.role,
      kpis: {
        totalCompanies: companies.length,
        activeCompanies: companies.filter((c) => c.isActive).length,
        totalAdmins: users.filter((u) => u.role === UserRole.ADMIN).length,
        totalClients: users.filter((u) => u.role === UserRole.CLIENT).length,
        totalLeads: leads.length,
        hotLeads: leads.filter((l) => l.score >= 70 && l.status !== LeadStatus.LOST).length,
        totalPipelineValue,
        wonValue,
        totalRequirements: requirements.length,
        openRequirements: requirements.filter(
          (r) => r.status !== RequirementStatus.COMPLETED && r.status !== RequirementStatus.REJECTED
        ).length,
        overdueRequirements: overdueReqs,
        urgentRequirements: urgentReqs,
        totalRequirementBudget: totalReqBudget,
      },
      leadBreakdown,
      requirementBreakdown: reqBreakdown,
      companyLeaderboard,
      hotLeads: leads.filter((l) => l.status !== LeadStatus.LOST).slice(0, 5),
      alerts,
      recentAudits,
    });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// Audit Logs
// ==========================================
app.get(
  "/audit-logs",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const user = req.user!;
      const companyId =
        user.role === UserRole.SUPER_ADMIN
          ? queryStr(req.query.companyId)
          : (user.companyId ?? "__none__");

      const logs = await prisma.auditLog.findMany({
        where: companyId ? { companyId } : {},
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          company: { select: { id: true, name: true, logoColor: true } },
        },
      });
      res.json(logs);
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// Companies
// ==========================================
app.get("/companies", requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const search = queryStr(req.query.search);

    if (user.role === UserRole.CLIENT) {
      if (!user.companyId) {
        res.json([]);
        return;
      }
      const company = await prisma.company.findUnique({
        where: { id: user.companyId },
        select: {
          id: true,
          name: true,
          slug: true,
          industry: true,
          website: true,
          email: true,
          phone: true,
          address: true,
          logoColor: true,
          plan: true,
          isActive: true,
          users: {
            where: { role: UserRole.ADMIN, isActive: true },
            select: { id: true, name: true, email: true, title: true, phone: true },
          },
        },
      });
      res.json(company ? [company] : []);
      return;
    }

    const where: Prisma.CompanyWhereInput = {};
    if (user.role === UserRole.ADMIN) {
      where.id = user.companyId ?? "__none__";
    } else if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { industry: { contains: search, mode: "insensitive" } },
      ];
    }

    const companies = await prisma.company.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        users: {
          select: {
            id: true,
            loginId: true,
            name: true,
            email: true,
            role: true,
            title: true,
            phone: true,
            isActive: true,
            mustChangePassword: true,
            lastLoginAt: true,
          },
          orderBy: { role: "asc" },
        },
        _count: {
          select: { leads: true, requirements: true, users: true },
        },
      },
    });

    res.json(companies);
  } catch (err) {
    next(err);
  }
});

app.get("/companies/:id", requireAuth, async (req, res, next) => {
  try {
    const id = paramStr(req.params.id);
    const user = req.user!;
    if (user.role !== UserRole.SUPER_ADMIN && user.companyId !== id) {
      res.status(403).json({ error: "You can only view your own company profile." });
      return;
    }

    const company = await prisma.company.findUnique({
      where: { id },
      include: {
        users:
          user.role === UserRole.CLIENT
            ? {
                where: { role: UserRole.ADMIN, isActive: true },
                select: { id: true, name: true, email: true, title: true, phone: true },
              }
            : {
                select: {
                  id: true,
                  loginId: true,
                  name: true,
                  email: true,
                  role: true,
                  title: true,
                  phone: true,
                  isActive: true,
                  mustChangePassword: true,
                  lastLoginAt: true,
                },
              },
        _count: { select: { leads: true, requirements: true, users: true } },
      },
    });

    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }

    res.json(company);
  } catch (err) {
    next(err);
  }
});

app.post(
  "/companies",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN),
  async (req, res, next) => {
    try {
      const parsed = createCompanySchema.parse(req.body);
      const slug =
        parsed.slug?.trim().toLowerCase() ||
        parsed.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");

      const company = await prisma.company.create({
        data: {
          name: parsed.name.trim(),
          slug,
          industry: parsed.industry?.trim() || null,
          website: parsed.website?.trim() || null,
          email: parsed.email?.trim() || null,
          phone: parsed.phone?.trim() || null,
          address: parsed.address?.trim() || null,
          logoColor: parsed.logoColor || "#2563eb",
          plan: parsed.plan ?? CompanyPlan.GROWTH,
          isActive: parsed.isActive ?? true,
        },
        include: { _count: { select: { leads: true, requirements: true, users: true } } },
      });

      await logAudit({
        actor: req.user!,
        companyId: company.id,
        action: "COMPANY_CREATED",
        entityType: "Company",
        entityId: company.id,
        summary: `Created company workspace "${company.name}" (${company.plan}).`,
      });

      res.status(201).json(company);
    } catch (err) {
      next(err);
    }
  }
);

app.patch(
  "/companies/:id",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const user = req.user!;
      if (user.role === UserRole.ADMIN && user.companyId !== id) {
        res.status(403).json({ error: "You can only update your own company profile." });
        return;
      }

      const parsed = updateCompanySchema.parse(req.body);
      const updateData: Prisma.CompanyUpdateInput = {};
      if (parsed.name !== undefined) updateData.name = parsed.name.trim();
      if (parsed.industry !== undefined) updateData.industry = parsed.industry.trim() || null;
      if (parsed.website !== undefined) updateData.website = parsed.website.trim() || null;
      if (parsed.email !== undefined) updateData.email = parsed.email.trim() || null;
      if (parsed.phone !== undefined) updateData.phone = parsed.phone.trim() || null;
      if (parsed.address !== undefined) updateData.address = parsed.address.trim() || null;
      if (parsed.logoColor !== undefined) updateData.logoColor = parsed.logoColor;

      // Only Super Admin may change slug, plan, or active status
      if (user.role === UserRole.SUPER_ADMIN) {
        if (parsed.slug !== undefined) updateData.slug = parsed.slug.trim().toLowerCase();
        if (parsed.plan !== undefined) updateData.plan = parsed.plan;
        if (parsed.isActive !== undefined) updateData.isActive = parsed.isActive;
      }

      const company = await prisma.company.update({
        where: { id },
        data: updateData,
        include: { _count: { select: { leads: true, requirements: true, users: true } } },
      });

      await logAudit({
        actor: user,
        companyId: company.id,
        action: "COMPANY_UPDATED",
        entityType: "Company",
        entityId: company.id,
        summary: `Updated company profile for "${company.name}".`,
      });

      res.json(company);
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/companies/:id",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const existing = await prisma.company.findUnique({ where: { id }, select: { name: true } });
      if (!existing) {
        res.status(404).json({ error: "Company not found" });
        return;
      }
      await prisma.company.delete({ where: { id } });
      await logAudit({
        actor: req.user!,
        companyId: null,
        action: "COMPANY_DELETED",
        entityType: "Company",
        entityId: id,
        summary: `Deleted company "${existing.name}".`,
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// Users (Admins & Clients)
// ==========================================
app.get(
  "/users",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const user = req.user!;
      const roleParam = queryStr(req.query.role);
      const companyParam = queryStr(req.query.companyId);
      const search = queryStr(req.query.search);

      const where: Prisma.UserWhereInput = {};

      if (user.role === UserRole.ADMIN) {
        where.companyId = user.companyId ?? "__none__";
        where.role = { in: [UserRole.ADMIN, UserRole.CLIENT] };
      } else if (companyParam) {
        where.companyId = companyParam;
      }

      if (roleParam) {
        if (!Object.values(UserRole).includes(roleParam as UserRole)) {
          res.status(400).json({ error: `Invalid role: ${roleParam}` });
          return;
        }
        if (user.role === UserRole.ADMIN && roleParam === UserRole.SUPER_ADMIN) {
          res.status(403).json({ error: "Admins cannot list Super Admins." });
          return;
        }
        where.role = roleParam as UserRole;
      }

      if (search) {
        where.OR = [
          { loginId: { contains: search, mode: "insensitive" } },
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { title: { contains: search, mode: "insensitive" } },
        ];
      }

      const users = await prisma.user.findMany({
        where,
        orderBy: [{ role: "asc" }, { createdAt: "desc" }],
        include: {
          company: { select: { id: true, name: true, slug: true, logoColor: true, plan: true } },
          createdBy: { select: { id: true, loginId: true, name: true, role: true } },
          _count: {
            select: { submittedRequirements: true, assignedRequirements: true },
          },
        },
      });

      res.json(users.map((u) => sanitizeUser(u)));
    } catch (err) {
      next(err);
    }
  }
);

app.post(
  "/users",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const actor = req.user!;
      const data = createUserSchema.parse(req.body);

      if (actor.role === UserRole.ADMIN && data.role !== UserRole.CLIENT) {
        res.status(403).json({
          error: "Company Admins can only enroll Client accounts in their own company.",
        });
        return;
      }

      if (actor.role === UserRole.SUPER_ADMIN && data.role === UserRole.SUPER_ADMIN) {
        res.status(403).json({
          error: "Super Admin credentials are predefined and cannot be dynamically enrolled here.",
        });
        return;
      }

      const targetCompanyId =
        actor.role === UserRole.ADMIN
          ? actor.companyId
          : (data.companyId ?? null);

      if (!targetCompanyId) {
        res.status(400).json({ error: "Please select a company workspace for enrollment." });
        return;
      }

      const company = await prisma.company.findUnique({
        where: { id: targetCompanyId },
        select: { id: true, name: true, slug: true, isActive: true },
      });

      if (!company) {
        res.status(404).json({ error: "Selected company workspace not found." });
        return;
      }

      // Auto-generate unique enrollment Login ID + temporary password if not specified
      const loginId = await generateLoginId(data.role, company.slug);
      const plainPassword =
        data.password && data.password.trim().length >= 6
          ? data.password.trim()
          : generateTemporaryPassword(data.role);
      const issuedAt = new Date();

      const created = await prisma.user.create({
        data: {
          loginId,
          name: data.name.trim(),
          email: data.email.trim().toLowerCase(),
          passwordHash: hashPassword(plainPassword),
          role: data.role,
          title: data.title?.trim() || null,
          phone: data.phone?.trim() || null,
          companyId: company.id,
          createdById: actor.id,
          isActive: data.isActive ?? true,
          mustChangePassword: true,
          credentialsIssuedAt: issuedAt,
        },
        include: {
          company: { select: { id: true, name: true, slug: true, logoColor: true } },
          createdBy: { select: { id: true, loginId: true, name: true, role: true } },
          _count: { select: { submittedRequirements: true, assignedRequirements: true } },
        },
      });

      await logAudit({
        actor,
        companyId: company.id,
        action: data.role === UserRole.ADMIN ? "ADMIN_ENROLLED" : "CLIENT_ENROLLED",
        entityType: "User",
        entityId: created.id,
        summary: `Enrolled ${created.role} ${created.name} with Login ID ${created.loginId} (${created.email}) in ${company.name}.`,
      });

      res.status(201).json({
        user: sanitizeUser(created),
        issuedCredentials: {
          loginId: created.loginId,
          name: created.name,
          email: created.email,
          tempPassword: plainPassword,
          role: created.role,
          companyName: company.name,
          companySlug: company.slug,
          issuedByName: actor.name,
          issuedById: actor.loginId,
          issuedAt: issuedAt.toISOString(),
          isReset: false,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

app.post(
  "/users/:id/reset-credentials",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const actor = req.user!;
      const existing = await prisma.user.findUnique({
        where: { id },
        include: {
          company: { select: { id: true, name: true, slug: true } },
        },
      });

      if (!existing) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      if (existing.role === UserRole.SUPER_ADMIN) {
        res.status(403).json({
          error: "Predefined Super Admin credentials can only be changed via profile settings or .env.",
        });
        return;
      }

      if (
        actor.role === UserRole.ADMIN &&
        (existing.companyId !== actor.companyId || existing.role !== UserRole.CLIENT)
      ) {
        res.status(403).json({
          error: "Admins can only re-issue credentials for Clients in their own company.",
        });
        return;
      }

      const parsed = resetCredentialsSchema.parse(req.body || {});
      const plainPassword =
        parsed.password && parsed.password.trim().length >= 6
          ? parsed.password.trim()
          : generateTemporaryPassword(existing.role);
      const issuedAt = new Date();

      const updated = await prisma.user.update({
        where: { id },
        data: {
          passwordHash: hashPassword(plainPassword),
          mustChangePassword: true,
          credentialsIssuedAt: issuedAt,
        },
        include: {
          company: { select: { id: true, name: true, slug: true, logoColor: true } },
          createdBy: { select: { id: true, loginId: true, name: true, role: true } },
          _count: { select: { submittedRequirements: true, assignedRequirements: true } },
        },
      });

      await logAudit({
        actor,
        companyId: existing.companyId,
        action: "CREDENTIALS_REISSUED",
        entityType: "User",
        entityId: updated.id,
        summary: `Re-issued temporary credentials for ${updated.name} [${updated.loginId}].`,
      });

      res.json({
        user: sanitizeUser(updated),
        issuedCredentials: {
          loginId: updated.loginId,
          name: updated.name,
          email: updated.email,
          tempPassword: plainPassword,
          role: updated.role,
          companyName: existing.company?.name || "Workspace",
          companySlug: existing.company?.slug || "",
          issuedByName: actor.name,
          issuedById: actor.loginId,
          issuedAt: issuedAt.toISOString(),
          isReset: true,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

app.patch(
  "/users/:id",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const actor = req.user!;
      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      if (
        actor.role === UserRole.ADMIN &&
        (existing.companyId !== actor.companyId || existing.role !== UserRole.CLIENT)
      ) {
        res.status(403).json({
          error: "Admins can only manage Client accounts in their own company.",
        });
        return;
      }

      const data = updateUserSchema.parse(req.body);
      const updateData: Prisma.UserUpdateInput = {};
      if (data.name !== undefined) updateData.name = data.name.trim();
      if (data.title !== undefined) updateData.title = data.title;
      if (data.phone !== undefined) updateData.phone = data.phone;
      if (data.isActive !== undefined) updateData.isActive = data.isActive;
      if (data.password) updateData.passwordHash = hashPassword(data.password);
      if (actor.role === UserRole.SUPER_ADMIN && data.companyId !== undefined) {
        updateData.company = data.companyId
          ? { connect: { id: data.companyId } }
          : { disconnect: true };
      }

      const updated = await prisma.user.update({
        where: { id },
        data: updateData,
        include: {
          company: { select: { id: true, name: true, slug: true, logoColor: true } },
          createdBy: { select: { id: true, loginId: true, name: true, role: true } },
          _count: { select: { submittedRequirements: true, assignedRequirements: true } },
        },
      });

      await logAudit({
        actor,
        companyId: updated.companyId,
        action: "USER_UPDATED",
        entityType: "User",
        entityId: updated.id,
        summary: `Updated account for ${updated.name} (active: ${updated.isActive}).`,
      });

      res.json(sanitizeUser(updated));
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/users/:id",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const actor = req.user!;
      if (id === actor.id) {
        res.status(400).json({ error: "You cannot delete your own account." });
        return;
      }

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      if (
        actor.role === UserRole.ADMIN &&
        (existing.companyId !== actor.companyId || existing.role !== UserRole.CLIENT)
      ) {
        res.status(403).json({
          error: "Admins can only remove Client accounts in their own company.",
        });
        return;
      }

      await prisma.user.delete({ where: { id } });
      await logAudit({
        actor,
        companyId: existing.companyId,
        action: "USER_DELETED",
        entityType: "User",
        entityId: id,
        summary: `Removed ${existing.role} account ${existing.email}.`,
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// Leads & Notes (Super Admin + Admin)
// ==========================================
app.get(
  "/leads",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const user = req.user!;
      const statusParam = queryStr(req.query.status);
      const search = queryStr(req.query.search);
      const companyParam = queryStr(req.query.companyId);
      const tierParam = queryStr(req.query.tier);

      const where: Prisma.LeadWhereInput = {};

      if (user.role === UserRole.ADMIN) {
        where.companyId = user.companyId ?? "__none__";
      } else if (companyParam) {
        where.companyId = companyParam;
      }

      if (statusParam) {
        if (!Object.values(LeadStatus).includes(statusParam as LeadStatus)) {
          res.status(400).json({ error: `Invalid status: ${statusParam}` });
          return;
        }
        where.status = statusParam as LeadStatus;
      }

      if (tierParam === "HOT") where.score = { gte: 70 };
      else if (tierParam === "WARM") where.score = { gte: 40, lt: 70 };
      else if (tierParam === "COLD") where.score = { lt: 40 };

      if (search) {
        where.OR = [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { company: { contains: search, mode: "insensitive" } },
        ];
      }

      const leads = await prisma.lead.findMany({
        where,
        orderBy: [{ score: "desc" }, { createdAt: "desc" }],
        include: {
          companyRef: { select: { id: true, name: true, logoColor: true } },
          _count: { select: { notes: true } },
        },
      });

      res.json(
        leads.map((lead) => ({
          ...lead,
          scoreBreakdown: computeLeadScore({
            status: lead.status,
            source: lead.source,
            phone: lead.phone,
            company: lead.company,
            value: lead.value,
            noteCount: lead._count.notes,
          }),
        }))
      );
    } catch (err) {
      next(err);
    }
  }
);

app.get(
  "/leads/:id",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const user = req.user!;
      const lead = await prisma.lead.findUnique({
        where: { id },
        include: {
          companyRef: { select: { id: true, name: true, logoColor: true } },
          notes: {
            orderBy: { createdAt: "desc" },
            include: {
              author: { select: { id: true, name: true, role: true } },
            },
          },
        },
      });

      if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
      }

      if (user.role === UserRole.ADMIN && lead.companyId !== user.companyId) {
        res.status(403).json({ error: "Lead belongs to another company." });
        return;
      }

      res.json({
        ...lead,
        scoreBreakdown: computeLeadScore({
          status: lead.status,
          source: lead.source,
          phone: lead.phone,
          company: lead.company,
          value: lead.value,
          noteCount: lead.notes.length,
        }),
      });
    } catch (err) {
      next(err);
    }
  }
);

app.post(
  "/leads",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const user = req.user!;
      const data = createLeadSchema.parse(req.body);
      const companyId =
        user.role === UserRole.ADMIN ? user.companyId : (data.companyId ?? null);

      const status = data.status ?? LeadStatus.NEW;
      const score = computeLeadScore({
        status,
        source: data.source,
        phone: data.phone,
        company: data.company,
        value: data.value ?? 0,
        noteCount: 0,
      }).total;

      const lead = await prisma.lead.create({
        data: compact({
          name: data.name.trim(),
          email: data.email.trim().toLowerCase(),
          phone: data.phone?.trim() || null,
          company: data.company?.trim() || null,
          companyId,
          status,
          source: data.source?.trim() || "Website",
          value: data.value ?? 0,
          score,
          nextFollowUpAt: parseOptionalDate(data.nextFollowUpAt) ?? null,
        }) as any,
        include: {
          companyRef: { select: { id: true, name: true, logoColor: true } },
          _count: { select: { notes: true } },
        },
      });

      await logAudit({
        actor: user,
        companyId,
        action: "LEAD_CREATED",
        entityType: "Lead",
        entityId: lead.id,
        summary: `Added lead "${lead.name}" (score ${score}).`,
      });

      res.status(201).json(lead);
    } catch (err) {
      next(err);
    }
  }
);

app.patch(
  "/leads/:id",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const user = req.user!;
      const existing = await prisma.lead.findUnique({
        where: { id },
        include: { _count: { select: { notes: true } } },
      });

      if (!existing) {
        res.status(404).json({ error: "Lead not found" });
        return;
      }

      if (user.role === UserRole.ADMIN && existing.companyId !== user.companyId) {
        res.status(403).json({ error: "Lead belongs to another company." });
        return;
      }

      const data = updateLeadSchema.parse(req.body);
      const nextStatus = data.status ?? existing.status;
      const nextSource = data.source !== undefined ? data.source : existing.source;
      const nextPhone = data.phone !== undefined ? data.phone : existing.phone;
      const nextCompany = data.company !== undefined ? data.company : existing.company;
      const nextValue = data.value !== undefined ? data.value : existing.value;

      const scoreBreakdown = computeLeadScore({
        status: nextStatus,
        source: nextSource,
        phone: nextPhone,
        company: nextCompany,
        value: nextValue,
        noteCount: existing._count.notes,
      });

      const updateData: Prisma.LeadUpdateInput = { score: scoreBreakdown.total };
      if (data.name !== undefined) updateData.name = data.name.trim();
      if (data.email !== undefined) updateData.email = data.email.trim().toLowerCase();
      if (data.phone !== undefined) updateData.phone = data.phone;
      if (data.company !== undefined) updateData.company = data.company;
      if (data.status !== undefined) updateData.status = data.status;
      if (data.source !== undefined) updateData.source = data.source;
      if (data.value !== undefined) updateData.value = data.value;
      if (data.nextFollowUpAt !== undefined) {
        const parsedDate = parseOptionalDate(data.nextFollowUpAt);
        if (parsedDate !== undefined) updateData.nextFollowUpAt = parsedDate;
      }
      if (user.role === UserRole.SUPER_ADMIN && data.companyId !== undefined) {
        updateData.companyRef = data.companyId
          ? { connect: { id: data.companyId } }
          : { disconnect: true };
      }

      const lead = await prisma.lead.update({
        where: { id },
        data: updateData,
        include: {
          companyRef: { select: { id: true, name: true, logoColor: true } },
          _count: { select: { notes: true } },
        },
      });

      if (data.status && data.status !== existing.status) {
        await logAudit({
          actor: user,
          companyId: lead.companyId,
          action: "LEAD_STATUS_CHANGED",
          entityType: "Lead",
          entityId: lead.id,
          summary: `Moved lead "${lead.name}" from ${existing.status} to ${data.status}.`,
        });
      }

      res.json({ ...lead, scoreBreakdown });
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/leads/:id",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = paramStr(req.params.id);
      const user = req.user!;
      const existing = await prisma.lead.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: "Lead not found" });
        return;
      }
      if (user.role === UserRole.ADMIN && existing.companyId !== user.companyId) {
        res.status(403).json({ error: "Lead belongs to another company." });
        return;
      }

      await prisma.lead.delete({ where: { id } });
      await logAudit({
        actor: user,
        companyId: existing.companyId,
        action: "LEAD_DELETED",
        entityType: "Lead",
        entityId: id,
        summary: `Deleted lead "${existing.name}".`,
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

app.post(
  "/leads/:id/notes",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const leadId = paramStr(req.params.id);
      const user = req.user!;
      const lead = await prisma.lead.findUnique({
        where: { id: leadId },
        include: { _count: { select: { notes: true } } },
      });

      if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
      }
      if (user.role === UserRole.ADMIN && lead.companyId !== user.companyId) {
        res.status(403).json({ error: "Lead belongs to another company." });
        return;
      }

      const data = createNoteSchema.parse(req.body);
      const note = await prisma.note.create({
        data: {
          leadId,
          authorId: user.id,
          content: data.content.trim(),
          type: data.type ?? NoteType.NOTE,
        },
        include: {
          author: { select: { id: true, name: true, role: true } },
        },
      });

      // Recompute lead score with new engagement count
      const newScore = computeLeadScore({
        status: lead.status,
        source: lead.source,
        phone: lead.phone,
        company: lead.company,
        value: lead.value,
        noteCount: lead._count.notes + 1,
      }).total;

      await prisma.lead.update({
        where: { id: leadId },
        data: { score: newScore },
      });

      res.status(201).json({ ...note, updatedLeadScore: newScore });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// Customer Requirements (All 3 Roles)
// ==========================================
app.get("/requirements", requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const statusParam = queryStr(req.query.status);
    const priorityParam = queryStr(req.query.priority);
    const companyParam = queryStr(req.query.companyId);
    const clientParam = queryStr(req.query.clientId);
    const search = queryStr(req.query.search);

    const where: Prisma.RequirementWhereInput = {};

    if (user.role === UserRole.CLIENT) {
      where.clientId = user.id;
      where.companyId = user.companyId ?? "__none__";
    } else if (user.role === UserRole.ADMIN) {
      where.companyId = user.companyId ?? "__none__";
      if (clientParam) where.clientId = clientParam;
    } else {
      if (companyParam) where.companyId = companyParam;
      if (clientParam) where.clientId = clientParam;
    }

    if (statusParam) {
      if (!Object.values(RequirementStatus).includes(statusParam as RequirementStatus)) {
        res.status(400).json({ error: `Invalid requirement status: ${statusParam}` });
        return;
      }
      where.status = statusParam as RequirementStatus;
    }

    if (priorityParam) {
      if (!Object.values(RequirementPriority).includes(priorityParam as RequirementPriority)) {
        res.status(400).json({ error: `Invalid priority: ${priorityParam}` });
        return;
      }
      where.priority = priorityParam as RequirementPriority;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
      ];
    }

    const requirements = await prisma.requirement.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        company: { select: { id: true, name: true, slug: true, logoColor: true } },
        client: { select: { id: true, name: true, email: true, title: true } },
        assignedAdmin: { select: { id: true, name: true, email: true, title: true } },
        _count: {
          select: {
            milestones: true,
            comments:
              user.role === UserRole.CLIENT
                ? { where: { isInternal: false } }
                : true,
          },
        },
      },
    });

    res.json(
      requirements.map((r) => ({
        ...r,
        isOverdue: isOverdue(r.targetDate, r.status),
      }))
    );
  } catch (err) {
    next(err);
  }
});

app.get("/requirements/:id", requireAuth, async (req, res, next) => {
  try {
    const id = paramStr(req.params.id);
    const user = req.user!;

    const requirement = await prisma.requirement.findUnique({
      where: { id },
      include: {
        company: { select: { id: true, name: true, slug: true, logoColor: true, email: true, phone: true } },
        client: { select: { id: true, name: true, email: true, title: true, phone: true } },
        assignedAdmin: { select: { id: true, name: true, email: true, title: true, phone: true } },
        milestones: { orderBy: { createdAt: "asc" } },
        comments: {
          where: user.role === UserRole.CLIENT ? { isInternal: false } : {},
          orderBy: { createdAt: "asc" },
          include: {
            author: { select: { id: true, name: true, email: true, role: true } },
          },
        },
      },
    });

    if (!requirement) {
      res.status(404).json({ error: "Requirement not found" });
      return;
    }

    if (user.role === UserRole.CLIENT && requirement.clientId !== user.id) {
      res.status(403).json({ error: "You can only view your own requirements." });
      return;
    }

    if (user.role === UserRole.ADMIN && requirement.companyId !== user.companyId) {
      res.status(403).json({ error: "This requirement belongs to another company." });
      return;
    }

    res.json({
      ...requirement,
      isOverdue: isOverdue(requirement.targetDate, requirement.status),
    });
  } catch (err) {
    next(err);
  }
});

app.post("/requirements", requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const data = createRequirementSchema.parse(req.body);

    let companyId: string | null = null;
    let clientId: string | null = null;
    let assignedAdminId: string | null = data.assignedAdminId ?? null;

    if (user.role === UserRole.CLIENT) {
      if (!user.companyId) {
        res.status(400).json({ error: "Your account is not linked to a company." });
        return;
      }
      companyId = user.companyId;
      clientId = user.id;
      const defaultAdmin = await prisma.user.findFirst({
        where: { companyId, role: UserRole.ADMIN, isActive: true },
        select: { id: true },
      });
      assignedAdminId = defaultAdmin?.id ?? null;
    } else if (user.role === UserRole.ADMIN) {
      companyId = user.companyId;
      if (!companyId || !data.clientId) {
        res.status(400).json({ error: "Please select a client from your company." });
        return;
      }
      const client = await prisma.user.findFirst({
        where: { id: data.clientId, companyId, role: UserRole.CLIENT },
        select: { id: true },
      });
      if (!client) {
        res.status(404).json({ error: "Selected client does not belong to your company." });
        return;
      }
      clientId = client.id;
      assignedAdminId = assignedAdminId ?? user.id;
    } else {
      if (!data.clientId) {
        res.status(400).json({ error: "Please select a client for this requirement." });
        return;
      }
      const client = await prisma.user.findUnique({
        where: { id: data.clientId },
        select: { id: true, companyId: true },
      });
      if (!client || !client.companyId) {
        res.status(404).json({ error: "Selected client not found or missing company." });
        return;
      }
      clientId = client.id;
      companyId = data.companyId ?? client.companyId;
    }

    const created = await prisma.requirement.create({
      data: {
        code: generateRequirementCode(),
        title: data.title.trim(),
        category: data.category?.trim() || "General",
        description: data.description.trim(),
        priority: data.priority ?? RequirementPriority.MEDIUM,
        budget: data.budget ?? null,
        targetDate: parseOptionalDate(data.targetDate) ?? null,
        tags: data.tags?.map((t) => t.trim()).filter(Boolean) ?? [],
        companyId,
        clientId,
        assignedAdminId,
      },
      include: {
        company: { select: { id: true, name: true, slug: true, logoColor: true } },
        client: { select: { id: true, name: true, email: true, title: true } },
        assignedAdmin: { select: { id: true, name: true, email: true, title: true } },
        _count: { select: { milestones: true, comments: true } },
      },
    });

    await logAudit({
      actor: user,
      companyId,
      action: "REQUIREMENT_CREATED",
      entityType: "Requirement",
      entityId: created.id,
      summary: `Submitted ${created.code}: "${created.title}" (${created.priority}).`,
    });

    res.status(201).json({ ...created, isOverdue: isOverdue(created.targetDate, created.status) });
  } catch (err) {
    next(err);
  }
});

app.patch("/requirements/:id", requireAuth, async (req, res, next) => {
  try {
    const id = paramStr(req.params.id);
    const user = req.user!;
    const existing = await prisma.requirement.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ error: "Requirement not found" });
      return;
    }

    if (user.role === UserRole.ADMIN && existing.companyId !== user.companyId) {
      res.status(403).json({ error: "This requirement belongs to another company." });
      return;
    }
    if (user.role === UserRole.CLIENT && existing.clientId !== user.id) {
      res.status(403).json({ error: "You can only update your own requirements." });
      return;
    }

    const data = updateRequirementSchema.parse(req.body);
    const updateData: Prisma.RequirementUpdateInput = {};

    if (user.role === UserRole.CLIENT) {
      const canEditDetails =
        existing.status === RequirementStatus.SUBMITTED ||
        existing.status === RequirementStatus.IN_REVIEW;

      if (data.status && data.status !== existing.status) {
        const isClientApproval =
          existing.status === RequirementStatus.AWAITING_CLIENT &&
          (data.status === RequirementStatus.COMPLETED || data.status === RequirementStatus.IN_PROGRESS);
        if (!isClientApproval) {
          res.status(403).json({
            error: "Clients can only approve or request revision when a requirement is Awaiting Client review.",
          });
          return;
        }
        updateData.status = data.status;
        if (data.status === RequirementStatus.COMPLETED) {
          updateData.progress = 100;
        }
      }

      if (canEditDetails) {
        if (data.title !== undefined) updateData.title = data.title.trim();
        if (data.category !== undefined) updateData.category = data.category.trim();
        if (data.description !== undefined) updateData.description = data.description.trim();
        if (data.priority !== undefined) updateData.priority = data.priority;
        if (data.budget !== undefined) updateData.budget = data.budget;
        if (data.targetDate !== undefined) {
          const parsedDate = parseOptionalDate(data.targetDate);
          if (parsedDate !== undefined) updateData.targetDate = parsedDate;
        }
        if (data.tags !== undefined) updateData.tags = data.tags.map((t) => t.trim()).filter(Boolean);
      }
    } else {
      if (data.title !== undefined) updateData.title = data.title.trim();
      if (data.category !== undefined) updateData.category = data.category.trim();
      if (data.description !== undefined) updateData.description = data.description.trim();
      if (data.status !== undefined) updateData.status = data.status;
      if (data.priority !== undefined) updateData.priority = data.priority;
      if (data.budget !== undefined) updateData.budget = data.budget;
      if (data.targetDate !== undefined) {
        const parsedDate = parseOptionalDate(data.targetDate);
        if (parsedDate !== undefined) updateData.targetDate = parsedDate;
      }
      if (data.progress !== undefined) updateData.progress = data.progress;
      if (data.tags !== undefined) updateData.tags = data.tags.map((t) => t.trim()).filter(Boolean);
      if (data.assignedAdminId !== undefined) {
        updateData.assignedAdmin = data.assignedAdminId
          ? { connect: { id: data.assignedAdminId } }
          : { disconnect: true };
      }
      if (data.status === RequirementStatus.COMPLETED && data.progress === undefined) {
        updateData.progress = 100;
      }
    }

    const updated = await prisma.requirement.update({
      where: { id },
      data: updateData,
      include: {
        company: { select: { id: true, name: true, slug: true, logoColor: true } },
        client: { select: { id: true, name: true, email: true, title: true } },
        assignedAdmin: { select: { id: true, name: true, email: true, title: true } },
        milestones: { orderBy: { createdAt: "asc" } },
        _count: {
          select: {
            milestones: true,
            comments:
              user.role === UserRole.CLIENT ? { where: { isInternal: false } } : true,
          },
        },
      },
    });

    if (data.status && data.status !== existing.status) {
      await logAudit({
        actor: user,
        companyId: updated.companyId,
        action: "REQUIREMENT_STATUS_CHANGED",
        entityType: "Requirement",
        entityId: updated.id,
        summary: `${updated.code} moved from ${existing.status} to ${data.status}.`,
      });
    }

    res.json({ ...updated, isOverdue: isOverdue(updated.targetDate, updated.status) });
  } catch (err) {
    next(err);
  }
});

app.delete("/requirements/:id", requireAuth, async (req, res, next) => {
  try {
    const id = paramStr(req.params.id);
    const user = req.user!;
    const existing = await prisma.requirement.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ error: "Requirement not found" });
      return;
    }

    if (user.role === UserRole.ADMIN && existing.companyId !== user.companyId) {
      res.status(403).json({ error: "Requirement belongs to another company." });
      return;
    }
    if (
      user.role === UserRole.CLIENT &&
      (existing.clientId !== user.id || existing.status !== RequirementStatus.SUBMITTED)
    ) {
      res.status(403).json({
        error: "Clients can only withdraw requirements that are still in SUBMITTED state.",
      });
      return;
    }

    await prisma.requirement.delete({ where: { id } });
    await logAudit({
      actor: user,
      companyId: existing.companyId,
      action: "REQUIREMENT_DELETED",
      entityType: "Requirement",
      entityId: id,
      summary: `Removed requirement ${existing.code} ("${existing.title}").`,
    });

    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

app.post("/requirements/:id/comments", requireAuth, async (req, res, next) => {
  try {
    const requirementId = paramStr(req.params.id);
    const user = req.user!;
    const requirement = await prisma.requirement.findUnique({ where: { id: requirementId } });

    if (!requirement) {
      res.status(404).json({ error: "Requirement not found" });
      return;
    }
    if (user.role === UserRole.CLIENT && requirement.clientId !== user.id) {
      res.status(403).json({ error: "Access denied" });
      return;
    }
    if (user.role === UserRole.ADMIN && requirement.companyId !== user.companyId) {
      res.status(403).json({ error: "Access denied" });
      return;
    }

    const data = createCommentSchema.parse(req.body);
    const isInternal = user.role === UserRole.CLIENT ? false : Boolean(data.isInternal);

    const comment = await prisma.requirementComment.create({
      data: {
        requirementId,
        authorId: user.id,
        body: data.body.trim(),
        isInternal,
      },
      include: {
        author: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    res.status(201).json(comment);
  } catch (err) {
    next(err);
  }
});

app.post(
  "/requirements/:id/milestones",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const requirementId = paramStr(req.params.id);
      const user = req.user!;
      const requirement = await prisma.requirement.findUnique({ where: { id: requirementId } });
      if (!requirement) {
        res.status(404).json({ error: "Requirement not found" });
        return;
      }
      if (user.role === UserRole.ADMIN && requirement.companyId !== user.companyId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const data = createMilestoneSchema.parse(req.body);
      const milestone = await prisma.requirementMilestone.create({
        data: {
          requirementId,
          title: data.title.trim(),
          dueDate: parseOptionalDate(data.dueDate) ?? null,
        },
      });
      const progress = await recalculateRequirementProgress(requirementId);

      res.status(201).json({ milestone, progress });
    } catch (err) {
      next(err);
    }
  }
);

app.patch(
  "/requirements/:id/milestones/:milestoneId",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const requirementId = paramStr(req.params.id);
      const milestoneId = paramStr(req.params.milestoneId);
      const user = req.user!;
      const requirement = await prisma.requirement.findUnique({ where: { id: requirementId } });
      if (!requirement) {
        res.status(404).json({ error: "Requirement not found" });
        return;
      }
      if (user.role === UserRole.ADMIN && requirement.companyId !== user.companyId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const data = updateMilestoneSchema.parse(req.body);
      const updateData: Prisma.RequirementMilestoneUpdateInput = {};
      if (data.title !== undefined) updateData.title = data.title.trim();
      if (data.isDone !== undefined) updateData.isDone = data.isDone;
      if (data.dueDate !== undefined) {
        const parsedDate = parseOptionalDate(data.dueDate);
        if (parsedDate !== undefined) updateData.dueDate = parsedDate;
      }

      const milestone = await prisma.requirementMilestone.update({
        where: { id: milestoneId },
        data: updateData,
      });
      const progress = await recalculateRequirementProgress(requirementId);

      res.json({ milestone, progress });
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/requirements/:id/milestones/:milestoneId",
  requireAuth,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const requirementId = paramStr(req.params.id);
      const milestoneId = paramStr(req.params.milestoneId);
      const user = req.user!;
      const requirement = await prisma.requirement.findUnique({ where: { id: requirementId } });
      if (!requirement) {
        res.status(404).json({ error: "Requirement not found" });
        return;
      }
      if (user.role === UserRole.ADMIN && requirement.companyId !== user.companyId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      await prisma.requirementMilestone.delete({ where: { id: milestoneId } });
      const progress = await recalculateRequirementProgress(requirementId);

      res.json({ deleted: true, progress });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// Global Error Handler
// ==========================================
app.use(
  (
    err: any,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof z.ZodError) {
      res.status(400).json({
        error: "Validation failed",
        details: err.flatten().fieldErrors,
      });
      return;
    }
    if (err?.code === "P2002") {
      const target = Array.isArray(err?.meta?.target)
        ? err.meta.target.join(", ")
        : "record";
      res.status(409).json({
        error: `A record with this unique value (${target}) already exists.`,
      });
      return;
    }
    if (err?.code === "P2025") {
      res.status(404).json({ error: "Requested record was not found." });
      return;
    }
    if (err?.code === "P2003") {
      res.status(400).json({
        error: "Referenced record does not exist or cannot be linked.",
      });
      return;
    }

    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
);

async function ensurePredefinedSuperAdmin() {
  const loginId = process.env.SUPER_ADMIN_ID || "ZSA-0001";
  const name = process.env.SUPER_ADMIN_NAME || "Aarav Mehta";
  const email = (process.env.SUPER_ADMIN_EMAIL || "superadmin@zolvit.io")
    .trim()
    .toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || "Super@123";

  try {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { loginId }],
      },
      select: { id: true, loginId: true, email: true },
    });

    if (!existing) {
      const created = await prisma.user.create({
        data: {
          loginId,
          name,
          email,
          passwordHash: hashPassword(password),
          role: UserRole.SUPER_ADMIN,
          title: "Platform Super Admin",
          isActive: true,
          mustChangePassword: false,
          credentialsIssuedAt: new Date(),
        },
      });
      await logAudit({
        actor: {
          id: created.id,
          email: created.email,
          role: created.role,
          companyId: null,
        },
        action: "SUPER_ADMIN_INITIALIZED",
        entityType: "User",
        entityId: created.id,
        summary: `Initialized predefined Super Admin (${created.loginId} / ${created.email}).`,
      });
      console.log(`[bootstrap] Predefined Super Admin ready: ${loginId} (${email})`);
    }
  } catch (err) {
    console.warn("[bootstrap] Could not verify predefined Super Admin yet:", (err as Error)?.message);
  }
}

app.listen(PORT, () => {
  console.log(`Zolvit CRM API running on http://localhost:${PORT}`);
  void ensurePredefinedSuperAdmin();
});
