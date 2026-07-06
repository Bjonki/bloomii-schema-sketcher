# Local Development Setup

The Bloomii Schematic Sketcher is **local-first**: the frontend works fully
offline, and the backend runs without any Azure resources using deterministic
fallbacks. You only need Azure for live models, cloud storage, and hybrid search.

## Frontend (existing app)

```pwsh
cd bloomii-schematic-sketcher   # repo root of the app
npm install
npm run dev                     # http://localhost:5173
npm test                        # vitest
npm run build                   # tsc --noEmit && vite build
```

Cloud is **off by default**. The app behaves exactly as before until you enable
it in the **Cloud** settings page.

## Backend (FastAPI)

```pwsh
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt        # full set incl. Azure SDKs
# minimal offline set: pip install fastapi uvicorn pydantic pydantic-settings python-multipart pyjwt
copy .env.example .env                  # leave Azure values blank for offline mode
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/docs for the OpenAPI UI.

### Offline mode (no Azure)

With a blank `.env`:

| Service | Fallback |
|---|---|
| Blob Storage | local `.local-blobs/` folder |
| PostgreSQL | in-memory repository |
| AI Search | in-memory keyword search |
| Azure OpenAI | deterministic, honest placeholder text |
| Document Intelligence | UTF-8 / plain-text extraction |
| Job queue | in-process background task |

This is ideal for development and CI.

### Connect the app to the local backend

In the app: **Cloud** → enable → Backend API URL `http://localhost:8000` →
**Test connection**. Upload artifacts, ingest, and run agents against the local
backend (results marked as "local fallback" until Azure OpenAI is configured).

### Auth for local dev

Set `ALLOW_DEV_TOKEN=true` and `DEV_TOKEN=<something>` in `.env`, then send
`Authorization: Bearer <DEV_TOKEN>`. In production, use Entra ID tokens (the
frontend token-provider hook supplies an MSAL token).

## Run the tests

```pwsh
# frontend
npm test

# backend
cd backend; pytest        # 15 tests, fully offline
```

## Partial Azure

You can enable services one at a time by filling only some `.env` values (e.g.
`AZURE_OPENAI_ENDPOINT` + `AZURE_OPENAI_DEPLOYMENT` for live models while keeping
storage/search local). The `/cloud/status` endpoint shows which components are
live vs. fallback.
