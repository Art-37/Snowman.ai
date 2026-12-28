import os
import threading
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

_llm_agent = None


class LazyLlmAgent:
    """Load pandas/sklearn and fit the planning models only when they are needed."""

    def __getattr__(self, name: str) -> Any:
        global _llm_agent
        if _llm_agent is None:
            from model import llm_agent as loaded_agent
            _llm_agent = loaded_agent
        return getattr(_llm_agent, name)


llm_agent_proxy = LazyLlmAgent()
llm_agent = llm_agent_proxy


def _warm_model_pipeline() -> None:
    try:
        llm_agent_proxy.build_campaign
    except Exception:
        # Startup warmup must never prevent the API or frontend from becoming ready.
        return


class PlanRequest(BaseModel):
    budget: int = Field(gt=0)
    brief: str = Field(default="", max_length=4000)


class CommandRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    budget: int = Field(default=1_000_000, gt=0)
    brief: str = Field(default="", max_length=4000)


def format_inr(amount: int) -> str:
    digits = str(int(amount))
    last_group = digits[-3:]
    leading_digits = digits[:-3]
    groups = []
    while leading_digits:
        groups.append(leading_digits[-2:])
        leading_digits = leading_digits[:-2]
    if not groups:
        return f"₹{last_group}"
    return f"₹{','.join(reversed(groups))},{last_group}"


def format_plan(
    budget: int,
    plan: Any,
    spent: int,
    workflow: dict[str, Any],
) -> dict[str, Any]:
    creators = [
        {
            "creator_name": str(row["creator_name"]),
            "tier": str(row["tier"]),
            "followers": int(row["followers"]),
            "posts": int(row["posts"]),
            "cost_INR": int(row["cost_INR"]),
            "predicted_views_total": int(row["predicted_views_total"]),
            "predicted_views_per_post": int(row["predicted_views_per_post"]),
            "prediction_low_views_per_post": int(row["prediction_low_views_per_post"]),
            "prediction_high_views_per_post": int(row["prediction_high_views_per_post"]),
            "prediction_low_views_total": int(row["prediction_low_views_total"]),
            "prediction_high_views_total": int(row["prediction_high_views_total"]),
            "median_views": int(row["median_views"]),
            "avg_eng_rate": float(row["avg_eng_rate"]),
            "audit_flag": str(row["audit_flag"]),
            "creator_id": str(row["creator_id"]),
            "brief_relevance": float(row["brief_relevance"]),
            "trend_score": float(row["trend_score"]),
            "intel_score": float(row["intel_score"]),
            "auditor_score": float(row["auditor_score"]),
            "audit_risk": float(row["audit_risk"]),
            "allocation_reason": str(row["allocation_reason"]),
        }
        for _, row in plan.iterrows()
    ]
    total_views = sum(creator["predicted_views_total"] for creator in creators)
    return {
        "budget": budget,
        "total_spent": int(spent),
        "unspent": budget - int(spent),
        "expected_total_views": total_views,
        "blended_cpm": round(int(spent) / total_views * 1000, 2)
        if total_views
        else 0,
        "creator_count": len(creators),
        "creators": creators,
        "trend_scout": workflow["trend_scout"],
        "workflow": workflow,
        "auditor_decisions": workflow["contender_decisions"],
        "top_rejected_contenders": workflow["top_rejected_contenders"],
        "rejected_creator_count": workflow["auditor_flagged_count"],
        "rejected_creators": workflow["flagged_contenders"],
    }


app = FastAPI(title="Spend It Right API")


@app.on_event("startup")
def warm_model_pipeline() -> None:
    thread = threading.Thread(
        target=_warm_model_pipeline,
        name="model-pipeline-warmup",
        daemon=True,
    )
    thread.start()


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "gemini_configured": bool(os.environ.get("GEMINI_API_KEY")),
    }


@app.post("/api/plan")
def create_plan(request: PlanRequest) -> dict[str, Any]:
    try:
        plan, spent, workflow = llm_agent.build_campaign(
            request.budget,
            request.brief,
        )
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    return {
        "plan": format_plan(
            request.budget,
            plan,
            spent,
            workflow,
        )
    }


@app.post("/api/command")
def process_command(request: CommandRequest) -> dict[str, Any]:
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Question cannot be blank.")

    try:
        new_budget = llm_agent.detect_new_budget(question)
    except RuntimeError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    budget = new_budget if new_budget is not None else request.budget
    try:
        plan, spent, workflow = llm_agent.build_campaign(budget, request.brief)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    if new_budget is not None:
        answer = (
            f"Budget updated to {format_inr(budget)}. "
            f"{len(plan)} creators receive a total of {format_inr(spent)}. "
            "The refreshed shortlist is displayed below."
        )
    else:
        answer = llm_agent.ask_manager(
            question,
            plan,
            spent,
            budget,
            request.brief,
        )
    return {
        "answer": answer,
        "budget_changed": new_budget is not None,
        "plan": format_plan(budget, plan, spent, workflow),
        "usage": dict(llm_agent.usage_stats),
    }


frontend_dir = Path(__file__).resolve().parents[1] / "frontend"
app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")
