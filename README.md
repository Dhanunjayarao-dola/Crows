# Crows

Study room for aspirants, share knowledge, roadmaps, Notes, PDFs, hourly tutions.tution

## CROW — Learn. Teach. Discuss. Grow.

For Free Early Access launch gates, hosting, monitoring and recovery, see [Phase 9 readiness](docs/PHASE_9_READINESS.md) and the [operations handover](docs/OPERATIONS.md). Public deployment is not yet approved.

A desktop-first collective learning and preparation ecosystem for Indian competitive examination aspirants, independent educators, and coaching institutions.

### Phase 1 (Foundation) Stack
- **Frontend:** React 19, Vite, JavaScript, Tailwind CSS v4, React Router, TanStack Query, Lucide React
- **Backend** — Supabase Auth and PostgreSQL. Phase 1C validated the hosted development project. Migrations 001 and 002 were applied manually and their history has since been reconciled. See [migration order and reconciliation](docs/ARCHITECTURE.md).
- **Development** — Leave both Supabase settings blank for fictional browser accounts in local development. Production requires a Supabase URL and publishable or legacy anonymous key when building. Missing configuration shows an error. Never use a service-role or secret key in frontend settings.

### Local Setup & Commands
```powershell
npm install
npm run dev
```

For hosted development, copy `.env.example` to the ignored `.env.local` and set the project URL and browser publishable (or legacy anon) key. Use `http://localhost:5173/` and `http://localhost:5173/reset-password` as the approved development Auth redirect URLs. Never put privileged keys in the browser configuration. Production configuration is supplied at build time and must be valid or the app displays a configuration error.

Run tests and production build:
```powershell
npm test
npm run build
```

See [PRODUCT_SPEC.md](./PRODUCT_SPEC.md), [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md), and `docs/` for architecture, auth/RBAC, and testing details.

Phase 1C automatic token refresh near expiration remains pending independent verification. Do not run the empty-database fixture suite against the occupied hosted development project.
