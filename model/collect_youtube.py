import pandas as pd
from googleapiclient.discovery import build

API_KEY = os.environ.get("YOUTUBE_API_KEY")
youtube = build("youtube", "v3", developerKey=API_KEY)

# Diverse search queries to hit all 5 follower bands + keep topics wide for Trend Scout
SEARCH_QUERIES = [
   # Hostel cooking & quick food
    "hostel cooking recipes india",
    "quick bachelor meals india",
    "college student easy breakfast",
    "high protein smoothie recipes",
    "budget meal prep students",
    "quick vegetarian recipes 5 min",
    "healthy snacks no cook",
    "dorm room cooking",
    # Fitness, calisthenics & home workouts (covers pull-up bars, bands, etc.)
    "home workout no equipment india",
    "calisthenics workout beginners india",
    "pull up bar home workout",
    "gym diet shake recipes",
    "hostel room workout routine",
    # Compact living, gadgets & student lifestyle
    "hostel room essentials india",
    "compact kitchen gadgets india",
    "morning routine college student india",
    "desk setup budget india",
    "mens grooming routine college india",
]

# Step 1: Collect unique channel IDs (~12 search calls out of 100/day quota)
channel_ids = set()
for q in SEARCH_QUERIES:
    res = youtube.search().list(
        part="snippet", q=q, type="video", maxResults=50, regionCode="IN"
    ).execute()
    for item in res.get("items", []):
        channel_ids.add(item["snippet"]["channelId"])

print(f"Found {len(channel_ids)} unique channels. Fetching channel stats...")

# Step 2: Get subscriber counts & uploads playlist IDs (batches of 50)
channels = []
channel_list = list(channel_ids)
for i in range(0, len(channel_list), 50):
    batch = channel_list[i:i+50]
    res = youtube.channels().list(
        part="snippet,statistics,contentDetails",
        id=",".join(batch)
    ).execute()
    for c in res.get("items", []):
        subs = int(c["statistics"].get("subscriberCount", 0))
        vids = int(c["statistics"].get("videoCount", 0))
        if vids >= 45:  # buffer so we easily get 40+ valid posts per creator
            channels.append({
                "creator_id": c["id"],
                "creator_name": c["snippet"]["title"],
                "followers": subs,
                "uploads_playlist": c["contentDetails"]["relatedPlaylists"]["uploads"]
            })

print(f"Keeping {len(channels)} channels with >= 45 videos. Pulling video histories...")

# Step 3: Pull up to 100 latest uploads per creator
rows = []
for ch in channels:
    try:
        res = youtube.playlistItems().list(
            part="contentDetails",
            playlistId=ch["uploads_playlist"],
            maxResults=50
        ).execute()
        vid_ids = [item["contentDetails"]["videoId"] for item in res.get("items", [])]

        # Grab a second page of 50 videos so history easily covers 12+ months
        if "nextPageToken" in res:
            res2 = youtube.playlistItems().list(
                part="contentDetails",
                playlistId=ch["uploads_playlist"],
                maxResults=50,
                pageToken=res["nextPageToken"]
            ).execute()
            vid_ids += [item["contentDetails"]["videoId"] for item in res2.get("items", [])]

        # Fetch full stats in batches of 50
        for i in range(0, len(vid_ids), 50):
            v_res = youtube.videos().list(
                part="snippet,statistics",
                id=",".join(vid_ids[i:i+50])
            ).execute()
            for v in v_res.get("items", []):
                stats = v.get("statistics", {})
                if "viewCount" in stats:
                    rows.append({
                        "creator_id": ch["creator_id"],
                        "creator_name": ch["creator_name"],
                        "followers": ch["followers"],
                        "video_id": v["id"],
                        "date": v["snippet"]["publishedAt"],
                        "caption": v["snippet"]["title"],
                        "views": int(stats["viewCount"]),
                        "likes": int(stats.get("likeCount", 0)),
                    })
    except Exception as e:
        print(f"Skipping {ch['creator_name']}: {e}")

df = pd.DataFrame(rows)
df.to_csv("youtube_blender_dataset.csv", index=False)
print(f"Saved {len(df)} posts across {df['creator_id'].nunique()} creators -> youtube_blender_dataset.csv")
