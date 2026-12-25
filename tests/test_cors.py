import unittest

from fastapi.testclient import TestClient

from backend.main import app


class TestCORSConfiguration(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_allowed_origin_preflight_post_with_authorization(self):
        res = self.client.options(
            "/api/analyze/image",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Authorization, Content-Type",
            },
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("access-control-allow-origin"), "http://localhost:3000")
        self.assertNotEqual(res.headers.get("access-control-allow-credentials"), "true")
        allow_methods = res.headers.get("access-control-allow-methods", "")
        self.assertIn("POST", allow_methods)
        allow_headers = res.headers.get("access-control-allow-headers", "").lower()
        self.assertIn("authorization", allow_headers)
        self.assertIn("content-type", allow_headers)

    def test_allowed_origin_get_request(self):
        res = self.client.get(
            "/health",
            headers={"Origin": "http://localhost:3000"},
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("access-control-allow-origin"), "http://localhost:3000")
        self.assertNotEqual(res.headers.get("access-control-allow-credentials"), "true")

    def test_disallowed_origin_rejected(self):
        preflight = self.client.options(
            "/api/analyze/image",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Authorization",
            },
        )
        self.assertEqual(preflight.status_code, 400)
        self.assertIsNone(preflight.headers.get("access-control-allow-origin"))

        get_res = self.client.get(
            "/health",
            headers={"Origin": "https://evil.example.com"},
        )
        self.assertEqual(get_res.status_code, 200)
        self.assertIsNone(get_res.headers.get("access-control-allow-origin"))

    def test_disallowed_http_method_rejected(self):
        res = self.client.options(
            "/api/investigations",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "DELETE",
            },
        )
        self.assertEqual(res.status_code, 400)


if __name__ == "__main__":
    unittest.main()
