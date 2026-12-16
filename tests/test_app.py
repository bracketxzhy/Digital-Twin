import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

from backend.app.config import Settings, get_settings
from backend.app.main import app
from backend.app.storage import TwinStore, get_store


class AppTests(unittest.TestCase):
    def setUp(self):
        self.settings = Settings(_env_file=None, ai_provider='ChatGPT', ai_base_url='https://example.com', ai_model='test-model', ai_api_key='test-secret')
        store = TwinStore(':memory:')
        self.addCleanup(store.close)
        app.dependency_overrides[get_store] = lambda: store
        app.dependency_overrides[get_settings] = lambda: self.settings
        self.client = TestClient(app)
        self.addCleanup(app.dependency_overrides.clear)
        self.addCleanup(self.client.close)

    def test_health(self):
        self.assertEqual(self.client.get('/api/health').json(), {'status': 'ok'})

    def test_settings_read_environment_without_exposing_secret(self):
        with patch.dict('os.environ', {'AI_API_KEY': 'test-secret', 'AI_MODEL': 'test-model'}):
            settings = Settings(_env_file=None)
        self.assertEqual(settings.ai_api_key.get_secret_value(), 'test-secret')
        self.assertNotIn('test-secret', repr(settings))

    def test_chat_success_and_server_only_key(self):
        response = httpx.Response(200, json={'model': 'test-model', 'choices': [{'message': {'content': 'OK'}}]})
        with patch('backend.app.main.httpx.AsyncClient') as client_class:
            client_class.return_value.__aenter__.return_value.post = post = AsyncMock(return_value=response)
            result = self.client.post('/api/chat', json={'messages': [{'role': 'user', 'content': 'hello'}]})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), {'model': 'test-model', 'content': 'OK'})
        self.assertNotIn('test-secret', result.text)
        self.assertEqual(post.call_args.args[0], 'https://example.com/v1/chat/completions')
        self.assertEqual(post.call_args.kwargs['headers']['Authorization'], 'Bearer test-secret')

    def test_upstream_error_is_sanitized(self):
        response = httpx.Response(401, text='test-secret')
        with patch('backend.app.main.httpx.AsyncClient') as client_class:
            client_class.return_value.__aenter__.return_value.post = AsyncMock(return_value=response)
            result = self.client.post('/api/chat', json={'messages': [{'role': 'user', 'content': 'hello'}]})
        self.assertEqual(result.status_code, 502)
        self.assertNotIn('test-secret', result.text)

    def test_bad_configuration_and_request(self):
        self.settings.ai_base_url = 'http://example.com'
        self.assertEqual(self.client.post('/api/chat', json={'messages': [{'role': 'user', 'content': 'hello'}]}).status_code, 503)
        self.assertEqual(self.client.post('/api/chat', json={'messages': []}).status_code, 422)


if __name__ == '__main__':
    unittest.main()
