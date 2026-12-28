import os
import unittest
from unittest.mock import patch

import pandas as pd
from fastapi.testclient import TestClient

from backend.main import app, llm_agent


class ApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_plan_endpoint_returns_a_budget_bounded_plan(self) -> None:
        response = self.client.post("/api/plan", json={"budget": 1_000_000})

        self.assertEqual(response.status_code, 200)
        plan = response.json()["plan"]
        self.assertLessEqual(plan["total_spent"], plan["budget"])
        self.assertEqual(
            plan["total_spent"] + plan["unspent"],
            plan["budget"],
        )
        self.assertTrue(
            all(creator["cost_INR"] <= plan["budget"] * 0.35
                for creator in plan["creators"])
        )
        self.assertGreaterEqual(plan["creator_count"], 4)
        self.assertTrue(all(creator["posts"] <= 3 for creator in plan["creators"]))
        self.assertLessEqual(
            sum(creator["followers"] >= 1_000_000 for creator in plan["creators"]),
            2,
        )
        self.assertTrue(all(creator["audit_flag"] == "CLEAN" for creator in plan["creators"]))
        self.assertTrue(all("creator_id" in creator for creator in plan["creators"]))
        self.assertGreater(plan["rejected_creator_count"], 0)
        self.assertLessEqual(len(plan["rejected_creators"]), 5)

    def test_plan_passes_brief_to_dynamic_scoring(self) -> None:
        brief = "Gaming headset launch for students"
        with patch(
            "backend.main.llm_agent.build_campaign",
            wraps=llm_agent.build_campaign,
        ) as build_campaign:
            response = self.client.post(
                "/api/plan",
                json={"budget": 1_000_000, "brief": brief},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(build_campaign.call_args.args, (1_000_000, brief))

    def test_plan_returns_historical_performance_ranges(self) -> None:
        response = self.client.post(
            "/api/plan",
            json={
                "budget": 1_000_000,
                "brief": "Fitness equipment for beginner home workouts",
            },
        )

        self.assertEqual(response.status_code, 200)
        plan = response.json()["plan"]
        intel_model = plan["workflow"]["intel_model"]
        self.assertEqual(
            intel_model["target"],
            "log((post_views + 1) / (usual_views + 1))",
        )
        self.assertFalse(intel_model["follower_count_used_as_model_input"])
        self.assertGreater(intel_model["training_sample_count"], 0)
        for creator in plan["creators"]:
            self.assertLessEqual(
                creator["prediction_low_views_per_post"],
                creator["predicted_views_per_post"],
            )
            self.assertLessEqual(
                creator["predicted_views_per_post"],
                creator["prediction_high_views_per_post"],
            )
            self.assertEqual(
                creator["predicted_views_total"],
                creator["predicted_views_per_post"] * creator["posts"],
            )
            self.assertEqual(
                creator["prediction_low_views_total"],
                creator["prediction_low_views_per_post"] * creator["posts"],
            )
            self.assertEqual(
                creator["prediction_high_views_total"],
                creator["prediction_high_views_per_post"] * creator["posts"],
            )

    def test_intel_history_features_exclude_the_target_post(self) -> None:
        dates = list(pd.date_range("2026-01-01", periods=10, freq="D", tz="UTC"))
        history = pd.DataFrame({
            "date": dates + [pd.Timestamp("2026-01-20", tz="UTC")],
            "views": list(range(1, 11)) + [1_000_000],
            "likes": [1] * 11,
            "caption": ["old caption"] * 10 + ["target caption must be excluded"],
        })

        features = llm_agent._history_features(
            history,
            pd.Timestamp("2026-01-20", tz="UTC"),
        )

        self.assertIsNotNone(features)
        self.assertEqual(features["usual_views"], 5.5)
        self.assertEqual(features["history_caption_mean_words"], 2.0)

    def test_plan_includes_brief_matched_trend_forecast(self) -> None:
        response = self.client.post(
            "/api/plan",
            json={
                "budget": 1_000_000,
                "brief": "Affordable gym gear for beginner workouts",
            },
        )

        self.assertEqual(response.status_code, 200)
        trend = response.json()["plan"]["trend_scout"]
        self.assertRegex(trend["data_through"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertTrue(trend["brief_matched_topics"])
        self.assertTrue(trend["topics"])
        workflow = response.json()["plan"]["workflow"]
        self.assertEqual(workflow["trend_scout"], trend)
        self.assertGreater(workflow["shortlisted_count"], 0)
        self.assertEqual(
            workflow["intel_scored_count"],
            workflow["auditor_scored_count"],
        )
        for topic in trend["topics"]:
            self.assertGreaterEqual(topic["previous_4w_posts"], 0)
            self.assertGreaterEqual(topic["recent_4w_posts"], 0)
            self.assertGreaterEqual(topic["forecast_next_4w_posts"], 0)
            self.assertIn(topic["direction"], {"rising", "cooling", "steady"})

    def test_auditor_returns_reasoned_decisions_for_shortlisted_creators(self) -> None:
        response = self.client.post(
            "/api/plan",
            json={
                "budget": 1_000_000,
                "brief": "Affordable gym gear for beginner workouts",
            },
        )

        self.assertEqual(response.status_code, 200)
        plan = response.json()["plan"]
        decisions = plan["auditor_decisions"]
        self.assertGreater(len(decisions), plan["creator_count"])
        self.assertTrue(plan["top_rejected_contenders"])
        self.assertTrue(
            all(
                decision["status"] == "REJECTED" and decision["reason"]
                for decision in plan["top_rejected_contenders"]
            )
        )
        self.assertTrue(
            all(
                "trend_score" in decision
                and "intel_score" in decision
                and "auditor_score" in decision
                for decision in decisions
            )
        )
        self.assertEqual(
            [decision["rank"] for decision in decisions],
            list(range(1, len(decisions) + 1)),
        )
        self.assertTrue(
            all(creator["allocation_reason"] for creator in plan["creators"])
        )

    def test_different_briefs_can_change_the_recommended_shortlist(self) -> None:
        sunscreen = self.client.post(
            "/api/plan",
            json={
                "budget": 1_000_000,
                "brief": "Daily sunscreen for skincare and outdoor life",
            },
        )
        gaming = self.client.post(
            "/api/plan",
            json={
                "budget": 1_000_000,
                "brief": "Launch a gaming headset for students and technology reviews",
            },
        )

        self.assertEqual(sunscreen.status_code, 200)
        self.assertEqual(gaming.status_code, 200)
        sunscreen_ids = {
            creator["creator_id"] for creator in sunscreen.json()["plan"]["creators"]
        }
        gaming_ids = {
            creator["creator_id"] for creator in gaming.json()["plan"]["creators"]
        }
        self.assertNotEqual(sunscreen_ids, gaming_ids)

    def test_trend_scout_changes_topics_for_different_briefs(self) -> None:
        fitness = llm_agent.trend_scout("beginner fitness gym workouts")
        cooking = llm_agent.trend_scout("vegan cooking recipes")

        fitness_topics = {topic["topic"] for topic in fitness["topics"]}
        cooking_topics = {topic["topic"] for topic in cooking["topics"]}
        self.assertTrue(fitness["brief_matched_topics"])
        self.assertTrue(cooking["brief_matched_topics"])
        self.assertNotEqual(fitness_topics, cooking_topics)

    def test_plan_rejects_budgets_that_cannot_fund_four_creators(self) -> None:
        response = self.client.post("/api/plan", json={"budget": 1_000})

        self.assertEqual(response.status_code, 422)
        self.assertIn("minimum of four creators", response.json()["detail"])

    def test_command_returns_reoptimized_budget_and_answer(self) -> None:
        with (
            patch("backend.main.llm_agent.detect_new_budget", return_value=750_000),
            patch("backend.main.llm_agent.ask_manager") as answer_manager,
        ):
            response = self.client.post(
                "/api/command",
                json={
                    "question": "Cut the budget",
                    "budget": 1_000_000,
                    "brief": "Fitness gear for students.",
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertIn("Budget updated to ₹7,50,000.", response.json()["answer"])
        self.assertIn("refreshed shortlist is displayed below", response.json()["answer"])
        self.assertTrue(response.json()["budget_changed"])
        self.assertEqual(response.json()["plan"]["budget"], 750_000)
        answer_manager.assert_not_called()

    def test_campaign_question_passes_brief_to_gemini(self) -> None:
        brief = "Fitness gear for students."
        with (
            patch("backend.main.llm_agent.detect_new_budget", return_value=None),
            patch(
                "backend.main.llm_agent.ask_manager",
                return_value="The selected creators have clean dataset audit flags.",
            ) as answer_manager,
        ):
            response = self.client.post(
                "/api/command",
                json={
                    "question": "Why these creators?",
                    "budget": 1_000_000,
                    "brief": brief,
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["budget_changed"])
        self.assertEqual(
            answer_manager.call_args.args[4],
            brief,
        )

    def test_command_reports_missing_gemini_key(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            response = self.client.post(
                "/api/command",
                json={"question": "Why this plan?", "budget": 1_000_000},
            )

        self.assertEqual(response.status_code, 503)
        self.assertIn("GEMINI_API_KEY", response.json()["detail"])

    def test_plan_rejects_non_positive_budgets(self) -> None:
        response = self.client.post("/api/plan", json={"budget": 0})

        self.assertEqual(response.status_code, 422)


if __name__ == "__main__":
    unittest.main()
