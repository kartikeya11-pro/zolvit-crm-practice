[System.IO.File]::WriteAllText("$PWD\README.md", @'
# Zolvit CRM Practice

A full-stack CRM application built with Node.js, TypeScript, Express, Prisma 7, and PostgreSQL, paired with a Vite + React dashboard.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and update `DATABASE_URL` with your PostgreSQL password.
3. Run:
   ```bash
   npx prisma migrate dev
   npx prisma generate
   npx tsx prisma/seed.ts