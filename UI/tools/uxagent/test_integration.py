import os
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from codex_provider import CallBudgetExceeded, CodexProvider, json_object
from run import prepare_parser, same_origin


class IntegrationTests(unittest.TestCase):
    def test_plain_and_fenced_json_are_parsed(self):
        self.assertEqual(
            json_object('```json\n{"actions": []}\n```'), '{"actions": []}'
        )
        with self.assertRaises(ValueError):
            json_object("The request failed")

    def test_only_owned_origin_is_accepted(self):
        self.assertTrue(same_origin("http://127.0.0.1:3115/planning?date=2026-11-20"))
        for url in [
            "https://www.navortal.com.tr",
            "http://127.0.0.1:3100",
            "http://127.0.0.1:3115@evil.test",
            "https://127.0.0.1:3115",
        ]:
            self.assertFalse(same_origin(url))

    def test_unreviewed_parser_revision_is_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "parser changed"):
            prepare_parser("different upstream parser")

    def test_call_limit_stops_before_starting_codex(self):
        provider = object.__new__(CodexProvider)
        provider.calls = provider.max_calls = 2
        with patch("codex_provider.subprocess.run") as run:
            with self.assertRaises(CallBudgetExceeded):
                provider._complete([], True)
            run.assert_not_called()

    def test_api_key_sign_in_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            with (
                patch("codex_provider.shutil.which", return_value="/fake/codex"),
                patch(
                    "codex_provider.subprocess.run",
                    return_value=types.SimpleNamespace(
                        returncode=0, stdout="Logged in using an API key", stderr=""
                    ),
                ),
                self.assertRaisesRegex(RuntimeError, "ChatGPT"),
            ):
                CodexProvider(Path(directory), Path(directory))
            self.assertEqual(list(Path(directory).iterdir()), [])

    def test_ambient_api_key_cannot_be_forwarded(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory)
            (output / "provider").mkdir()
            (output / "codex-work").mkdir()
            provider = object.__new__(CodexProvider)
            provider.calls, provider.max_calls = 0, 2
            provider.executable, provider.output = "/fake/codex", output

            def complete(command, **kwargs):
                self.assertNotIn("OPENAI_API_KEY", kwargs["env"])
                self.assertNotIn("OPENAI_BASE_URL", kwargs["env"])
                self.assertIn("--ignore-user-config", command)
                self.assertIn("read-only", command)
                Path(command[command.index("--output-last-message") + 1]).write_text(
                    '{"ready":true}'
                )
                return types.SimpleNamespace(returncode=0)

            with (
                patch.dict(
                    os.environ,
                    {
                        "OPENAI_API_KEY": "unit-test-placeholder",
                        "OPENAI_BASE_URL": "http://invalid.test",
                    },
                ),
                patch("codex_provider.subprocess.run", side_effect=complete),
            ):
                self.assertEqual(provider._complete([], True), '{"ready": true}')


if __name__ == "__main__":
    unittest.main()
