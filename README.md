# Crows

Study room for aspirants, share knowledge, roadmaps, Notes, PDFs, hourly tutions.tution

## CROW — Learn. Teach. Discuss. Grow.

A desktop-first collective learning and preparation ecosystem for Indian competitive examination aspirants, independent educators, and coaching institutions.

### Phase 1 (Foundation) Stack
- **Frontend:** React 19, Vite, JavaScript, Tailwind CSS v4, React Router, TanStack Query, Lucide React
- **Backend** — Supabase Auth and PostgreSQL. See [migration order and recovery](docs/ARCHITECTURE.md) before configuring an isolated project. Migration 002 requires database verification.
- **Development** — Leave both Supabase settings blank for fictional browser accounts in local development. Production requires a Supabase URL and publishable or legacy anonymous key when building. Missing configuration shows an error. Never use a service-role or secret key in frontend settings.

### Local Setup & Commands
```powershell
npm install
npm run dev
```

Run tests and production build:
```powershell
npm test
npm run build
```

See [PRODUCT_SPEC.md](./PRODUCT_SPEC.md), [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md), and `docs/` for architecture, auth/RBAC, and testing details.
