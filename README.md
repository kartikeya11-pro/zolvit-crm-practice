# Zolvit CRM
# Zolvit CRM · Controlled 3-Way Enrollment Workspace

Full-stack CRM with **strict invite-only 3-Way Authentication** (**Super Admin → Admin → Client**), auto-generated Login IDs on every enrollment, one-time credential issuance slips, forced first-login password setup, multi-tenant company isolation, customer requirements collaboration, smart lead scoring, Kanban pipeline, SLA radar, immutable audit trails, and CSV exports.

Built with Node.js, TypeScript, Express 5, Prisma 7, PostgreSQL, and React 19 + Vite — **zero extra npm dependencies required**.

## Enrollment & Credential Hierarchy

```text
Predefined Super Admin (ZSA-0001)  [configured in .env & auto-ensured on startup]
  └── Provisions Companies
  └── Enrolls Company Admins → Auto-issues ADM-1001, ADM-1002... + Temp Password Slip
        └── Enrolls Company Clients → Auto-issues CLT-XXX-2001... + Temp Password Slip
              └── First Login forces permanent private password setup
```

- **No public self-registration:** `POST /auth/register-client` is disabled (`403`).
- **Login with ID or Email:** Users can sign in using their issued Login ID (`ZSA-0001`, `ADM-1001`, `CLT-BRI-2001`) **or** their registered email address.
- **Credential Slip & Re-issue:** After enrolling an Admin or Client (or clicking **Re-issue**), a one-time **Credentials Issued** slip pops up with Copy and Download `.txt` actions.
- **Forced First-Login Password Change:** Every newly enrolled Admin/Client and every reset account has `mustChangePassword = true` and must set a private password before entering the workspace.
- **Full Provenance:** Every Admin and Client record stores `createdById` so the directory clearly shows **Enrolled By** (`Name [ID]`).

## Predefined Super Admin Credentials

Configured via `.env` (defaults shown below):

| Field | Env Variable | Default |
| :--- | :--- | :--- |
| Login ID | `SUPER_ADMIN_ID` | `ZSA-0001` |
| Name | `SUPER_ADMIN_NAME` | `Aarav Mehta` |
| Email | `SUPER_ADMIN_EMAIL` | `superadmin@zolvit.io` |
| Password | `SUPER_ADMIN_PASSWORD` | `Super@123` |

## Setup (Run in PowerShell)

1. **Configure `.env`** (see [`.env.example`](.env.example)):
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/zolvit_crm?schema=public"
   PORT=4000
   JWT_SECRET="change-this-to-a-long-random-secret"

   SUPER_ADMIN_ID="ZSA-0001"
   SUPER_ADMIN_NAME="Aarav Mehta"
   SUPER_ADMIN_EMAIL="superadmin@zolvit.io"
   SUPER_ADMIN_PASSWORD="Super@123"
   ```
2. **Apply the updated Prisma schema, regenerate Prisma Client, and initialize the predefined Super Admin:**
   ```powershell
   npx prisma db push
   npx prisma generate
   npx tsx prisma/seed.ts
   ```
   *(If upgrading an existing database that already has rows in `User` without `loginId`, drop/reset the dev table or run `npx prisma db push --force-reset` in dev.)*
3. **Start the Backend API (port 4000):**
   ```powershell
   npx tsx watch src/server.ts
   ```
4. **Start the Frontend Dashboard (new terminal):**
   ```powershell
   cd frontend
   npm run dev
   ```

## First-Run Walkthrough

1. Open the app → **Super Admin** tab → Sign in with `ZSA-0001` (or `superadmin@zolvit.io`) + `Super@123`.
2. Go to **Companies** → Click **Provision Company** (e.g. `BrightTech Solutions`, code `brighttech`).
3. Go to **Admins & Clients** → Click **Enroll Admin / Client** → Select `Company Admin` + company → Submit → Copy or download the issued **`ADM-1001` Credential Slip** and share it with your Admin.
4. Sign out → **Admin** tab → Sign in with `ADM-1001` + issued temporary password → Set a permanent private password.
5. In the Admin portal → Go to **Company Clients** → Click **Enroll New Client** → Submit → Copy or download the issued **`CLT-BRI-2001` Credential Slip** and share it with your Client.
6. Sign out → **Client** tab → Sign in with `CLT-BRI-2001` + temporary password → Set a private password → Submit and track Customer Requirements!

## Key API Endpoints

- **Auth:** `GET /health`, `GET /auth/portal-info`, `POST /auth/login`, `POST /auth/complete-first-login`, `GET /auth/me`, `PATCH /auth/profile`
- **Enrollment & Credentials:** `GET /users`, `POST /users` (auto-generates `loginId` + temp password slip), `POST /users/:id/reset-credentials`, `PATCH /users/:id`, `DELETE /users/:id`
- **Companies:** `GET /companies`, `GET /companies/:id`, `POST /companies`, `PATCH /companies/:id`, `DELETE /companies/:id`
- **Dashboard & Audit:** `GET /dashboard/summary`, `GET /audit-logs`
- **Leads & Notes:** `GET/POST /leads`, `GET/PATCH/DELETE /leads/:id`, `POST /leads/:id/notes`
- **Requirements:** `GET/POST /requirements`, `GET/PATCH/DELETE /requirements/:id`, `POST /requirements/:id/comments`, `POST/PATCH/DELETE /requirements/:id/milestones`
