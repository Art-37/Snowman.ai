import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, IsolationForest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

# 1. Load & prepare data
df = pd.read_csv("youtube_blender_dataset.csv")
df["date"] = pd.to_datetime(df["date"], utc=True)
df["caption"] = df["caption"].fillna("")
df["engagement_rate"] = np.where(df["views"] > 0, df["likes"] / df["views"], 0.0)

# Build per-creator summary table
now = df["date"].max()
df["days_ago"] = (now - df["date"]).dt.days

creator_stats = df.groupby(["creator_id", "creator_name"]).agg(
    followers=("followers", "first"),
    post_count=("video_id", "count"),
    median_views=("views", "median"),
    mean_views=("views", "mean"),
    std_views=("views", "std"),
    median_likes=("likes", "median"),
    avg_eng_rate=("engagement_rate", "mean"),
    max_eng_rate=("engagement_rate", "max"),
    recent_posts_90d=("days_ago", lambda s: (s <= 90).sum()),
    all_captions=("caption", lambda s: " ".join(s)),
).reset_index()

creator_stats["std_views"] = creator_stats["std_views"].fillna(0)
creator_stats["view_volatility"] = creator_stats["std_views"] / (creator_stats["mean_views"] + 1)

# Assign follower tiers
bins = [0, 10_000, 50_000, 200_000, 1_000_000, float("inf")]
labels = ["Nano (<10K)", "Micro (10K-50K)", "Mid (50K-200K)", "Macro (200K-1M)", "Mega (1M+)"]
creator_stats["tier"] = pd.cut(creator_stats["followers"], bins=bins, labels=labels)

print("=== FOLLOWER TIERS ===")
print(creator_stats["tier"].value_counts().sort_index())

# 2. MODULE 1: TREND SCOUT (TF-IDF keyword & brief matching)
vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=3000)
X_text = vectorizer.fit_transform(creator_stats["all_captions"])

def trend_scout(brief: str, top_k: int = 10):
    brief_vec = vectorizer.transform([brief])
    sims = cosine_similarity(brief_vec, X_text).flatten()
    creator_stats["relevance_score"] = sims
    return creator_stats.sort_values("relevance_score", ascending=False).head(top_k)

# 3. MODULE 2: PLANNER (Predict expected views using Gradient Boosting)
features = ["post_count", "recent_posts_90d", "avg_eng_rate", "view_volatility"]
X_plan = creator_stats[features].fillna(0)
y_plan = np.log1p(creator_stats["median_views"])  # log scale handles huge view ranges

model = GradientBoostingRegressor(n_estimators=100, random_state=42)
model.fit(X_plan, y_plan)
creator_stats["predicted_views"] = np.expm1(model.predict(X_plan)).astype(int)

# 4. MODULE 3: CAMPAIGN AUDITOR (Anomaly / suspicious engagement detection)
audit_features = ["median_views", "avg_eng_rate", "max_eng_rate", "view_volatility"]
iso = IsolationForest(contamination=0.05, random_state=42)
creator_stats["audit_flag"] = np.where(iso.fit_predict(creator_stats[audit_features].fillna(0)) == -1, "FLAGGED", "CLEAN")

# --- TEST IT ON A SAMPLE BRIEF ---
BRIEF = "portable mini blender hostel smoothie protein shake college student"
print(f"\n=== TOP 10 CREATORS FOR BRIEF: '{BRIEF}' ===")
top_creators = trend_scout(BRIEF, top_k=10)
print(
    top_creators[["creator_name", "tier", "followers", "relevance_score", "predicted_views", "audit_flag"]]
    .to_string(index=False)
)

# Save full scored table for your team's frontend/dashboard
creator_stats.drop(columns=["all_captions"]).to_csv("scored_creators.csv", index=False)
print("\nSaved full results -> scored_creators.csv")
