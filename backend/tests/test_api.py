"""API regression tests run with pytest after installing requirements."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from app.config import Settings
from app.main import create_app
from app.store import USER_ID, metric

@pytest.fixture
def client(tmp_path):
    settings=Settings(); settings.demo=True; settings.demo_quick_login=True; settings.database=str(tmp_path/'test.sqlite')
    with TestClient(create_app(settings)) as c: yield c

def login(client,role='admin'):
    response=client.post('/api/demo/session',json={'role':role})
    assert response.status_code==200
    return {'Authorization':'Bearer '+response.json()['access_token']}

def test_authentication_and_role_denial(client):
    assert client.get('/api/metrics').status_code==401
    assert client.get('/api/me',headers={'Authorization':'Bearer garbage'}).status_code==401
    h=login(client,'user')
    for path,body in [('/api/simulate',{'scenario':'traffic_spike'}),('/api/demo/reset',{}),('/api/actions',{'incident_id':'00000000-0000-4000-8000-000000000000','decision':'approved','reason':'test'})]:
        assert client.post(path,json=body,headers=h).status_code==403
    assert client.get('/api/audit',headers=h).status_code==403
    assert client.patch('/api/me',json={'name':'Attacker','role':'admin'},headers=h).status_code==422
    assert client.get('/api/me',headers=h).json()['role']=='user'

def test_workflow_dedup_atomic_decision_audit_and_persistence(client):
    h=login(client)
    first=client.post('/api/simulate',json={'scenario':'traffic_spike'},headers=h)
    assert first.status_code==200
    incident=first.json(); assert incident['prediction']['prediction']=='anomaly'
    assert client.post('/api/simulate',json={'scenario':'traffic_spike'},headers=h).json()['id']==incident['id']
    body={'incident_id':incident['id'],'decision':'approved','reason':'Reviewed synthetic scenario'}
    approved=client.post('/api/actions',json=body,headers=h)
    assert approved.status_code==200
    assert approved.json()['incident']['status']=='resolved'
    assert client.post('/api/actions',json=body,headers=h).status_code==409
    audit=client.get('/api/audit',headers=h).json()['items']
    assert any(a['actor_id']==client.get('/api/me',headers=h).json()['id'] and a['event_type']=='action.approved' for a in audit)
    assert client.get('/api/metrics',headers=h).json()['current']['request_rate']==75
    assert client.post('/api/demo/reset',headers=h).status_code==200
    assert len(client.get('/api/incidents',headers=h).json()['items'])==1


def deny_spike(client, admin):
    incident = client.post('/api/simulate', json={'scenario': 'traffic_spike'}, headers=admin).json()
    denied = client.post('/api/actions', json={
        'incident_id': incident['id'], 'decision': 'denied', 'reason': 'Original denial',
    }, headers=admin)
    assert denied.status_code == 200
    return denied.json(), f"/api/incidents/{incident['id']}"


def test_denied_response_retry_preserves_history_and_deduplicates_concurrent_requests(client):
    admin = login(client)
    user = login(client, 'user')
    denied, path = deny_spike(client, admin)
    original = denied['approval']
    review = client.get(path + '/reverify', headers=admin).json()
    assert review['status'] == 'active' and review['reading']['request_rate'] == 920
    assert review['denial_id'] == original['id']
    assert review['checked_at'] >= review['reading']['timestamp']
    body = {'reading_id': review['reading']['id'], 'denial_id': review['denial_id']}
    request_path = path + '/request-approval'
    assert client.get(path + '/reverify', headers=user).status_code == 403
    assert client.post(request_path, json=body, headers=user).status_code == 403

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: client.post(request_path, json=body, headers=admin), range(2)))
    assert sorted(response.status_code for response in responses) == [201, 409]
    retried = next(response.json() for response in responses if response.status_code == 201)
    incident_id = denied['incident']['id']
    approval_id = retried['approval']['id']
    assert approval_id != original['id'] and retried['incident']['id'] == incident_id
    assert retried['approval']['decision'] == 'pending'
    assert client.get('/api/metrics', headers=admin).json()['current']['request_rate'] == 920

    decision = {'incident_id': incident_id, 'decision': 'approved', 'reason': 'New decision'}
    assert client.post('/api/actions', json=decision, headers=admin).status_code == 409
    approved = client.post('/api/actions', json={**decision, 'approval_id': approval_id}, headers=admin)
    assert approved.status_code == 200
    assert approved.json()['approval']['id'] == approval_id
    assert client.get('/api/metrics', headers=admin).json()['current']['request_rate'] == 75
    approvals = client.app.state.store.all('approvals')
    assert approvals == [original, approved.json()['approval']]
    audit = client.get('/api/audit', headers=admin).json()['items']
    requests = [item for item in audit if item['event_type'] == 'action.approval_requested']
    assert len(requests) == 1
    assert requests[0]['details']['previous_denial_id'] == original['id']


@pytest.mark.parametrize('latest, expected', [
    ('baseline', 'normal'), ('other_scenario', 'normal'),
    ('stale', 'unavailable'), ('missing', 'unavailable'),
])
def test_retry_requires_fresh_relevant_metrics(client, latest, expected):
    admin = login(client)
    _, path = deny_spike(client, admin)
    old_review = client.get(path + '/reverify', headers=admin).json()
    if latest == 'baseline':
        assert client.post('/api/demo/reset', headers=admin).status_code == 200
    elif latest == 'other_scenario':
        assert client.post('/api/simulate', json={'scenario': 'failed_logins'}, headers=admin).status_code == 200
    else:
        store = client.app.state.store
        with store.lock, store.db:
            store.db.execute("DELETE FROM records WHERE kind = 'metrics'")
            if latest == 'stale':
                timestamp = (datetime.now(timezone.utc) - timedelta(minutes=6)).isoformat()
                store.put('metrics', metric(timestamp=timestamp, request_rate=920))
    result = client.get(path + '/reverify', headers=admin).json()
    assert result['status'] == expected
    assert (result['reading'] is None) == (latest == 'missing')
    assert client.post(path + '/request-approval', json={
        'reading_id': old_review['reading']['id'], 'denial_id': old_review['denial_id'],
    }, headers=admin).status_code == 409

def test_user_isolation_and_notifications(client):
    admin=login(client); user=login(client,'user')
    incident=client.post('/api/simulate',json={'scenario':'failed_logins'},headers=admin).json()
    assert incident['prediction']['failed_login_rule_triggered'] is True
    assert client.get('/api/incidents',headers=user).json()['items'][0]['owner_id']==USER_ID
    own=client.get('/api/notifications',headers=user).json()['items'][0]
    other=client.get('/api/notifications',headers=admin).json()['items'][0]
    assert client.patch('/api/notifications/'+other['id'],headers=user).status_code==404
    assert client.patch('/api/notifications/'+own['id'],headers=user).json()['read'] is True
    store=client.app.state.store
    with store.lock,store.db:
        unrelated={**incident,'id':'11111111-1111-4111-8111-111111111111','owner_id':'22222222-2222-4222-8222-222222222222'}
        store.put('incidents',unrelated)
    assert len(client.get('/api/incidents',headers=user).json()['items'])==1

def test_input_validation(client):
    h=login(client)
    assert client.post('/api/predict',json={'request_rate':-1,'latency_ms':130,'error_rate':1,'failed_logins':2},headers=h).status_code==422
    assert client.post('/api/predict',json={'request_rate':75,'latency_ms':130,'error_rate':101,'failed_logins':2},headers=h).status_code==422
    assert client.post('/api/simulate',json={'scenario':'real_attack'},headers=h).status_code==422
    assert client.post('/api/demo/session',json={'role':'superadmin'}).status_code==422

def test_model_predictions_and_held_out_scope(client):
    h=login(client)
    normal={'request_rate':75,'latency_ms':130,'error_rate':1,'failed_logins':2}
    assert client.post('/api/predict',json=normal,headers=h).json()['prediction']=='normal'
    for override in [{'request_rate':920},{'latency_ms':1850,'error_rate':31},{'failed_logins':110}]:
        r=client.post('/api/predict',json={**normal,**override},headers=h).json()
        assert r['prediction']=='anomaly'
        assert 'not proof' in r['disclaimer']
    info=client.get('/api/model',headers=h).json()
    assert info['validation']['samples']==950
    assert 0<=info['validation']['precision']<=1
    assert sum(map(sum,info['validation']['confusion_matrix']))==950

def test_untrusted_origin_denied(client):
    assert client.post('/api/demo/session',json={'role':'admin'},headers={'Origin':'https://evil.example'}).status_code==403

def test_production_no_demo_and_fail_closed(tmp_path):
    settings=Settings();settings.demo=False;settings.supabase_url='';settings.supabase_key=''
    with TestClient(create_app(settings)) as c:
        assert c.post('/api/demo/session',json={'role':'admin'}).status_code==404
        assert c.get('/api/metrics',headers={'Authorization':'Bearer fake'}).status_code==503

def test_expired_and_forged_demo_tokens(client):
    import jwt
    import time
    secret=client.app.state.settings.demo_secret
    token=jwt.encode({'sub':USER_ID,'iss':'sentriova-local','aud':'sentriova-demo','iat':time.time()-7200,'exp':time.time()-10},secret,algorithm='HS256')
    assert client.get('/api/me',headers={'Authorization':'Bearer '+token}).status_code==401
    token=jwt.encode({'sub':USER_ID,'iss':'sentriova-local','aud':'sentriova-demo','iat':time.time(),'exp':time.time()+100},'wrong-secret-long-enough-for-hmac-sha256',algorithm='HS256')
    assert client.get('/api/me',headers={'Authorization':'Bearer '+token}).status_code==401
