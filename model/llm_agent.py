import os
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

import numpy as np
import pandas as pd
from google import genai
from google.genai import types
from sklearn.ensemble import HistGradientBoostingRegressor, IsolationForest
from sklearn.feature_extraction.text import (
    ENGLISH_STOP_WORDS,
    CountVectorizer,
    TfidfVectorizer,
)
from sklearn.metrics.pairwise import cosine_similarity

MODEL_DIR = Path(__file__).resolve().parent
MODEL_NAME = "gemini-3.5-flash-lite"
_client = None


def get_client():
    global _client
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is required for Gemini requests.")
    if _client is None:
        _client = genai.Client(api_key=api_key)
    return _client


scored_df = pd.read_csv(MODEL_DIR / "scored_creators.csv")
post_df = pd.read_csv(
    MODEL_DIR / "youtube_blender_dataset.csv",
    usecols=["creator_id", "date", "caption", "views", "likes"],
)
post_df["caption"] = post_df["caption"].fillna("")
post_df["date"] = pd.to_datetime(post_df["date"], errors="raise", utc=True)
post_df = post_df.sort_values(["creator_id", "date"], kind="stable")
caption_df = post_df[["creator_id", "date", "caption"]].copy()
creator_captions = (
    caption_df.groupby("creator_id")["caption"]
    .apply(lambda captions: " ".join(captions))
    .reindex(scored_df["creator_id"])
    .fillna("")
)
brief_vectorizer = TfidfVectorizer(
    stop_words="english",
    ngram_range=(1, 2),
    max_features=3000,
)
creator_caption_vectors = brief_vectorizer.fit_transform(creator_captions)

INTEL_FEATURE_COLUMNS = [
    "usual_log_views",
    "history_mean_log_views",
    "history_volatility",
    "history_mean_eng_rate",
    "history_max_eng_rate",
    "history_trend_ratio",
    "days_since_prev",
    "recent_posts_90d",
    "history_caption_mean_words",
    "history_caption_question_rate",
]


def _history_features(
    history: pd.DataFrame,
    prediction_date: pd.Timestamp,
) -> dict[str, float] | None:
    cutoff = prediction_date - pd.Timedelta(days=7)
    eligible = history.loc[history["date"] <= cutoff].tail(10)
    if len(eligible) < 10:
        return None

    views = eligible["views"].to_numpy(dtype=float)
    likes = eligible["likes"].to_numpy(dtype=float)
    engagement = np.divide(
        likes,
        views,
        out=np.zeros_like(likes),
        where=views > 0,
    )
    usual_views = float(np.median(views))
    mean_views = float(np.mean(views))
    captions = eligible["caption"].astype(str)

    return {
        "usual_views": usual_views,
        "usual_log_views": float(np.log1p(usual_views)),
        "history_mean_log_views": float(np.log1p(mean_views)),
        "history_volatility": float(np.std(views) / (mean_views + 1)),
        "history_mean_eng_rate": float(np.mean(engagement)),
        "history_max_eng_rate": float(np.max(engagement)),
        "history_trend_ratio": float(
            np.log((np.mean(views[-3:]) + 1) / (usual_views + 1))
        ),
        "days_since_prev": float(
            (prediction_date - eligible["date"].iloc[-1]).total_seconds()
            / 86_400
        ),
        "recent_posts_90d": float(
            (eligible["date"] >= prediction_date - pd.Timedelta(days=90)).sum()
        ),
        "history_caption_mean_words": float(
            captions.map(lambda caption: len(caption.split())).mean()
        ),
        "history_caption_question_rate": float(
            captions.map(lambda caption: "?" in caption).mean()
        ),
    }


intel_training_rows = []
for creator_id, creator_posts in post_df.groupby("creator_id", sort=False):
    creator_posts = creator_posts.reset_index(drop=True)
    date_values = creator_posts["date"].array
    date_ns = np.array([date.value for date in date_values], dtype=np.int64)
    view_values = creator_posts["views"].to_numpy(dtype=float)
    like_values = creator_posts["likes"].to_numpy(dtype=float)
    captions = creator_posts["caption"].astype(str).to_numpy()
    caption_word_counts = np.array(
        [len(caption.split()) for caption in captions],
        dtype=float,
    )
    caption_question_flags = np.array(
        ["?" in caption for caption in captions],
        dtype=float,
    )
    for row_index in range(len(creator_posts)):
        prediction_ns = date_ns[row_index]
        history_end = int(np.searchsorted(
            date_ns[:row_index],
            prediction_ns - 7 * 86_400_000_000_000,
            side="right",
        ))
        if history_end < 10:
            continue
        history_start = history_end - 10
        history_views = view_values[history_start:history_end]
        history_likes = like_values[history_start:history_end]
        history_dates_ns = date_ns[history_start:history_end]
        history_engagement = np.divide(
            history_likes,
            history_views,
            out=np.zeros_like(history_likes),
            where=history_views > 0,
        )
        usual_views = float(np.median(history_views))
        mean_views = float(np.mean(history_views))
        target_date = date_values[row_index]
        intel_training_rows.append({
            "creator_id": creator_id,
            "date": target_date,
            "target": float(
                np.log((view_values[row_index] + 1) / (usual_views + 1))
            ),
            "usual_log_views": float(np.log1p(usual_views)),
            "history_mean_log_views": float(np.log1p(mean_views)),
            "history_volatility": float(np.std(history_views) / (mean_views + 1)),
            "history_mean_eng_rate": float(np.mean(history_engagement)),
            "history_max_eng_rate": float(np.max(history_engagement)),
            "history_trend_ratio": float(
                np.log((np.mean(history_views[-3:]) + 1) / (usual_views + 1))
            ),
            "days_since_prev": float(
                (prediction_ns - history_dates_ns[-1]) / 86_400_000_000_000
            ),
            "recent_posts_90d": float(
                (
                    history_dates_ns
                    >= prediction_ns - 90 * 86_400_000_000_000
                ).sum()
            ),
            "history_caption_mean_words": float(
                np.mean(caption_word_counts[history_start:history_end])
            ),
            "history_caption_question_rate": float(
                np.mean(caption_question_flags[history_start:history_end])
            ),
        })

intel_training_df = pd.DataFrame(intel_training_rows)
latest_post_date = post_df["date"].max()
intel_test_start = latest_post_date - pd.Timedelta(weeks=8)
intel_tune_start = intel_test_start - pd.Timedelta(weeks=8)
creator_ids = np.sort(scored_df["creator_id"].unique())
intel_unseen_creator_ids = set(
    np.random.default_rng(42).choice(
        creator_ids,
        size=max(1, int(0.10 * len(creator_ids))),
        replace=False,
    )
)
intel_train = intel_training_df[
    (intel_training_df["date"] < intel_tune_start)
    & ~intel_training_df["creator_id"].isin(intel_unseen_creator_ids)
]
intel_tune = intel_training_df[
    (intel_training_df["date"] >= intel_tune_start)
    & (intel_training_df["date"] < intel_test_start)
    & ~intel_training_df["creator_id"].isin(intel_unseen_creator_ids)
]
if intel_train.empty or intel_tune.empty:
    raise RuntimeError(
        "Influencer Intel needs non-empty historical training and tuning periods."
    )

intel_model = HistGradientBoostingRegressor(
    loss="absolute_error",
    max_iter=120,
    max_leaf_nodes=15,
    min_samples_leaf=20,
    l2_regularization=1.0,
    early_stopping=False,
    random_state=42,
)
intel_lower_model = HistGradientBoostingRegressor(
    loss="quantile",
    quantile=0.10,
    max_iter=120,
    max_leaf_nodes=15,
    min_samples_leaf=20,
    l2_regularization=1.0,
    early_stopping=False,
    random_state=43,
)
intel_upper_model = HistGradientBoostingRegressor(
    loss="quantile",
    quantile=0.90,
    max_iter=120,
    max_leaf_nodes=15,
    min_samples_leaf=20,
    l2_regularization=1.0,
    early_stopping=False,
    random_state=44,
)
intel_model.fit(intel_train[INTEL_FEATURE_COLUMNS], intel_train["target"])
intel_lower_model.fit(intel_train[INTEL_FEATURE_COLUMNS], intel_train["target"])
intel_upper_model.fit(intel_train[INTEL_FEATURE_COLUMNS], intel_train["target"])

tune_targets = intel_tune["target"].to_numpy(dtype=float)
tune_low = intel_lower_model.predict(intel_tune[INTEL_FEATURE_COLUMNS])
tune_high = intel_upper_model.predict(intel_tune[INTEL_FEATURE_COLUMNS])
intel_interval_scores = np.maximum(tune_low - tune_targets, tune_targets - tune_high)
intel_interval_padding = max(
    0.0,
    float(np.quantile(intel_interval_scores, 0.80, method="higher")),
)

prediction_date = pd.Timestamp.now(tz="UTC")
post_groups = {
    creator_id: group.reset_index(drop=True)
    for creator_id, group in post_df.groupby("creator_id", sort=False)
}
latest_intel_features = []
latest_usual_views = []
for creator_id in scored_df["creator_id"]:
    features = _history_features(post_groups[creator_id], prediction_date)
    if features is None:
        raise RuntimeError(
            f"Influencer Intel needs 10 mature historical posts for creator {creator_id}."
        )
    latest_usual_views.append(features.pop("usual_views"))
    latest_intel_features.append(features)
intel_features = pd.DataFrame(
    latest_intel_features,
    columns=INTEL_FEATURE_COLUMNS,
    index=scored_df.index,
)
scored_df["intel_usual_views"] = latest_usual_views
scored_df["log_median_views"] = np.log1p(scored_df["median_views"])

audit_feature_columns = [
    "log_median_views",
    "avg_eng_rate",
    "max_eng_rate",
    "view_volatility",
]
auditor_model = IsolationForest(contamination=0.05, random_state=42)
auditor_model.fit(scored_df[audit_feature_columns].fillna(0))
live_report_df = scored_df.copy()
live_report_df["predicted_views"] = np.maximum(
    0,
    np.rint(
        (live_report_df["intel_usual_views"].to_numpy(dtype=float) + 1)
        * np.exp(intel_model.predict(intel_features[INTEL_FEATURE_COLUMNS]))
        - 1
    ),
).astype(np.int64)
live_report_df["audit_flag"] = np.where(
    auditor_model.predict(live_report_df[audit_feature_columns].fillna(0)) == -1,
    "FLAGGED",
    "CLEAN",
)

trend_vectorizer = CountVectorizer(
    stop_words=sorted(ENGLISH_STOP_WORDS | {
        "help", "like", "looking", "please", "some", "stuff", "thing", "things",
        "want", "word", "words",
    }),
    ngram_range=(1, 2),
    max_features=3000,
    min_df=5,
    binary=True,
)
trend_caption_vectors = trend_vectorizer.fit_transform(caption_df["caption"])


def trend_scout(brief: str = "", top_n: int = 10) -> dict[str, Any]:
    latest_date = caption_df["date"].max()
    period_end = latest_date.normalize() + pd.Timedelta(days=1)
    recent_start = period_end - pd.Timedelta(days=28)
    previous_start = recent_start - pd.Timedelta(days=28)
    dates = caption_df["date"]
    recent_mask = ((dates >= recent_start) & (dates < period_end)).to_numpy()
    previous_mask = ((dates >= previous_start) & (dates < recent_start)).to_numpy()

    recent_counts = trend_caption_vectors[recent_mask].sum(axis=0).A1
    previous_counts = trend_caption_vectors[previous_mask].sum(axis=0).A1
    terms = trend_vectorizer.get_feature_names_out()
    eligible = (recent_counts + previous_counts) >= 10

    brief_terms = trend_vectorizer.transform([brief]).toarray()[0] if brief.strip() else []
    matching = [index for index, value in enumerate(brief_terms) if value > 0]
    candidates = [
        index for index, is_eligible in enumerate(eligible) if is_eligible
    ]
    brief_matched = any(index in candidates for index in matching)
    if brief_matched:
        matching_set = set(matching)
        candidates = [index for index in candidates if index in matching_set]

    topics = []
    for index in candidates:
        recent = int(recent_counts[index])
        previous = int(previous_counts[index])
        projected = max(0, int(round(recent + 0.25 * (recent - previous))))
        if recent:
            change_percent = (projected / recent - 1) * 100
        elif previous:
            change_percent = -100.0
        else:
            change_percent = 0.0
        topics.append({
            "topic": str(terms[index]),
            "previous_4w_posts": previous,
            "recent_4w_posts": recent,
            "forecast_next_4w_posts": projected,
            "forecast_change_percent": round(change_percent, 1),
            "direction": (
                "rising" if change_percent >= 10
                else "cooling" if change_percent <= -10
                else "steady"
            ),
        })

    topics.sort(
        key=lambda topic: (
            topic["forecast_next_4w_posts"] - topic["recent_4w_posts"],
            topic["recent_4w_posts"],
            topic["topic"],
        ),
        reverse=True,
    )
    return {
        "data_through": latest_date.date().isoformat(),
        "brief_matched_topics": brief_matched,
        "method": "Damped 4-week caption-frequency trend extrapolation",
        "topics": topics[:max(0, top_n)],
    }

# ==============================================================================
# LIVE TOKEN & COST TRACKER (gemini-3.5-flash-lite rates: $0.30 in / $2.50 out per 1M)
# ==============================================================================
usage_stats = {"in_tokens": 0, "out_tokens": 0, "cost_usd": 0.0}

def track_usage(resp):
    meta = getattr(resp, "usage_metadata", None)
    if not meta:
        return
    in_tok = getattr(meta, "prompt_token_count", 0) or 0
    out_tok = getattr(meta, "candidates_token_count", 0) or 0
    usage_stats["in_tokens"] += in_tok
    usage_stats["out_tokens"] += out_tok
    usage_stats["cost_usd"] += (in_tok / 1_000_000) * 0.30 + (out_tok / 1_000_000) * 2.50

# ==============================================================================
# 1. RE-OPTIMIZE PLAN (Deterministic math - LLM never does the math!)
# ==============================================================================
def get_price(followers):
    if followers < 10_000: return 5_000
    if followers < 50_000: return 12_000
    if followers < 250_000: return 40_000
    if followers < 1_000_000: return 120_000
    return 300_000

def build_campaign(
    budget_inr: int,
    brief: str = "",
    max_mega: int = 2,
) -> tuple[pd.DataFrame, int, dict[str, Any]]:
    if budget_inr <= 0:
        raise ValueError("Budget must be greater than zero.")

    trend_report = trend_scout(brief)
    max_per_creator = int(budget_inr * 0.35)
    all_candidates = scored_df.copy()
    all_candidates["price"] = all_candidates["followers"].apply(get_price)

    if brief.strip():
        brief_vector = brief_vectorizer.transform([brief])
        brief_relevance = cosine_similarity(
            brief_vector,
            creator_caption_vectors,
        ).ravel()
    else:
        brief_relevance = np.zeros(len(scored_df))

    max_brief_relevance = float(brief_relevance.max()) if len(brief_relevance) else 0
    normalized_brief = (
        brief_relevance / max_brief_relevance if max_brief_relevance else brief_relevance
    )
    trend_topics = trend_report["topics"]
    if trend_topics:
        topic_vectors = brief_vectorizer.transform(
            [topic["topic"] for topic in trend_topics]
        )
        topic_relevance = cosine_similarity(
            creator_caption_vectors,
            topic_vectors,
        ).max(axis=1)
        max_topic_relevance = float(topic_relevance.max()) if len(topic_relevance) else 0
        if max_topic_relevance:
            topic_relevance = topic_relevance / max_topic_relevance
    else:
        topic_relevance = np.zeros(len(scored_df))

    if brief.strip() and trend_report["brief_matched_topics"]:
        trend_scores = 0.75 * normalized_brief + 0.25 * topic_relevance
    elif brief.strip():
        trend_scores = normalized_brief
    else:
        trend_scores = topic_relevance

    all_candidates["brief_relevance"] = normalized_brief
    all_candidates["trend_score"] = trend_scores
    all_candidates["price"] = all_candidates["followers"].apply(get_price)
    trend_ordered = all_candidates.sort_values(
        ["trend_score", "brief_relevance"],
        ascending=False,
        kind="stable",
    )
    trend_shortlist = trend_ordered.head(80)
    affordable_candidates = all_candidates[
        all_candidates["price"] <= max_per_creator
    ]
    cheapest_four = affordable_candidates.nsmallest(4, "price")
    if len(cheapest_four) < 4 or int(cheapest_four["price"].sum()) > budget_inr:
        raise ValueError(
            "This budget cannot fund the required minimum of four creators "
            "while respecting the 35% per-creator cap."
        )

    support_candidates = affordable_candidates.nsmallest(50, "price")
    candidate_indices = set(trend_shortlist.index) | set(support_candidates.index)

    def score_with_models(candidate_rows: pd.DataFrame) -> pd.DataFrame:
        candidates = candidate_rows.copy()
        features = intel_features.loc[candidates.index, INTEL_FEATURE_COLUMNS]
        predicted_relative_performance = intel_model.predict(features)
        lower_relative_performance = (
            intel_lower_model.predict(features) - intel_interval_padding
        )
        upper_relative_performance = (
            intel_upper_model.predict(features) + intel_interval_padding
        )
        lower_relative_performance = np.minimum(
            lower_relative_performance,
            predicted_relative_performance,
        )
        upper_relative_performance = np.maximum(
            upper_relative_performance,
            predicted_relative_performance,
        )
        usual_views = candidates["intel_usual_views"].to_numpy(dtype=float)
        candidates["intel_predicted_views"] = np.maximum(
            0,
            np.rint((usual_views + 1) * np.exp(predicted_relative_performance) - 1),
        ).astype(np.int64)
        candidates["intel_low_views"] = np.maximum(
            0,
            np.rint((usual_views + 1) * np.exp(lower_relative_performance) - 1),
        ).astype(np.int64)
        candidates["intel_high_views"] = np.maximum(
            0,
            np.rint((usual_views + 1) * np.exp(upper_relative_performance) - 1),
        ).astype(np.int64)

        candidates["view_efficiency"] = (
            candidates["intel_predicted_views"] / candidates["price"]
        )
        max_efficiency = float(candidates["view_efficiency"].max())
        candidates["view_score"] = (
            candidates["view_efficiency"] / max_efficiency
            if max_efficiency
            else 0.0
        )
        candidates["engagement_score"] = candidates["avg_eng_rate"].rank(pct=True)
        candidates["activity_score"] = candidates["recent_posts_90d"].rank(pct=True)
        candidates["intel_score"] = (
            0.55 * candidates["view_score"]
            + 0.20 * candidates["engagement_score"]
            + 0.10 * candidates["activity_score"]
            + 0.15 * candidates["brief_relevance"]
        )

        audit_features = candidates[audit_feature_columns].fillna(0)
        candidates["auditor_prediction"] = auditor_model.predict(audit_features)
        candidates["auditor_margin"] = auditor_model.decision_function(audit_features)
        reference_margins = auditor_model.decision_function(
            scored_df[audit_feature_columns].fillna(0)
        )
        margin_low, margin_high = np.percentile(reference_margins, [5, 95])
        margin_range = max(float(margin_high - margin_low), 1e-9)
        candidates["audit_risk"] = 1 - np.clip(
            (candidates["auditor_margin"] - margin_low) / margin_range,
            0,
            1,
        )
        candidates["auditor_flagged"] = candidates["auditor_prediction"] == -1
        candidates["auditor_score"] = (
            0.35 * candidates["trend_score"]
            + 0.45 * candidates["intel_score"]
            + 0.20 * (1 - candidates["audit_risk"])
        )
        return candidates.sort_values(
            ["auditor_score", "intel_score", "trend_score"],
            ascending=False,
            kind="stable",
        )

    candidates = score_with_models(
        all_candidates.loc[sorted(candidate_indices)]
    )
    eligible = candidates[
        (~candidates["auditor_flagged"])
        & (candidates["price"] <= max_per_creator)
    ]
    if len(eligible) < 4:
        candidates = score_with_models(all_candidates)
        eligible = candidates[
            (~candidates["auditor_flagged"])
            & (candidates["price"] <= max_per_creator)
        ]

    cheapest_four = eligible.nsmallest(4, "price")
    if len(cheapest_four) < 4 or int(cheapest_four["price"].sum()) > budget_inr:
        raise ValueError(
            "This budget cannot fund the required minimum of four creators "
            "while respecting the 35% per-creator cap and auditor exclusions."
        )

    seed_creators = []
    seed_spend = 0
    seed_mega_count = 0
    rows = list(eligible.iterrows())
    for position, (creator_id, row) in enumerate(rows):
        if len(seed_creators) == 4:
            break
        is_mega = row["followers"] >= 1_000_000
        if is_mega and seed_mega_count >= max_mega:
            continue
        remaining_slots = 3 - len(seed_creators)
        remaining = eligible.iloc[position + 1:]
        remaining_prices = remaining.loc[
            ~remaining["creator_id"].isin(
                [item["creator_id"] for item in seed_creators] + [row["creator_id"]]
            ),
            "price",
        ].nsmallest(remaining_slots)
        price = int(row["price"])
        if (
            len(remaining_prices) == remaining_slots
            and seed_spend + price + int(remaining_prices.sum()) <= budget_inr
        ):
            seed_creators.append({
                "creator_id": row["creator_id"],
                "row": row,
                "posts": 1,
            })
            seed_spend += price
            if is_mega:
                seed_mega_count += 1
    if len(seed_creators) < 4:
        seed_creators = []
        seed_spend = 0
        seed_mega_count = 0
        for creator_id, row in cheapest_four.sort_values("auditor_score", ascending=False).iterrows():
            seed_creators.append({
                "creator_id": row["creator_id"],
                "row": row,
                "posts": 1,
            })
            seed_spend += int(row["price"])
            if row["followers"] >= 1_000_000:
                seed_mega_count += 1

    selected = {
        item["creator_id"]: item for item in seed_creators
    }
    spent = seed_spend

    for _, row in eligible.iterrows():
        creator_id = row["creator_id"]
        current = selected.get(creator_id)
        current_posts = current["posts"] if current else 0
        is_mega = row["followers"] >= 1_000_000
        selected_mega_count = sum(
            item["row"]["followers"] >= 1_000_000
            for item in selected.values()
        )
        if is_mega and not current and selected_mega_count >= max_mega:
            continue
        max_posts = min(3, max_per_creator // int(row["price"]))
        additional_posts = min(
            max_posts - current_posts,
            (budget_inr - spent) // int(row["price"]),
        )
        if additional_posts <= 0:
            continue
        if current:
            current["posts"] += additional_posts
        else:
            selected[creator_id] = {
                "creator_id": creator_id,
                "row": row,
                "posts": additional_posts,
            }
        spent += int(row["price"]) * additional_posts

    plan = []
    ranked_selection = sorted(
        selected.values(),
        key=lambda item: (
            item["row"]["auditor_score"],
            item["row"]["intel_score"],
        ),
        reverse=True,
    )
    selected_ids = {item["creator_id"] for item in ranked_selection}
    for item in ranked_selection:
        r = item["row"]
        posts = item["posts"]
        cost = int(r["price"]) * posts
        plan.append({
            "creator_id": str(r["creator_id"]),
            "creator_name": r["creator_name"],
            "tier": r["tier"],
            "followers": int(r["followers"]),
            "posts": int(posts),
            "cost_INR": int(cost),
            "predicted_views_total": int(r["intel_predicted_views"] * posts),
            "predicted_views": int(r["intel_predicted_views"]),
            "predicted_views_per_post": int(r["intel_predicted_views"]),
            "prediction_low_views_per_post": int(r["intel_low_views"]),
            "prediction_high_views_per_post": int(r["intel_high_views"]),
            "prediction_low_views_total": int(r["intel_low_views"] * posts),
            "prediction_high_views_total": int(r["intel_high_views"] * posts),
            "median_views": int(r["intel_usual_views"]),
            "avg_eng_rate": float(r["avg_eng_rate"]),
            "audit_flag": "CLEAN",
            "brief_relevance": float(r["brief_relevance"]),
            "trend_score": round(float(r["trend_score"]), 4),
            "intel_score": round(float(r["intel_score"]), 4),
            "auditor_score": round(float(r["auditor_score"]), 4),
            "audit_risk": round(float(r["audit_risk"]), 4),
            "allocation_reason": (
                f"Selected by combined score; {posts} post(s) fit the budget "
                "and creator limits."
            ),
        })

    decisions = []
    selected_mega_count = sum(
        item["row"]["followers"] >= 1_000_000
        for item in ranked_selection
    )
    for rank, (_, row) in enumerate(candidates.iterrows(), start=1):
        creator_id = str(row["creator_id"])
        if creator_id in selected_ids:
            status = "ALLOCATED"
            reason = (
                f"Allocated {selected[creator_id]['posts']} post(s) using the "
                "combined Trend Scout, Influencer Intel, and Auditor score."
            )
        elif bool(row["auditor_flagged"]):
            status = "REJECTED"
            reason = (
                "Rejected by Campaign Auditor: live anomaly model flagged "
                f"this creator (risk {row['audit_risk']:.2f})."
            )
        elif int(row["price"]) > max_per_creator:
            status = "REJECTED"
            reason = (
                f"Rejected: one post costs {int(row['price']):,}, above the "
                f"35% per-creator cap of {max_per_creator:,}."
            )
        elif (
            row["followers"] >= 1_000_000
            and selected_mega_count >= max_mega
        ):
            status = "REJECTED"
            reason = f"Not allocated: maximum of {max_mega} mega-creators reached."
        elif budget_inr - spent < int(row["price"]):
            status = "REJECTED"
            reason = "Not allocated: remaining budget cannot fund another post."
        else:
            status = "REJECTED"
            reason = (
                "Not allocated: higher combined scores received the available "
                "budget under the post and per-creator limits."
            )
        decisions.append({
            "rank": rank,
            "creator_id": creator_id,
            "creator_name": str(row["creator_name"]),
            "tier": str(row["tier"]),
            "followers": int(row["followers"]),
            "predicted_views": int(row["intel_predicted_views"]),
            "prediction_low_views": int(row["intel_low_views"]),
            "prediction_high_views": int(row["intel_high_views"]),
            "trend_score": round(float(row["trend_score"]), 4),
            "intel_score": round(float(row["intel_score"]), 4),
            "auditor_score": round(float(row["auditor_score"]), 4),
            "audit_risk": round(float(row["audit_risk"]), 4),
            "audit_flag": "FLAGGED" if bool(row["auditor_flagged"]) else "CLEAN",
            "status": status,
            "reason": reason,
        })

    rejected_contenders = [
        decision for decision in decisions
        if decision["status"] == "REJECTED"
    ]
    flagged_contenders = [
        decision for decision in decisions
        if decision["audit_flag"] == "FLAGGED"
    ]
    workflow_record = {
        "run_id": uuid4().hex,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "shortlisted_count": len(candidates),
        "intel_scored_count": len(candidates),
        "auditor_scored_count": len(candidates),
        "selected_count": len(plan),
        "auditor_flagged_count": len(flagged_contenders),
        "trend_scout": trend_report,
        "intel_model": {
            "target": "log((post_views + 1) / (usual_views + 1))",
            "usual_views": "median of the latest 10 posts published at least 7 days before prediction",
            "range": "nominal 80% interval with tuning-period conformal padding",
            "train_end_exclusive": intel_tune_start.date().isoformat(),
            "training_sample_count": int(len(intel_train)),
            "held_out_creator_count": int(len(intel_unseen_creator_ids)),
            "follower_count_used_as_model_input": False,
        },
        "contender_decisions": decisions,
        "top_rejected_contenders": rejected_contenders[:20],
        "flagged_contenders": flagged_contenders[:5],
    }
    return pd.DataFrame(plan), spent, workflow_record


def build_plan(
    budget_inr: int,
    brief: str = "",
    max_mega: int = 2,
) -> tuple[pd.DataFrame, int]:
    plan, spent, _ = build_campaign(budget_inr, brief, max_mega)
    return plan, spent

# ==============================================================================
# 2. ANSWER THE MANAGER & SETTLE DISAGREEMENTS (Grounded in full dataset)
# ==============================================================================
def get_top_disagreements(n: int = 5) -> pd.DataFrame:
    """Creators with highest predicted views that Campaign Auditor VETOED (FLAGGED)."""
    flagged = live_report_df[live_report_df["audit_flag"] == "FLAGGED"].copy()
    return flagged.sort_values("predicted_views", ascending=False).head(n)

# Build the compact full-dataset table ONCE at startup (outside the loop)
FULL_DATASET_CSV = live_report_df[
    ["creator_name", "tier", "followers", "median_views", "avg_eng_rate", "predicted_views", "audit_flag"]
].sort_values("predicted_views", ascending=False).to_csv(index=False)

def ask_manager(
    question: str,
    current_plan: pd.DataFrame,
    spent: int,
    budget: int,
    brief: str = "",
) -> str:
    prompt = f"""
    You are the AI Campaign Planner for Live2.ai's "Spend It Right" system.
    You can use the {len(scored_df)}-creator dataset below to answer questions.

    STRICT RULES:
    - Do NOT invent any names or numbers. Use ONLY the data provided below.
    - Answer only what was asked, in at most 4 concise sentences.
    - Do not repeat the full plan or produce a table unless explicitly requested.
    - If the provided data cannot answer the question, say so plainly.

    Current Budget: ₹{budget:,} | Total Spent: ₹{spent:,}
    Campaign Brief: {brief or "No campaign brief supplied."}
    Current Recommended Spending Plan ({len(current_plan)} creators):
    {current_plan.to_string(index=False)}

    FULL DATASET ({len(scored_df)} creators, CSV format):
    {FULL_DATASET_CSV}

    Manager's Question: "{question}"
    """
    resp = get_client().models.generate_content(model=MODEL_NAME, contents=prompt)
    track_usage(resp)
    return resp.text


def detect_new_budget(message: str) -> int | None:
    check_prompt = f"""
    Does this message ask to change the campaign budget?
    Return JSON ONLY: {{"new_budget": integer or null}}
    Message: "{message}"
    """
    response = get_client().models.generate_content(
        model=MODEL_NAME,
        contents=check_prompt,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    track_usage(response)
    try:
        result = json.loads(response.text)
    except (TypeError, json.JSONDecodeError) as error:
        raise ValueError("Gemini returned an invalid budget response.") from error

    if not isinstance(result, dict):
        raise ValueError("Gemini returned an invalid budget response.")
    new_budget = result.get("new_budget")
    if new_budget is None:
        return None
    if type(new_budget) is not int or new_budget <= 0:
        raise ValueError("Gemini returned a non-positive or non-integer budget.")
    return new_budget


# ==============================================================================
# 3. EXECUTIVE REPORT & INTERACTIVE LOOP
# ==============================================================================
def print_full_report(plan_df, spent, budget):
    mega_count = int((plan_df["followers"] >= 1_000_000).sum()) if len(plan_df) else 0
    max_single_spend = int(plan_df["cost_INR"].max()) if len(plan_df) else 0
    max_allowed = int(budget * 0.35)
    total_views = int(plan_df["predicted_views_total"].sum()) if len(plan_df) else 0
    blended_cpm = (spent / total_views * 1000) if total_views > 0 else 0

    clean_cnt = int((live_report_df["audit_flag"] == "CLEAN").sum())
    flagged_cnt = int((live_report_df["audit_flag"] == "FLAGGED").sum())

    disp = plan_df.copy()
    if len(disp):
        disp["cpm_INR"] = (disp["cost_INR"] / disp["predicted_views_total"] * 1000).round(2)

    print("\n" + "=" * 78)
    print("EXECUTIVE CAMPAIGN REPORT — SPEND IT RIGHT")
    print("=" * 78)
    print(f"Budget Used         : ₹{spent:,} / ₹{budget:,} ({spent/budget*100:.1f}%)")
    print(f"Expected Total Views: {total_views:,}  |  Blended CPM: ₹{blended_cpm:.2f} / 1k views")
    print(f"Dataset Audit       : {len(scored_df)} total | {clean_cnt} CLEAN | {flagged_cnt} FLAGGED (excluded)")
    print("-" * 78)
    print("CONSTRAINT CHECKS:")
    print(f"  Creators Selected : {len(plan_df)} (min 4 required) -> {'PASS' if len(plan_df) >= 4 else 'CHECK'}")
    print(f"  Mega Creators 1M+ : {mega_count} / 2 max          -> {'PASS' if mega_count <= 2 else 'FAIL'}")
    print(f"  Max Single Spend  : ₹{max_single_spend:,} / ₹{max_allowed:,} max -> {'PASS' if max_single_spend <= max_allowed else 'FAIL'}")
    print("-" * 78)
    print("APPROVED CREATOR PLAN:")
    print(disp.to_string(index=False) if len(disp) else "  No creators fit this budget.")
    print("-" * 78)

    vetoed = get_top_disagreements(3)
    print("MODEL DISAGREEMENT CALLOUT (High Predicted Views -> Vetoed by Auditor):")
    if len(vetoed):
        for _, r in vetoed.iterrows():
            print(f"  [BLOCKED] {r['creator_name']} | Pred Views: {int(r['predicted_views']):,} | Eng Rate: {r['avg_eng_rate']:.4f} | audit_flag: FLAGGED")
    else:
        print("  None found.")
    print("-" * 78)

    total_tok = usage_stats["in_tokens"] + usage_stats["out_tokens"]
    print(f"LIVE LLM USAGE      : {usage_stats['in_tokens']} in / {usage_stats['out_tokens']} out ({total_tok} total) | Est. Cost: ${usage_stats['cost_usd']:.6f} USD")
    print("=" * 78)

if __name__ == "__main__":
    current_budget = 1_000_000
    current_plan, current_spent = build_plan(current_budget)
    print_full_report(current_plan, current_spent, current_budget)

    while True:
        user_msg = input("\nAny changes? (Type 'quit' to exit) > ").strip()
        if user_msg.lower() in ("quit", "exit"):
            total_tok = usage_stats["in_tokens"] + usage_stats["out_tokens"]
            print(f"\n[Final Session LLM Usage] {usage_stats['in_tokens']} in / {usage_stats['out_tokens']} out ({total_tok} total) | Est. Cost: ${usage_stats['cost_usd']:.6f} USD")
            break
        if not user_msg:
            continue

        new_budget = detect_new_budget(user_msg)
        if new_budget:
            current_budget = int(new_budget)
            current_plan, current_spent = build_plan(current_budget)
            print_full_report(current_plan, current_spent, current_budget)

        reply = ask_manager(user_msg, current_plan, current_spent, current_budget)
        print(f"\nAI Planner > {reply}")
        total_tok = usage_stats["in_tokens"] + usage_stats["out_tokens"]
        print(f"[Running LLM Cost: {total_tok} tokens | ~${usage_stats['cost_usd']:.6f} USD]")
