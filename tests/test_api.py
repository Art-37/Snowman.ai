import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import app, format_inr, llm_agent


class SpendItRightApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_format_inr_uses_indian_digit_groups(self) -> None:
        cases = {
            999: "₹999",
            1_000: "₹1,000",
            7_50_000: "₹7,50,000",
            1_00_00_000: "₹1,00,00,000",
        }
        for amount, expected in cases.items():
            with self.subTest(amount=amount):
                self.assertEqual(format_inr(amount), expected)

    def test_health_reports_status_and_gemini_configuration(self) -> None:
        cases = (
            ({}, False),
            ({"GEMINI_API_KEY": "test-key"}, True),
        )
        for environment, configured in cases:
            with self.subTest(environment=environment):
                with patch.dict(os.environ, environment, clear=True):
                    response = self.client.get("/api/health")

                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["status"], "ok")
                self.assertEqual(
                    response.json()["gemini_configured"],
                    configured,
                )

    def test_plan_respects_budget_and_creator_constraints(self) -> None:
        response = self.client.post(
            "/api/plan",
            json={"budget": 1_000_000, "brief": "Gaming headset launch"},
        )

        self.assertEqual(response.status_code, 200)
        plan = response.json()["plan"]
        self.assertLessEqual(plan["total_spent"], plan["budget"])
        self.assertEqual(plan["total_spent"] + plan["unspent"], plan["budget"])
        self.assertGreaterEqual(plan["creator_count"], 4)
        self.assertTrue(all(creator["posts"] <= 3 for creator in plan["creators"]))
        self.assertTrue(
            all(
                creator["cost_INR"] <= plan["budget"] * 0.35
                for creator in plan["creators"]
            )
        )
        self.assertLessEqual(
            sum(creator["followers"] >= 1_000_000 for creator in plan["creators"]),
            2,
        )
        self.assertTrue(
            all(creator["audit_flag"] == "CLEAN" for creator in plan["creators"])
        )

    def test_empty_brief_produces_a_valid_default_plan(self) -> None:
        response = self.client.post(
            "/api/plan",
            json={"budget": 1_000_000, "brief": "  "},
        )

        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(response.json()["plan"]["creator_count"], 4)

    def test_different_briefs_change_the_shortlist(self) -> None:
        with (
            patch("backend.main.llm_agent.build_plan", wraps=llm_agent.build_plan)
        ):
            gaming = self.client.post(
                "/api/plan",
                json={"budget": 1_000_000, "brief": "Gaming headset for students"},
            )
            skincare = self.client.post(
                "/api/plan",
                json={
                    "budget": 1_000_000,
                    "brief": "Daily sunscreen for skincare and outdoor life",
                },
            )

        self.assertEqual(gaming.status_code, 200)
        self.assertEqual(skincare.status_code, 200)
        gaming_ids = {
            creator["creator_id"] for creator in gaming.json()["plan"]["creators"]
        }
        skincare_ids = {
            creator["creator_id"] for creator in skincare.json()["plan"]["creators"]
        }
        self.assertNotEqual(gaming_ids, skincare_ids)

    def test_plan_rejects_budget_below_four_creator_minimum(self) -> None:
        response = self.client.post("/api/plan", json={"budget": 1_000})

        self.assertEqual(response.status_code, 422)
        self.assertIn("minimum of four creators", response.json()["detail"])

    def test_plan_rejects_zero_negative_and_missing_budget(self) -> None:
        for payload in (
            {"budget": 0},
            {"budget": -100},
            {},
        ):
            with self.subTest(payload=payload):
                response = self.client.post("/api/plan", json=payload)
                self.assertEqual(response.status_code, 422)

    def test_blank_command_question_is_rejected(self) -> None:
        response = self.client.post(
            "/api/command",
            json={"question": "   ", "budget": 1_000_000},
        )

        self.assertEqual(response.status_code, 422)
        self.assertIn("blank", response.json()["detail"].lower())

    def test_command_with_missing_gemini_key_returns_503(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            response = self.client.post(
                "/api/command",
                json={"question": "Why this plan?", "budget": 1_000_000},
            )

        self.assertEqual(response.status_code, 503)
        self.assertIn("GEMINI_API_KEY", response.json()["detail"])

    def test_malformed_gemini_budget_response_returns_502(self) -> None:
        with patch(
            "backend.main.llm_agent.detect_new_budget",
            side_effect=ValueError("Gemini returned an invalid budget response."),
        ):
            response = self.client.post(
                "/api/command",
                json={"question": "Change the budget", "budget": 1_000_000},
            )

        self.assertEqual(response.status_code, 502)
        self.assertIn("invalid budget", response.json()["detail"].lower())

    def test_budget_change_reoptimizes_and_skips_manager_answer(self) -> None:
        with (
            patch("backend.main.llm_agent.detect_new_budget", return_value=750_000),
            patch("backend.main.llm_agent.ask_manager") as ask_manager,
        ):
            response = self.client.post(
                "/api/command",
                json={
                    "question": "Cut the budget to 750000",
                    "budget": 1_000_000,
                    "brief": "Fitness gear",
                },
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["budget_changed"])
        self.assertEqual(body["plan"]["budget"], 750_000)
        self.assertIn("₹7,50,000", body["answer"])
        ask_manager.assert_not_called()

    def test_campaign_question_passes_context_to_manager(self) -> None:
        brief = "Fitness gear for students."
        with (
            patch("backend.main.llm_agent.detect_new_budget", return_value=None),
            patch(
                "backend.main.llm_agent.ask_manager",
                return_value="The selected creators are within the clean dataset.",
            ) as ask_manager,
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
        body = response.json()
        self.assertFalse(body["budget_changed"])
        self.assertEqual(ask_manager.call_args.args[4], brief)


if __name__ == "__main__":
    unittest.main()
