import "dotenv/config";
import express from "express";
import cors from "cors";
import { z } from "zod";
import { prisma } from "./db";
import { LeadStatus, NoteType } from "./generated/prisma/client";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

// Validation schemas
const createLeadSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().optional(),
  company: z.string().optional(),
  status: z.nativeEnum(LeadStatus).optional(),
  source: z.string().optional(),
});

const updateLeadSchema = createLeadSchema.partial();

const createNoteSchema = z.object({
  content: z.string().min(1, "Content is required"),
  type: z.nativeEnum(NoteType).optional(),
});

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// GET /leads?status=NEW&search=john
app.get("/leads", async (req, res, next) => {
  try {
    const statusParam = req.query.status as string | undefined;
    const search = req.query.search as string | undefined;

    const where: any = {};

    if (statusParam) {
      if (!Object.values(LeadStatus).includes(statusParam as LeadStatus)) {
        res.status(400).json({ error: `Invalid status: ${statusParam}` });
        return;
      }
      where.status = statusParam as LeadStatus;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { company: { contains: search, mode: "insensitive" } },
      ];
    }

    const leads = await prisma.lead.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { notes: true } } },
    });

    res.json(leads);
  } catch (err) {
    next(err);
  }
});

// GET /leads/:id
app.get("/leads/:id", async (req, res, next) => {
  try {
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: { notes: { orderBy: { createdAt: "desc" } } },
    });

    if (!lead) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }

    res.json(lead);
  } catch (err) {
    next(err);
  }
});

// POST /leads
app.post("/leads", async (req, res, next) => {
  try {
    const data = createLeadSchema.parse(req.body);
    const lead = await prisma.lead.create({ data });
    res.status(201).json(lead);
  } catch (err) {
    next(err);
  }
});

// PATCH /leads/:id
app.patch("/leads/:id", async (req, res, next) => {
  try {
    const data = updateLeadSchema.parse(req.body);
    const lead = await prisma.lead.update({
      where: { id: req.params.id },
      data,
    });
    res.json(lead);
  } catch (err) {
    next(err);
  }
});

// DELETE /leads/:id
app.delete("/leads/:id", async (req, res, next) => {
  try {
    await prisma.lead.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// POST /leads/:id/notes
app.post("/leads/:id/notes", async (req, res, next) => {
  try {
    const data = createNoteSchema.parse(req.body);
    const note = await prisma.note.create({
      data: {
        ...data,
        leadId: req.params.id,
      },
    });
    res.status(201).json(note);
  } catch (err) {
    next(err);
  }
});

// Global error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: "Validation failed", details: err.flatten().fieldErrors });
    return;
  }
  if (err?.code === "P2002") {
    res.status(409).json({ error: "A lead with this email already exists" });
    return;
  }
  if (err?.code === "P2025") {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  if (err?.code === "P2003") {
    res.status(404).json({ error: "Lead not found for this note" });
    return;
  }

  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`CRM API running on http://localhost:${PORT}`);
});