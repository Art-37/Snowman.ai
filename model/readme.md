# Spend It Right — AI Influencer Campaign Planner

A campaign planner that combines deterministic Python/ML scoring and allocation with Gemini for manager questions and natural-language budget changes. Gemini does not score or generate the plan.

---

## Why This Architecture?

Pure LLM-based planners often hallucinate numbers, violate budget limits, or invent creator metrics. To eliminate that risk, **Spend It Right** enforces a strict separation of responsibilities:

* **Trend Scout** projects topic counts from the latest two four-week caption windows and ranks brief-relevant creators.
* **Influencer Intel** trains median and quantile HistGradientBoosting regressors on a post-level relative-performance target. Features use the prior 10 eligible posts, including engagement and simple historical-caption statistics; follower count is used for rate-card pricing, not as a model feature. Tune-period conformal padding produces a nominal 80% interval.
* **Campaign Auditor** applies an Isolation Forest to log median views, engagement, and volatility, then combines its risk score with Trend Scout and Intel scores.
* **Gemini (`gemini-3.5-flash-lite`)** answers manager questions and interprets natural-language budget changes. It does not settle the three-stage scores or calculate allocations.

---

## System & Model Breakdown

### 1. Data Collection (`collect_youtube.py`)
* Queries the **YouTube Data API v3** using `YOUTUBE_API_KEY` from the environment.
* Gathers creator metadata and recent performance signals (`followers`, `median_views`, `avg_eng_rate`, tiering, etc.) into `youtube_blender_dataset.csv`.

### 2. View Predictor (`llm_agent.py`; evaluation scripts are separate)
* The live API builds post-level examples using `log((post_views + 1) / (usual_views + 1))`, where usual is the median of 10 eligible earlier posts.
* Historical training and tuning periods are cut from the latest publication date, and a deterministic 10% creator sample is excluded from both.
* The API returns a per-post estimate and a tune-calibrated nominal 80% range. Final-test coverage and error metrics have not been reported.

### 3. Campaign Auditor (`llm_agent.py`)
* Scores plan candidates with a live Isolation Forest and can veto live-flagged candidates.
* The old saved `CLEAN`/`FLAGGED` values are not used by the live plan.
* The plan response records stage scores and rejection reasons. Planted-anomaly testing and comparison with the required jump-rule baseline remain unimplemented.

### 4. Deterministic Budget Optimizer (`llm_agent.py`)
* The Intel score combines 55% normalized predicted views per rupee, 20% engagement percentile, 10% recent activity percentile, and 15% brief/caption relevance.
* The Auditor score combines 35% Trend Scout, 45% Intel, and 20% inverse anomaly risk.
* Allocates budget greedily under **enforced hard constraints**:
  * **Budget Cap:** Total spend $\le$ requested budget (default ₹10,00,000; dynamically adjustable via natural language).
  * **Concentration Cap:** No single creator may receive more than **35%** of the total budget.
  * **Mega Creator Cap:** At most **2 Mega creators** (1M+ followers) per plan.
  * **Diversification Floor:** At least **4 creators** selected per plan; requests that cannot satisfy this floor are rejected.
* Computes exact **Total Spent**, **Expected Total Views**, and **Blended CPM**:
  $$\text{Blended CPM} = \frac{\text{Total Spent}}{\text{Expected Total Views}} \times 1000$$

### 5. Gemini Assistance (`llm_agent.py`)
* The deterministic `/api/plan` workflow does not call Gemini and works without an API key.
* `/api/command` uses Gemini to detect free-form budget changes or answer a manager question from the plan and creator data. Detected budgets are passed back through the deterministic planner.
* `GEMINI_API_KEY` is required only for Gemini-backed commands. Input/output token counts and estimated USD cost are accumulated in process memory; they are not reported per plan.

---

## Repository Structure

| File | Description |
| :--- | :--- |
| `llm_agent.py` | Live planning pipeline, model fitting, deterministic allocation, and Gemini-backed manager commands. |
| `pipeline_v2.py` | Separate evaluation/experimentation script; it is not called by the live API. |
| `pipeline.py` | Earlier pipeline version retained for reference. |
| `calibrate_and_eval.py` | Separate model evaluation script; reported metrics are not a substitute for the missing official benchmark runs. |
| `collect_youtube.py` | YouTube Data API v3 collection workflow. |
| `scored_creators.csv` | Creator metadata and summary features used by the live planner. |
| `youtube_blender_dataset.csv` | Post-level historical data used for Intel training and caption matching. |

---

## Quick Start

Run the app from the repository root:

```bash
pip install -r requirements.txt
python -m uvicorn backend.main:app --reload
```

Open `http://127.0.0.1:8000`. The plan endpoint works without an API key. Set
`GEMINI_API_KEY` in the environment to enable free-form campaign questions and
natural-language budget detection; preset plan changes do not require Gemini.

For setup, API behavior, test commands, and known evaluation gaps, see the
repository [README.md](../README.md).