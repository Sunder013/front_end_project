"""Production JWT verification and DB-owned role regression tests; network mocked."""
import time
from types import SimpleNamespace
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from app.main import create_app
from app.config import Settings
from app import auth

@pytest.fixture
def production(monkeypatch):
    settings=Settings(); settings.demo=False; settings.supabase_url='https://project.supabase.co';settings.supabase_key='public-test-key'
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
    class Store:
        def profile(self,sub,token): return {'id':sub,'name':'Verified User','role':'user'}
    class FakeAuth:
        confirmed=True
        async def __aenter__(self): return self
        async def __aexit__(self,*args): pass
        async def get(self,*args,**kwargs): return SimpleNamespace(status_code=200,json=lambda:{'id':'verified-user','email':'user@example.com','email_confirmed_at':'2026-01-01' if self.confirmed else None})
    monkeypatch.setattr(auth.httpx,'AsyncClient',lambda **kwargs:FakeAuth())
    with TestClient(create_app(settings)) as c:
        c.app.state.jwks=SimpleNamespace(get_signing_key_from_jwt=lambda token:SimpleNamespace(key=key.public_key()))
        c.app.state.store=Store()
        def token(**overrides):
            return jwt.encode({'sub':'verified-user','iat':time.time(),'exp':time.time()+300,'aud':'authenticated','iss':settings.supabase_url+'/auth/v1','user_metadata':{'role':'admin'},**overrides},key,algorithm='RS256')
        yield c, token, FakeAuth

def test_database_role_overrides_editable_metadata(production):
    client,token,_=production
    headers={'Authorization':'Bearer '+token()}
    assert client.get('/api/me',headers=headers).json()['role']=='user'
    assert client.get('/api/audit',headers=headers).status_code==403

def test_invalid_jwt_claims_rejected(production):
    client,token,_=production
    for overrides in [{'aud':'wrong'},{'iss':'https://evil.example'},{'exp':time.time()-60}]:
        assert client.get('/api/me',headers={'Authorization':'Bearer '+token(**overrides)}).status_code==401

def test_unconfirmed_account_rejected(production):
    client,token,FakeAuth=production
    FakeAuth.confirmed=False
    assert client.get('/api/me',headers={'Authorization':'Bearer '+token()}).status_code==403

def test_tampered_signature_rejected(production):
    client, token, _ = production
    parts = token().split('.')
    parts[2] = ('A' if parts[2][0] != 'A' else 'B') + parts[2][1:]
    assert client.get('/api/me', headers={'Authorization': 'Bearer ' + '.'.join(parts)}).status_code == 401

def test_signing_key_network_failure_is_retryable(production):
    client, token, _ = production
    def unavailable(value):
        raise jwt.PyJWKClientConnectionError('Provider unavailable')
    client.app.state.jwks = SimpleNamespace(get_signing_key_from_jwt=unavailable)
    response = client.get('/api/me', headers={'Authorization': 'Bearer ' + token()})
    assert response.status_code == 503
    assert 'retry' in response.json()['detail']

def test_profile_update_preserves_verified_email(production):
    client, token, _ = production
    client.app.state.store.update_profile = lambda user, name, auth_token: {'id': user, 'name': name, 'role': 'user'}
    response = client.patch('/api/me', json={'name': 'Updated Name'}, headers={'Authorization': 'Bearer ' + token()})
    assert response.status_code == 200
    assert response.json()['email'] == 'user@example.com'
    assert response.json()['name'] == 'Updated Name'


def test_hosted_readiness_reports_missing_configuration():
    settings = Settings()
    settings.demo = False
    settings.supabase_url = ''
    settings.supabase_key = ''
    with TestClient(create_app(settings)) as client:
        assert client.get('/api/health').json()['configured'] is False
        assert client.get('/api/ready').status_code == 503


def test_hosted_readiness_accepts_configured_api(production):
    client, _, _ = production
    assert client.get('/api/ready').json() == {'status': 'ready'}
