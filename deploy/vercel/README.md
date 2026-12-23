# ZapKart on Vercel (free)

The free copy of ZapKart: no server to look after, and every merge on GitHub goes online by itself.
The AWS copy (`deploy/aws`) is separate: its own databases and its own addresses.

| Part | Where | Address |
|---|---|---|
| Shop | Vercel project `zapkart-shop` (`frontend/web`) | <https://zapkart-shop.vercel.app> |
| Admin | Vercel project `zapkart-shop-admin` (`frontend/admin`) | <https://zapkart-shop-admin.vercel.app> |
| API | Vercel project `zapkart-shop-api` (`backend`) | <https://zapkart-shop-api.vercel.app> |
| MySQL | TiDB Cloud Starter (speaks MySQL) | |
| MongoDB | Atlas, database `zapkart_vercel` | |

The shop and the admin pass `/api` and `/uploads` on to the API (`vercel.json`). For the browser everything is one
address, and that is why the login cookie works without our own domain.

## 1. The database (TiDB Cloud)

1. Sign up at <https://tidbcloud.com> and create a **Starter** instance. It needs no card. Region: Mumbai if it is in the list, otherwise Singapore.
2. Open the **SQL Editor** and run:

   ```sql
   CREATE DATABASE zapkart CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
   ```

3. **Connect → General → Connection string**, and generate a password. The address looks like
   `mysql://xxxx.root:PASSWORD@gateway01….tidbcloud.com:4000/test`.

Not in Mumbai? Then change `bom1` in `backend/vercel.json` to `sin1` (Singapore), so the API runs next to the database.

## 2. The settings file

In the `backend` folder:

```bash
npm run online:env        # makes .env.vercel from your .env, with new secrets
```

Open `backend/.env.vercel` and put the TiDB address after `MYSQL_URL=`. Change `test` at its end to `zapkart`,
and delete anything after that word. Never share this file, and keep a copy of its `DATA_KEY` in your password manager.

## 3. Let Vercel into MongoDB Atlas

Vercel has no fixed address, so Atlas must accept every address: **Network Access → Add IP address → `0.0.0.0/0`**.
From then on only the database password protects it, so it must be long and random.

## 4. Fill the databases (once)

```bash
npm run online:migrate                                            # the tables
npm run online:seed                                               # the sample products, stores and offers
npm run online:admin -- --name "Your Name" --email you@example.com   # prints a link to set your password (open it after part 5)
```

After a later pull request with a new migration, run `npm run online:migrate` again.

## 5. The three Vercel projects

Log in to <https://vercel.com> with GitHub, on the free **Hobby** plan. **Add New → Project →** the ZapKart repository, three times.
The API goes first. The names must be exactly these:

| Project name | Root Directory | Environment Variables |
|---|---|---|
| `zapkart-shop-api` | `backend` | paste everything from `backend/.env.vercel` |
| `zapkart-shop` | `frontend/web` | none (`VITE_GOOGLE_MAPS_KEY` for the map, see below) |
| `zapkart-shop-admin` | `frontend/admin` | none |

If Vercel gives a project another address, change it in both `frontend/*/vercel.json` files and in the API's settings.

## 6. Check it

- <https://zapkart-shop-api.vercel.app/api/v1/health> says `"status":"ok"`
- the shop shows products, and `/cart` opens directly too
- sign up: the code arrives by email, and you stay logged in after a reload
- a cash order shows up in the admin

## Good to know

- **The address map**: the "ZapKart website" Google key only works on the addresses in its list. Add `https://zapkart-shop.vercel.app/*`
  to that list and the key to the shop project. Without it, shoppers type their address.
- **Photo uploads** are off: Vercel has no disk that lasts. Any storage that speaks the S3 language turns them on:
  `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`.
- **Work that repeats** (alert emails, auto-pause, open payments) runs when somebody visits, at most once a minute,
  and once every morning (`src/common/jobs.ts`).
- **Order numbers** can jump (ZK-10001, then ZK-40001): TiDB hands out numbers in blocks.
- The Hobby plan is only for personal projects that don't earn money.
