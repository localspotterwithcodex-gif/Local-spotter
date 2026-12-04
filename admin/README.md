# LocalSpotter Admin (super admin panel)

Refine + Ant Design single-page app, deployed as its own Vercel project on `admin.localspotter.nl`.
It holds no secrets and no database access: it calls the existing NestJS API (`/api/v1/admin/*`) with the HttpOnly session cookie.

- Sign-in: username + password, then authenticator (TOTP) code. Only `SUPER_ADMIN` accounts stay signed in.
- Same-origin API: `vercel.json` rewrites `/api/v1/*` to `https://api.localspotter.nl/api/v1/*`, so the cookie never crosses sites.
- The API must list `https://admin.localspotter.nl` in `CORS_ORIGIN` (origin check on writes).
- Screens: dashboard, users, businesses, orders, payments, payouts (approve / paid / reject / weekly run), subscriptions, plans (commission), products, reviews, shop routes, workshops, returns, chat reports, reports (monthly + per shop, CSV).

## Develop

```powershell
cd admin
npm ci
npm run dev        # http://localhost:3001, proxies /api/v1 to BACKEND_URL (default http://localhost:4000)
npm run typecheck; npm run lint; npm test; npm run build
```

## Vercel

Root directory `admin`, framework Vite, build `npm run build`, output `dist`. No environment variables.
