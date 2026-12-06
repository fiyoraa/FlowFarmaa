# Deployment Guide (`github.io` + Full-Stack Cloud Targets)

FlowFarmaa is ready both for **zero-cost GitHub Pages (`github.io`) portfolio hosting** and **full-stack live API hosting**.

---

## Option A: GitHub Pages (`github.io`) Portfolio Hosting (Recommended for Showcase)

When pushed to GitHub, `.github/workflows/deploy-pages.yml` automatically builds `apps/web` and publishes it to `https://<username>.github.io/<repo-name>/` (or `https://<username>.github.io/` if the repository is named `<username>.github.io`).

### Steps to Enable

1. Commit and push your code to the `main` branch on GitHub.
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push to `main` (or trigger **Actions → Deploy Web to GitHub Pages → Run workflow**).
5. Visit the published `github.io` URL shown in the workflow output.

> Without a remote backend URL set, the build automatically enables **Static Portfolio Sandbox Mode** (`VITE_DEMO_MODE=true`), letting recruiters log in with any of the 9 demo accounts, verify safety conflicts, book pickup slots, view Recharts analytics, and trigger a **FRIDGE-A1 Cold-Chain Excursion** directly in the browser. See [ADR 0007](decisions/0007-github-pages-static-demo-sandbox.md).

---

## Option B: Connect GitHub Pages / Vercel Frontend to Live Backend

1. **Databases (Free Tier):**
   - **PostgreSQL:** Create a project on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy the connection string (`DATABASE_URL`). Run `npx prisma migrate deploy` and `npm run db:seed --workspace=@flowfarmaa/api`.
   - **MongoDB:** Create an M0 free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and copy `MONGODB_URI`.
2. **Backend API (Render or Railway):**
   - Build command: `npm ci && npm run build --workspace=@flowfarmaa/api`
   - Start command: `node apps/api/dist/main.js`
   - Environment variables: `NODE_ENV=production`, `PORT=3000`, `DATABASE_URL`, `MONGODB_URI`, `JWT_ACCESS_SECRET` (minimum 32 chars), `CORS_ORIGIN=https://<username>.github.io`.
3. **Connect `github.io` Frontend to Live API:**
   - In GitHub **Settings → Secrets and variables → Actions → Variables**, add `VITE_API_URL` = your live API URL (e.g. `https://flowfarmaa-api.onrender.com`).
   - Re-run **Deploy Web to GitHub Pages**; the workflow automatically disables sandbox mode and points `apps/web` to your live API.
