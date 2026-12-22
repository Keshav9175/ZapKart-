# ZapKart

Grocery delivery in minutes: a shopper website, an admin dashboard with role-based access, and one API behind both.

## Folders

| Folder | What it is |
|---|---|
| `backend/` | The API (Node.js + NestJS, MySQL + MongoDB) |
| `frontend/web/` | Shopper website (React + Vite) |
| `frontend/admin/` | Admin dashboard (React + Vite) |
| `deploy/aws/` | Server files and the guide to put it online on AWS |
| `docs/` | Notes and guides |

Backend and frontend are separate projects. Each has its own `package.json` and `node_modules`, and they only talk through the API.

## Run it

You need Node.js 24, a MySQL 8.4 server and a MongoDB database (Atlas has a free one).
Copy `backend/.env.example` to `backend/.env` and fill it in. Copy `.env.example` to `.env.local` in `frontend/web` and `frontend/admin`.

```
cd backend && npm install
npm run db:migrate                                # make the tables
npm run db:seed                                   # sample products, stores, offers and reviews
npm run admin:create -- --name "Your Name" --email you@example.com
npm run dev                                       # API on http://localhost:8080/api/v1

cd frontend && npm install
npm run dev:web                                   # shop on http://localhost:5173
npm run dev:admin                                 # admin on http://localhost:5174 (second terminal)
```

API documentation (Swagger): http://localhost:8080/api/docs

## Put it online

See [deploy/aws/README.md](deploy/aws/README.md).
