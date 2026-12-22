# Zolvit CRM

Full-stack CRM built with Node.js, TypeScript, Express, Prisma 7, PostgreSQL, and a Vite + React dashboard.

## Repository layout

- `src/`: Express API
- `prisma/`: Prisma schema, migrations, and seed data
- `frontend/`: Vite + React dashboard

## Local setup

1. Install the backend dependencies from the repository root:

   ```bash
   npm ci
   ```

2. Copy the root `.env.example` to `.env` and add your database connection strings. For Neon:
   - `DATABASE_URL`: pooled connection string (the hostname contains `-pooler`), used by the running API.
   - `DIRECT_DATABASE_URL`: direct connection string (the hostname does not contain `-pooler`), used by Prisma migrations.
   - For a local PostgreSQL database, both variables can use the same connection string.

3. Generate Prisma Client, apply migrations, and seed sample records once:

   ```bash
   npm run build
   npm run db:migrate
   npm run db:seed
   ```

4. Start the API:

   ```bash
   npm start
   ```

5. In a second terminal, start the frontend:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

The API runs on port 4000 locally. The frontend reads `VITE_API_URL` and defaults to `http://localhost:4000`.

## Deploy the backend on Render

This repository includes a `render.yaml` Blueprint for the API service.

1. In Render, create a new Blueprint and select this GitHub repository, or create a Node web service manually using the values below.
2. Use the repository root as the service root directory.
3. Build command: `npm ci --include=dev && npm run build`
4. Start command: `npm start`
5. Set these environment variables in Render:
   - `DATABASE_URL`: Neon pooled connection string (hostname contains `-pooler`).
   - `DIRECT_DATABASE_URL`: Neon direct connection string (hostname does not contain `-pooler`).
   - `NODE_ENV`: `production`
6. Keep Render's automatically assigned `PORT`; do not hardcode a port in the Render dashboard. The API reads `process.env.PORT`.
7. Set the health check path to `/health`.

After the service is live, apply the migration and seed the database once from a terminal with the root project checked out and the same two database environment variables configured:

```bash
npm run db:migrate
npm run db:seed
```

The seed script adds three sample leads. Run it once for a fresh database; do not repeatedly seed production data.

Verify the API at `https://YOUR-RENDER-SERVICE.onrender.com/health` and `https://YOUR-RENDER-SERVICE.onrender.com/leads`.

## Deploy the frontend on Vercel

1. Import `kartikeya11-pro/zolvit-crm-practice` into Vercel.
2. Set **Root Directory** to `frontend`.
3. Use the Vite framework preset. Build command: `npm run build`. Output directory: `dist`.
4. Add the environment variable:
   - `VITE_API_URL`: your Render API base URL, for example `https://YOUR-RENDER-SERVICE.onrender.com` (no trailing slash).
5. Deploy, then open the Vercel URL and check that the dashboard loads leads from the API.

## API endpoints

- `GET /health`
- `GET /leads?status=NEW&search=ravi`
- `GET /leads/:id`
- `POST /leads`
- `PATCH /leads/:id`
- `DELETE /leads/:id`
- `POST /leads/:id/notes`

## Secret handling

Never commit real database connection strings or passwords. Vite variables prefixed with `VITE_` are bundled into browser-accessible frontend code; only put public values such as the API base URL in them.
