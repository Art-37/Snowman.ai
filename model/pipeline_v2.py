import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import mean_absolute_error

SEED = 42
rng = np.random.default_rng(SEED)

# ==============================================================================
# 1. LOAD DATA & EXACT APPENDIX SPLITS (Zero Future Leakage)
# ==============================================================================
df = pd.read_csv("youtube_blender_dataset.csv")
df["date"] = pd.to_datetime(df["date"], utc=True)
df["caption"] = df["caption"].fillna("")
df = df.sort_values(["creator_id", "date"]).reset_index(drop=True)

# Date split: Last 8 weeks = Final Test, 8 weeks before = Tuning, earlier = Train
# (All collected on 2026-12-26, counting back from max date)
max_date = df["date"].max()
test_start = max_date - pd.Timedelta(weeks=8)
tune_start = test_start - pd.Timedelta(weeks=8)

# 10% random creators held out as Unseen Creators
all_creators = df["creator_id"].unique()
unseen_creators = set(rng.choice(all_creators, size=int(0.10 * len(all_creators)), replace=False))
df["is_unseen"] = df["creator_id"].isin(unseen_creators)

def assign_split(row):
    if row["date"] >= test_start:
        return "test"
    elif row["date"] >= tune_start:
        return "tune"
    return "train"

df["split"] = df.apply(assign_split, axis=1)

print("=== DATA SPLIT SUMMARY ===")
print(f"Train: < {tune_start.date()} | Tune: {tune_start.date()} to {test_start.date()} | Test: >= {test_start.date()}")
print(f"Total creators: {len(all_creators)} | Unseen creators (10%): {len(unseen_creators)}")
print(df.groupby(["split", "is_unseen"]).size())

# Exact Rate Card (Page 7) - used ONLY for pricing & most-followed baseline
def get_price(followers):
    if followers < 10_000: return 5_000
    if followers < 50_000: return 12_000
    if followers < 250_000: return 40_000
    if followers < 1_000_000: return 120_000
    return 300_000

# ==============================================================================
# 2. INFLUENCER INTEL: Exact Target Formula & Quantile 80% Range
# ==============================================================================
# Usual result = median of latest 10 posts published >= 7 days before prediction date
# Target = log((views + 1) / (usual_result + 1))
# NOTE: follower count is NEVER used as a model input!

records = []
for cid, grp in df.groupby("creator_id"):
    dates = grp["date"].values
    views = grp["views"].values
    likes = grp["likes"].values
    is_unseen = grp["is_unseen"].iloc[0]
    splits = grp["split"].values
    captions = grp["caption"].values
    followers = grp["followers"].iloc[0]

    for i in range(len(grp)):
        pub_date = dates[i]
        cutoff = pub_date - np.timedelta64(7, "D")
        # Find earlier posts at least 7 days before
        mask = dates[:i] <= cutoff
        hist_views = views[:i][mask]
        hist_likes = likes[:i][mask]
        hist_dates = dates[:i][mask]
        hist_captions = captions[:i][mask]

        if len(hist_views) < 10:
            continue  # Rule 6: Score only posts with 10 allowed earlier posts

        recent_10_views = hist_views[-10:]
        recent_10_likes = hist_likes[-10:]
        recent_3_views = hist_views[-3:]

        usual = np.median(recent_10_views)
        target = np.log((views[i] + 1) / (usual + 1))

        # Historical-only features (no future info, no followers)
        mean_10 = np.mean(recent_10_views)
        std_10 = np.std(recent_10_views)
        eng_10 = np.mean(np.where(recent_10_views > 0, recent_10_likes / recent_10_views, 0.0))
        days_since_prev = (pub_date - hist_dates[-1]) / np.timedelta64(1, "D")
        trend_ratio = np.log((np.mean(recent_3_views) + 1) / (usual + 1))
        history_captions = hist_captions[-10:]

        records.append({
            "creator_id": cid,
            "date": pub_date,
            "split": splits[i],
            "is_unseen": is_unseen,
            "followers": followers,  # ONLY for rate card
            "views": views[i],
            "usual": usual,
            "target": target,
            "hist_mean_log": np.log1p(mean_10),
            "hist_std_ratio": std_10 / (mean_10 + 1),
            "hist_eng_rate": eng_10,
            "days_since_prev": days_since_prev,
            "trend_ratio": trend_ratio,
            "history_caption_mean_length": np.mean(
                [len(caption) for caption in history_captions]
            ),
            "history_caption_question_rate": np.mean(
                ["?" in caption for caption in history_captions]
            ),
        })

feat_df = pd.DataFrame(records)
feature_cols = [
    "hist_mean_log",
    "hist_std_ratio",
    "hist_eng_rate",
    "days_since_prev",
    "trend_ratio",
    "history_caption_mean_length",
    "history_caption_question_rate",
]

train_df = feat_df[(feat_df["split"] == "train") & (~feat_df["is_unseen"])]
test_seen = feat_df[(feat_df["split"] == "test") & (~feat_df["is_unseen"])]
test_unseen = feat_df[(feat_df["split"] == "test") & (feat_df["is_unseen"])]

# Train median (point prediction) + 10th & 90th quantile models (80% interval)
m_med = GradientBoostingRegressor(loss="absolute_error", n_estimators=120, max_depth=3, random_state=SEED)
m_low = GradientBoostingRegressor(loss="quantile", alpha=0.10, n_estimators=120, max_depth=3, random_state=SEED)
m_high = GradientBoostingRegressor(loss="quantile", alpha=0.90, n_estimators=120, max_depth=3, random_state=SEED)

m_med.fit(train_df[feature_cols], train_df["target"])
m_low.fit(train_df[feature_cols], train_df["target"])
m_high.fit(train_df[feature_cols], train_df["target"])

# Evaluate vs Usual-Result Baseline (which always predicts 0)
base_low, base_high = np.percentile(train_df["target"], [10, 90])

def eval_intel(name, sub_df):
    if len(sub_df) == 0:
        print(f"{name}: no rows")
        return
    preds = m_med.predict(sub_df[feature_cols])
    lows = m_low.predict(sub_df[feature_cols])
    highs = m_high.predict(sub_df[feature_cols])
    y = sub_df["target"].values

    mae_model = mean_absolute_error(y, preds)
    mae_base = mean_absolute_error(y, np.zeros_like(y))
    cov_model = np.mean((y >= lows) & (y <= highs)) * 100
    width_model = np.mean(highs - lows)
    width_base = base_high - base_low
    print(f"{name} ({len(sub_df)} posts): MAE Model={mae_model:.4f} vs Baseline={mae_base:.4f} | 80% Range Cov={cov_model:.1f}% | Width={width_model:.3f} vs Base={width_base:.3f}")

print("\n=== INFLUENCER INTEL EVALUATION ===")
eval_intel("Seen Creators (Test)", test_seen)
eval_intel("Unseen Creators (Test)", test_unseen)

# ==============================================================================
# 3. TREND SCOUT: Exact Growth Formula (posts next 4w + 5) / (posts last 4w + 5)
# ==============================================================================
vec = TfidfVectorizer(stop_words="english", max_features=60, min_df=10)
vec.fit(df[df["split"] == "train"]["caption"])
topics = vec.get_feature_names_out()

# Forecast on the first day of the final test window
eval_date = test_start
prev_4w = df[(df["date"] >= eval_date - pd.Timedelta(weeks=4)) & (df["date"] < eval_date)]
next_4w = df[(df["date"] >= eval_date) & (df["date"] < eval_date + pd.Timedelta(weeks=4))]

growth_rows = []
for t in topics:
    c_prev = prev_4w["caption"].str.contains(rf"\b{t}\b", case=False, regex=True).sum()
    c_next = next_4w["caption"].str.contains(rf"\b{t}\b", case=False, regex=True).sum()
    growth = (c_next + 5) / (c_prev + 5)
    growth_rows.append({"topic": t, "prev_4w": c_prev, "next_4w": c_next, "growth": growth})

trend_df = pd.DataFrame(growth_rows).sort_values("growth", ascending=False)
print("\n=== TREND SCOUT: TOP 10 GROWING TOPICS (Next 4w vs Last 4w) ===")
print(trend_df.head(10).to_string(index=False))

# ==============================================================================
# 4. CAMPAIGN AUDITOR: Simple Jump Baseline Check (Lower of consecutive ratios)
# ==============================================================================
def jump_score(views_arr):
    if len(views_arr) < 12:
        return 0.0
    max_jump = 0.0
    for i in range(10, len(views_arr) - 1):
        usual = np.median(views_arr[i-10:i])
        r1 = (views_arr[i] + 1) / (usual + 1)
        r2 = (views_arr[i+1] + 1) / (usual + 1)
        jump = min(r1, r2)
        if jump > max_jump:
            max_jump = jump
    return max_jump

audit_scores = []
for cid, grp in df.groupby("creator_id"):
    audit_scores.append({
        "creator_id": cid,
        "creator_name": grp["creator_name"].iloc[0],
        "jump_score": jump_score(grp["views"].values)
    })
audit_df = pd.DataFrame(audit_scores).sort_values("jump_score", ascending=False)
print("\n=== CAMPAIGN AUDITOR: TOP 5 HIGHEST JUMP ANOMALIES (Baseline Rule) ===")
print(audit_df.head(5).to_string(index=False))

# ==============================================================================
# 5. SPENDING PLAN OPTIMIZER (₹10,00,000 Budget & Exact Page 7 Limits)
# ==============================================================================
BUDGET = 1_000_000
MAX_PER_CREATOR = int(BUDGET * 0.35)  # ₹3,50,000

# Use latest allowed pre-test stats for eligible creators (active in last 28 days)
recent_28d = df[(df["date"] >= test_start - pd.Timedelta(days=28)) & (df["date"] < test_start)]
active_counts = recent_28d.groupby("creator_id").size()
eligible_ids = active_counts[active_counts >= 3].index

latest_pred = test_seen.groupby("creator_id").agg(
    followers=("followers", "first"),
    usual=("usual", "first"),
).reset_index()
latest_pred = latest_pred[latest_pred["creator_id"].isin(eligible_ids)].copy()
latest_pred["creator_name"] = latest_pred["creator_id"].map(df.drop_duplicates("creator_id").set_index("creator_id")["creator_name"])
latest_pred["price_per_post"] = latest_pred["followers"].apply(get_price)
latest_pred["expected_roi"] = latest_pred["usual"] / latest_pred["price_per_post"]
latest_pred = latest_pred.sort_values("expected_roi", ascending=False)

plan = []
spent = 0
mega_count = 0
for _, row in latest_pred.iterrows():
    price = row["price_per_post"]
    is_mega = row["followers"] >= 1_000_000
    if is_mega and mega_count >= 2:
        continue
    # Buy up to 3 posts without exceeding ₹3.5L per creator or total budget
    max_posts = min(3, MAX_PER_CREATOR // price, (BUDGET - spent) // price)
    if max_posts <= 0:
        continue
    cost = max_posts * price
    spent += cost
    if is_mega:
        mega_count += 1
    plan.append({
        "creator_name": row["creator_name"],
        "followers": row["followers"],
        "posts": max_posts,
        "cost_INR": cost,
        "expected_views_total": int(row["usual"] * max_posts),
    })

plan_df = pd.DataFrame(plan)
print(f"\n=== SPENDING PLAN (Spent: ₹{spent:,} / ₹{BUDGET:,} | Creators: {len(plan_df)} | Mega: {mega_count}/2) ===")
print(plan_df.to_string(index=False))
plan_df.to_csv("appendix_spending_plan.csv", index=False)
print("\nSaved plan -> appendix_spending_plan.csv")
