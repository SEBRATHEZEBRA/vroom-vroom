# vroom-vroom

Training intelligence for runners and trail runners. Connects to Strava, analyses your activities, classifies workouts, and surfaces coaching-quality insights — all in a dark-mode-first dashboard.

## Features

- **Strava Integration** — OAuth sign-in with automatic token refresh. Fetches detailed activities including splits, laps, and heart rate data.
- **Workout Classification** — Categorises each run into one of 9 types (recovery, easy, long run, tempo, threshold, intervals, VO2 max, hill repeats, race) based on pace, HR, duration, elevation, and activity name.
- **Training Load** — Banister TRIMP and TSS estimation. Tracks acute (ATL) and chronic (CTL) training load to compute training stress balance (TSB) and race readiness.
- **Trail Analytics** — VAM, climbing/descending pace, terrain difficulty scoring, and grade-adjusted pace for trail runs.
- **Coaching Insights** — Context-aware observations on pacing consistency, cardiac drift, negative splits, session quality, and recovery.
- **Weekly Volume Chart** — Dual-axis area chart showing distance (km) and elevation (m) over the last 4 weeks.
- **Recovery Indicator** — Radial gauge for race readiness with fatigue/fitness/form breakdown.
- **Recent Sessions** — Activity list with workout badges, key metrics, and top insight per run.

## Tech Stack

| Layer         | Technology                                                  |
| ------------- | ----------------------------------------------------------- |
| Framework     | Next.js 15 (App Router, Turbopack)                          |
| Language      | TypeScript                                                  |
| Styling       | Tailwind CSS, CSS design tokens (dark mode first)           |
| UI            | shadcn/ui primitives, Framer Motion, Recharts, Lucide icons |
| Auth          | NextAuth v5 (Strava OAuth)                                  |
| Data fetching | React Query, Axios                                          |
| Database      | PostgreSQL + Prisma 5.22                                    |

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── activities/    # Strava activity list endpoint
│   │   ├── analysis/      # Single-activity analysis endpoint
│   │   ├── auth/          # NextAuth handlers
│   │   └── dashboard/     # Aggregated dashboard data endpoint
│   ├── dashboard/         # Dashboard page + layout
│   └── login/             # Login page
├── components/
│   ├── dashboard/         # MetricCard, TrainingLoadChart, RecoveryIndicator,
│   │                      # RecentSessions, InsightsPanel, WorkoutBadge, DashboardNav
│   └── ui/                # Card, Tooltip
├── lib/
│   ├── intelligence/      # Core analysis engine
│   │   ├── index.ts       #   Orchestrator (analyzeSession)
│   │   ├── classifier.ts  #   Workout type classification
│   │   ├── paceAnalysis.ts#   Pace metrics (CV, fade, negative splits)
│   │   ├── trainingLoad.ts#   TRIMP, TSS, ATL/CTL/TSB, session scores
│   │   ├── trail.ts       #   Elevation & trail-specific metrics
│   │   └── insights.ts    #   Natural language coaching insights
│   ├── strava/            # Detailed activity fetcher
│   ├── formatters.ts      # Pace, distance, duration formatting
│   └── utils.ts           # cn() class merge utility
├── types/                 # TypeScript types (activity, analysis, next-auth)
└── providers/             # React Query provider
prisma/
└── schema.prisma          # User, Activity, SessionAnalysis models
```

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm
- PostgreSQL database
- Strava API application ([create one here](https://www.strava.com/settings/api))

### Environment Variables

Create a `.env.local` file:

```env
AUTH_STRAVA_ID=your_strava_client_id
AUTH_STRAVA_SECRET=your_strava_client_secret
AUTH_SECRET=a_random_secret_string
DATABASE_URL=postgresql://user:password@localhost:5432/vroom_vroom
```

### Install & Run

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) — you'll be redirected to sign in with Strava.

### Database Setup

```bash
npx prisma db push
```
