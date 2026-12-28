# Spend It Right

Spend It Right is a demo campaign planner. The static frontend is served by a
FastAPI backend, which runs a three-stage historical-data planning pipeline
and uses Gemini for campaign questions and natural-language budget changes.

## Requirements

- Python 3.10 or later
- A Gemini API key to use the question and natural-language budget command

## Run locally

From the project root:

```powershell
python -m pip install -r requirements.txt
$env:GEMINI_API_KEY = "your-gemini-api-key"
python -m uvicorn backend.main:app --reload
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). FastAPI serves the frontend
and API from the same origin. The deterministic plan endpoint works without a
Gemini key; Gemini-backed commands require `GEMINI_API_KEY`.

## API

- `GET /api/health` reports API status and whether a Gemini key is configured.
- `POST /api/plan` runs the Trend Scout, Influencer Intel, and Campaign Auditor
  for the supplied brief, then deterministically allocates budget. Example body:
  `{"budget": 1000000, "brief": "Gaming headset launch for students"}`.
- `POST /api/command` answers a campaign question and detects budget changes.
  Example body: `{"question": "Cut the budget to 7,50,000", "budget": 1000000, "brief": "Fitness gear for students."}`.

The plan endpoint returns total spend, unspent budget, expected views, blended
CPM, selected creators, all three stage scores, and rejected-contender reasons.
Plans enforce at least four creators, at most three posts per creator, a 35%
maximum budget share per creator, and at most two creators with 1M+ followers.
A budget that cannot satisfy the four-creator minimum returns HTTP 422 instead
of a constraint-breaking plan.

The shortlist is re-ranked for each brief, but this is keyword matching rather
than an LLM interpreting the campaign. Trend Scout compares topic mentions in
the latest two four-week caption windows, then projects 25% of the observed
change into the next four weeks; it returns brief-matched topics when available
and otherwise shows overall topic movement. This is a simple historical
baseline, not a live web trend feed.

Each `/api/plan` request now runs the stages in order:

1. **Trend Scout** forecasts caption terms relevant to the brief and forms a
   creator shortlist using historical caption match and topic affinity. It
   reports up to 10 topics with at least 10 mentions across the two observed
   four-week windows.
2. **Influencer Intel** predicts a post's log views relative to the creator's
   usual result (the median of 10 eligible prior posts). A HistGradientBoosting
   median model and 10th/90th quantile models use prior views, engagement,
   posting gaps, and prior-caption features. Tune-period conformal padding
   produces an 80% nominal range. Its ranking score also accounts for value
   per rupee and campaign-brief relevance. Follower count is used for rate-card
   pricing, not as an Intel model feature.
3. **Campaign Auditor** applies an Isolation Forest to shortlist risk features,
   combines Trend Scout and Intel scores with risk, and vetoes live-flagged
   candidates. Its model inputs do not include follower count. The
   deterministic allocator then assigns posts within the budget and creator
   limits.

The plan response includes a unique run ID, model scores, allocations, and
reasons for the top rejected contenders. The latest 10 run records are kept in
browser `sessionStorage` and the plan screen shows earlier runs; this is not a
permanent server-side audit database. Model fitting occurs at backend startup and model
inference/decision scoring occurs for each request. The workflow is therefore
not three generative agents debating: it is a sequential ML pipeline. The
80% ranges are tuned on a historical tuning period but have not yet been
verified on a held-out final test. The train/tune cutoffs currently use the
latest publication date because the CSV does not record metric-capture dates.
Gemini is separate and handles manager questions and natural-language budget
changes, not plan scoring.

The frontend's preset budget-cut and undo controls use the deterministic plan
endpoint and work without a Gemini key. Free-form budget detection and campaign
questions require Gemini. When a budget change is detected, its confirmation
is generated from the plan response rather than asking Gemini to restate
campaign numbers. Other campaign questions return a concise Gemini answer in a
bounded, scrollable response panel.

Run the backend checks from the project root:

```powershell
python -m unittest backend.test_main
python -m unittest discover -s tests -t .
```

## Deployment

Install `requirements.txt`, set `GEMINI_API_KEY` in the hosting provider's
environment configuration, and start the application with:

```text
uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

The deployment must include the `frontend/` directory and the `model/` directory,
including `model/scored_creators.csv`.
The frontend currently loads Tailwind CSS and fonts from external CDNs, so
visitors need internet access for the intended styling and typography.

## Frontend flow

The budget screen saves the campaign brief and budget for the browser session.
The building screen calls `POST /api/plan` with both values; the plan screen
renders the returned allocations and has an explicit “Review and approve”
action. Editing the brief invalidates the prior plan, and approval displays
only the matching current plan. The review screen records approval only in the
current browser session; it does not contact creators or initiate payments.

## Current gaps against the challenge brief

The bundled source contains 58,382 posts from 594 creators, each with at least
42 posts, across all five rate-card follower bands. The overall published-date
span is over 10 years, but only 218 creators individually span at least 365
days. If the requirement means 300 creators each need a year of history, more
data is needed. The submission still needs a source/licence note, a recorded
metric-capture date, and a data coverage/gap report.

The live prototype is not yet a complete implementation of the evaluation
protocol. Trend Scout still uses a simple historical projection and has no
five-date fixed-topic benchmark results. Intel now uses a post-level
relative-performance target, chronological train/tune periods, a deterministic
10% creator holdout, history-only features, and a tuned range; its final-test
scores and range coverage have not been reported. The missing metric-capture
date prevents claiming the official data split is satisfied. Campaign Auditor
has not been evaluated against planted anomalies and the jump-rule baseline.
Agent-removal comparisons, spending-plan baselines/bootstrap intervals, and
per-plan LLM cost reporting are also missing. Brief matching remains
historical-caption keyword relevance, not full brief interpretation or a
safety/exclusion classifier. Treat views and topic projections as estimates,
not guarantees.

## Project layout

- `backend/main.py` — FastAPI API and static frontend hosting.
- `frontend/` — budget, model plan, and local review screens.
- `model/llm_agent.py` — deterministic optimizer and Gemini interaction.
- `model/scored_creators.csv` — scored creator records used by the optimizer.
- `model/` pipeline and collection scripts — model development/data workflows.
