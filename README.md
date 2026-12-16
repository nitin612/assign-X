# AssignX Client Web App

Public marketing site and authenticated client application for AssignX (operated by Assign Experts Private Limited).

## Stack
- React 19, TypeScript, Vite, Tailwind CSS 4, Lucide icons, Framer Motion, Socket.IO client

## Scripts
- `npm run dev` — start the Vite dev server
- `npm run build` — run `tsc -b && vite build`
- `npm run lint` — run ESLint
- `npm run preview` — preview the production build

## Environment
- `VITE_API_BASE_URL` — API base URL (defaults to `http://localhost:3000/api/v1`)

## Backend Integration Notes
See [docs/BACKEND-ASKS.md](docs/BACKEND-ASKS.md) for API alignment items and pending backend tickets (`assignX-backend`).
