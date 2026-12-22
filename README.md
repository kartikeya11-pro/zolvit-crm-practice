# Zolvit CRM Practice

Full-stack CRM built with Node.js, TypeScript, Express, Prisma 7, PostgreSQL, and a Vite + React dashboard.

## Setup
1. Run npm install
2. Copy .env.example to .env and set DATABASE_URL
3. Run npx prisma migrate dev, npx prisma generate, and npx tsx prisma/seed.ts
4. Backend: npx tsx watch src/server.ts
5. Frontend: cd frontend; npm install; npm run dev

## API Endpoints
- GET /health
- GET /leads?status=NEW&search=ravi
- GET /leads/:id
- POST /leads
- PATCH /leads/:id
- DELETE /leads/:id
- POST /leads/:id/notes
