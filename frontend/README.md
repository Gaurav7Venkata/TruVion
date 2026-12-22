# Frontend

This folder contains the **TruVion** Next.js (App Router) web application, integrated from the v0-generated UI.

## Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling & UI:** Tailwind CSS v4, shadcn/ui (`base-nova`), Lucide icons, Recharts, Sonner
- **Package Manager:** `pnpm` (`pnpm-lock.yaml`)

## Structure

- `app/` — Landing page (`/`), workspace shell (`(app)/*`), and route pages (`/dashboard`, `/investigate`, `/investigation/[id]`, `/history`, `/sourcetrace`, `/intelligence`, `/reports`, `/assistant`, `/settings`)
- `components/` — Landing, workspace, investigation, TruVion-specific, and `ui/` primitive components
- `lib/` — Client-side types, demo scenarios, forensic helpers, formatting, and state store
- `public/` — Icons, placeholders, and `public/demo/` sample media assets

## Running Locally

From `C:\Users\Gaurav7\Desktop\TruVion\frontend`:

```powershell
pnpm install
pnpm dev
```

Then open [http://localhost:3000](http://localhost:3000).

