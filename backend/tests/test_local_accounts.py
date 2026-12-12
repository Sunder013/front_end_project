from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


ADMIN_PASSWORD = 'example-admin-password'
REGISTRATION = {'name': 'Mentor Demo', 'email': 'learner@example.test', 'password': 'example-user-password'}


def local_settings(tmp_path):
    settings = Settings()
    settings.demo = True
    settings.demo_quick_login = False
    settings.demo_admin_password = ADMIN_PASSWORD
    settings.database = str(tmp_path / 'workspace.sqlite')
    return settings


def bearer(response):
    return {'Authorization': 'Bearer ' + response.json()['access_token']}


def test_signup_login_persistence_and_admin_directory(tmp_path):
    settings = local_settings(tmp_path)
    with TestClient(create_app(settings)) as client:
        signup = client.post('/api/demo/register', json=REGISTRATION)
        assert signup.status_code == 201
        assert signup.json()['user']['role'] == 'user'
        assert client.get('/api/accounts', headers=bearer(signup)).status_code == 403
        duplicate = {**REGISTRATION, 'email': REGISTRATION['email'].upper()}
        assert client.post('/api/demo/register', json=duplicate).status_code == 409
        assert client.post('/api/demo/session', json={'role': 'admin'}).status_code == 404
        assert client.post('/api/demo/register', json={**REGISTRATION, 'role': 'admin'}).status_code == 422
        assert REGISTRATION['password'] not in str(client.get('/api/me', headers=bearer(signup)).json())
        assert REGISTRATION['password'].encode() not in (tmp_path / 'workspace.sqlite').read_bytes()

    with TestClient(create_app(settings)) as client:
        login = client.post('/api/demo/login', json={'email': REGISTRATION['email'], 'password': REGISTRATION['password']})
        assert login.status_code == 200
        assert login.json()['user']['id'] == signup.json()['user']['id']
        assert client.post('/api/demo/login', json={'email': REGISTRATION['email'], 'password': 'wrong'}).status_code == 401
        admin = client.post('/api/demo/login', json={'email': 'admin@demo.local', 'password': ADMIN_PASSWORD})
        assert admin.status_code == 200
        listing = client.get('/api/accounts', headers=bearer(admin)).json()['items']
        assert any(item['email'] == REGISTRATION['email'] and item['created_at'] for item in listing)
        incident = client.post('/api/simulate', json={'scenario': 'traffic_spike'}, headers=bearer(admin))
        assert incident.json()['owner_id'] == signup.json()['user']['id']
        assert client.get('/api/notifications', headers=bearer(login)).json()['items']


def test_cloud_does_not_expose_local_registration(tmp_path):
    settings = local_settings(tmp_path)
    settings.demo = False
    with TestClient(create_app(settings)) as client:
        assert client.post('/api/demo/register', json=REGISTRATION).status_code == 404
        assert client.post('/api/demo/login', json={'email': REGISTRATION['email'], 'password': REGISTRATION['password']}).status_code == 404
