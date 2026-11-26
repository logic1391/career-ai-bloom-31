# Prestige: AI Resume Analyzer & Interview Prep

Upload a resume, score it against any job description, find missing skills, and practice tailored interview questions.

The app lives in [`GOLDEN_REPONSE/`](GOLDEN_REPONSE/). It is a TanStack Start (React 19 + Vite) app backed by Supabase, originally generated with Lovable. There is no Next.js front end, FastAPI service or Docker setup; earlier versions of this README described those, but they were never part of the code.

## Features

| Area | What it does |
| --- | --- |
| Auth | Email/password via Supabase Auth, plus Google sign-in through Lovable Cloud auth. Signed-in routes live under `/_authenticated`. |
| Resume upload | Drag-and-drop or browse for a PDF/DOCX file (5 MB max). Text is extracted **in the browser** with `pdfjs-dist` and `mammoth`; the original file goes to a private Supabase Storage bucket. |
| Parsing | Name, email, phone, headline, summary, skills, experience, education, projects and certifications. You can open the parsed result from the dashboard. |
| ATS analysis | Overall score plus keyword, skills, experience and semantic subscores, matched and missing keywords, strengths, improvements, recommended skills and a learning roadmap. |
| Interview prep | Technical, behavioral, project and HR questions for a target role and level. Each comes with a sample answer, a tip and a likely follow-up. |
| Practice mode | Type an answer to get a score, STAR-based feedback and a follow-up question. A readiness score tracks your practice. |
| Progress | The dashboard shows your ATS score history chart, recent analyses and saved interview sessions, which you can reopen. |

### AI and the built-in fallback engine

Server functions in `src/lib/ai.functions.ts` call the **Lovable AI gateway** (OpenAI-compatible chat completions with tool calling) when `LOVABLE_API_KEY` is set. The AI output is validated with zod, and user content is wrapped in delimiters and treated as data, never as instructions.

The app falls back to a deterministic engine (`src/lib/career-engine.ts`) when:

- no key is configured,
- the gateway rate-limits, runs out of credits, times out or errors, or
- the AI returns malformed output.

So every feature works without AI credentials. The UI labels each result **AI** or **Rule-based**.

The fallback engine works as follows:

- **Parsing:** section detection, regexes for contact details and date ranges, and a dictionary of about 100 skills with aliases.
- **ATS scoring:**
  - weighted keyword coverage, where skills count double;
  - hard- and soft-skill alignment;
  - experience relevance from years versus the requirement, quantified results and action verbs;
  - cosine similarity over stemmed term-frequency vectors.

  The weights shift by role. For example, they lean on skills when the job description names many skills, and on experience when it states a years requirement.
- **Interview questions:** templates by skill category and level, built from the overlap and gaps between the resume and the job description, plus your projects and roles.
- **Answer feedback:** checks for STAR structure, quantification, length and relevance.

## Tech stack

- **Front end:** React 19, TanStack Router/Start, Vite 7, Tailwind CSS 4, shadcn/ui (Radix), Recharts, lucide-react, sonner
- **Back end:** TanStack Start server functions, which run on Cloudflare Workers via `@cloudflare/vite-plugin` / `wrangler.jsonc`
- **Data:** Supabase Postgres with row-level security, Supabase Auth and Supabase Storage (private `resumes` bucket)
- **AI:** Lovable AI gateway (default model `google/gemini-3-flash-preview`), with the deterministic fallback above

## Project structure

```text
GOLDEN_REPONSE/
├── src/
│   ├── routes/
│   │   ├── index.tsx                 # Landing page
│   │   ├── login.tsx                 # Sign in / sign up
│   │   ├── _authenticated.tsx        # Auth guard + app shell (desktop & mobile nav)
│   │   └── _authenticated/
│   │       ├── dashboard.tsx         # Upload, resumes, progress & history
│   │       ├── analyze.tsx           # ATS analyzer + learning roadmap
│   │       └── interview.tsx         # Question bank + practice feedback
│   ├── lib/
│   │   ├── ai.functions.ts           # Server functions (AI + fallback)
│   │   ├── career-engine.ts          # Deterministic parsing/ATS/interview engine
│   │   ├── career-types.ts           # Shared result types
│   │   ├── resume-extract.ts         # Browser PDF/DOCX text extraction
│   │   └── resumes.ts                # Supabase data hooks & file validation
│   ├── components/                   # shadcn/ui + app components
│   └── integrations/                 # Generated Supabase / Lovable clients (do not edit)
├── supabase/migrations/              # Schema, RLS policies, storage bucket
├── .env.example
└── package.json
```

## Database

The migrations in `supabase/migrations/` create these tables. Row-level security restricts every table to its owner, and admins can read all rows.

- **`profiles`:** one row per user, created automatically on sign-up.
- **`user_roles`:** the `candidate`, `recruiter` or `admin` enum. New users get `candidate`. The `has_role()` helper checks a user's role.
- **`resumes`:** the file path, extracted raw text and parsed JSON.
- **`analyses`:** ATS scores and keyword lists for each resume and job description.
- **`interview_sessions`:** the generated question sets.
- **Storage bucket `resumes`:** private. Each user can access only the `<user_id>/…` prefix.

## Getting started

Requirements: Node 20+ and npm, plus a Supabase project.

```bash
cd GOLDEN_REPONSE
npm install
cp .env.example .env.local   # then fill in your Supabase URL + publishable key
npm run dev                  # http://localhost:8080 (or the port Vite prints)
```

Apply the database schema to your Supabase project, for example with the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` | browser (inlined at build) | Supabase client |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | server | Verifies the user's JWT in server functions |
| `LOVABLE_API_KEY` | server only, **secret** | Turns on AI. If it is not set, the rule-based engine is used. |
| `AI_GATEWAY_URL`, `AI_MODEL` | server, optional | Override the gateway endpoint or model |

Use only the publishable (anon) key in the client. Never commit the service-role key or `LOVABLE_API_KEY`. For Cloudflare, put secrets in `.dev.vars` locally and use `wrangler secret put` in production.

## Scripts

```bash
npm run dev        # dev server
npm run build      # production build (client + Cloudflare worker)
npm run preview    # preview the build
npm run lint       # eslint + prettier
npx tsc --noEmit   # type-check
```

## Deployment

- **Lovable:** push to the connected repo and Lovable builds and hosts it.
- **Cloudflare Workers:** run `npm run build`, then `npx wrangler deploy`, and set the server variables above as Worker secrets.

## Known limitations and roadmap

- Image-only resumes are rejected with a clear message because there is no OCR yet.
- Recruiter and admin roles exist in the schema, but there is no recruiter dashboard yet.
- The fallback engine uses lexical similarity rather than embeddings. There is no vector database or RAG pipeline.
- Rate limiting relies on the AI gateway and Supabase defaults. There is no app-level limiter.

## License

MIT
