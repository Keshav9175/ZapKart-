# ZapKart

Grocery delivery in minutes: a shopper website, an admin dashboard with role-based access, and one API behind both.

## Folders

| Folder | What it is |
|---|---|
| `backend/` | The API (Node.js + NestJS). Empty for now: `src/main.ts` and `src/app.module.ts`. |
| `frontend/web/` | Shopper website (React + Vite) |
| `frontend/admin/` | Admin dashboard (React + Vite) |
| `docs/` | Notes and guides |

Backend and frontend are separate projects. Each has its own `package.json` and `node_modules`, and they only talk through the API.

## Run it

You need Node.js 22.12 or newer. Use one terminal per part.

```
cd backend  && npm install && npm run start:dev   # API on http://localhost:8080/api/v1
cd frontend && npm install && npm run dev:web     # shop on http://localhost:5173
cd frontend && npm run dev:admin                  # admin on http://localhost:5174
```
