# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""Local durable simulator store, with atomic decisions and append-only audit."""
import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from fastapi import HTTPException
import httpx
from .reverification import assess, require_current_active, require_denied

def now(): return datetime.now(timezone.utc).isoformat()
def uid(): return str(uuid.uuid4())
ADMIN_ID = '00000000-0000-4000-8000-000000000001'
USER_ID = '00000000-0000-4000-8000-000000000002'
BASE = {'request_rate': 75.0, 'latency_ms': 130.0, 'error_rate': 1.0, 'failed_logins': 2}

def metric(**overrides): return {'id': uid(), 'timestamp': now(), **BASE, **overrides}

class LocalStore:
    def __init__(self, path):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.lock = threading.RLock()
        self.db.execute('CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(kind,id))')
        if not self.all('metrics'):
            with self.lock, self.db:
                for i in range(60):
                    self.put('metrics', metric(timestamp=(datetime.now(timezone.utc)-timedelta(seconds=(59-i)*5)).isoformat(), request_rate=round(75+12*__import__('math').sin(i/4), 1), latency_ms=round(130+18*__import__('math').cos(i/5), 1)))
        for id_, role in [(ADMIN_ID,'admin'), (USER_ID,'user')]:
            if not self.get('profiles',id_):
                self.put('profiles', {'id':id_, 'auth_user_id':id_, 'name':f'Demo {role.title()}', 'email':f'{role}@demo.local', 'role':role})
        self.db.commit()
    def all(self, kind):
        with self.lock:
            return [json.loads(x[0]) for x in self.db.execute('SELECT payload FROM records WHERE kind=? ORDER BY rowid', (kind,))]
    def get(self, kind, id_):
        with self.lock:
            r=self.db.execute('SELECT payload FROM records WHERE kind=? AND id=?', (kind,id_)).fetchone()
            return json.loads(r[0]) if r else None
    def put(self, kind, obj):
        self.db.execute('INSERT INTO records(kind,id,payload) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET payload=excluded.payload', (kind,obj['id'],json.dumps(obj)))
        return obj
    def audit(self, actor, event, details):
        return self.put('audit_log', {'id':uid(), 'actor_id':actor, 'event_type':event, 'details':details, 'timestamp':now()})
    def profile(self, user, token=None): return self.get('profiles', user)
    def update_profile(self,user,name,token=None):
        with self.lock,self.db:
            p=self.profile(user); p['name']=name; return self.put('profiles',p)
    def list(self,kind,user,token=None):
        items=self.all(kind)
        if user['role']!='admin' and kind=='incidents': items=[x for x in items if x['owner_id']==user['id']]
        if kind=='notifications': items=[x for x in items if x['user_id']==user['id']]
        return items
    def simulate(self, incident, reading, user, token=None):
        with self.lock,self.db:
            self.db.execute('BEGIN IMMEDIATE')
            # A repeated click must not flood alerts; pending same scenario is reused.
            existing=next((i for i in self.all('incidents') if i['scenario']==incident['scenario'] and i['status']=='pending'),None)
            if existing: return existing
            self.put('incidents',incident); self.put('metrics',reading)
            self.audit(user['id'],'simulation.created',{'incident_id':incident['id'],'scenario':incident['scenario']})
            for recipient in {user['id'],incident['owner_id']}:
                self.put('notifications',{'id':uid(),'user_id':recipient,'incident_id':incident['id'],'title':incident['title'],'message':'Synthetic anomaly requires review.','timestamp':now(),'read':False})
            return incident
    def denied_snapshot(self, incident_id, token=None):
        with self.lock:
            incident = self.get('incidents', incident_id)
            require_denied(incident)
            denial = next((
                a for a in reversed(self.all('approvals'))
                if a['incident_id'] == incident_id and a['decision'] == 'denied'
            ), None)
            latest = self.db.execute(
                "SELECT payload FROM records WHERE kind='metrics' ORDER BY rowid DESC LIMIT 1"
            ).fetchone()
            return incident, denial, json.loads(latest[0]) if latest else None
    def request_approval(self, incident_id, body, detector, user, token=None):
        with self.lock, self.db:
            self.db.execute('BEGIN IMMEDIATE')
            snapshot = self.denied_snapshot(incident_id)
            review = assess(*snapshot, detector)
            require_current_active(review, body)
            incident = snapshot[0]
            if any(
                i['scenario'] == incident['scenario'] and i['status'] == 'pending'
                for i in self.all('incidents')
            ):
                raise HTTPException(409, 'A response is already pending for this scenario')
            approval = {
                'id': uid(), 'incident_id': incident_id, 'actor_id': user['id'],
                'timestamp': review['checked_at'], 'decision': 'pending', 'reason': None,
            }
            incident.update(status='pending', pending_approval_id=approval['id'])
            self.put('incidents', incident)
            self.put('approvals', approval)
            self.audit(user['id'], 'action.approval_requested', {
                'incident_id': incident_id, 'approval_id': approval['id'],
                'previous_denial_id': review['denial_id'], 'reading_id': review['reading']['id'],
                'checked_at': review['checked_at'], 'simulated': True,
            })
            return {'incident': incident, 'approval': approval}
    def decide(self, body,user,token=None):
        with self.lock,self.db:
            self.db.execute('BEGIN IMMEDIATE')
            incident=self.get('incidents',body.incident_id)
            if not incident: raise HTTPException(404,'Incident not found')
            if incident['status']!='pending': raise HTTPException(409,'This incident has already been reviewed')
            pending_id = incident.get('pending_approval_id')
            if pending_id != (str(body.approval_id) if body.approval_id else None):
                raise HTTPException(409, 'The approval request changed. Reopen the incident before deciding.')
            approval={'id':pending_id or uid(),'incident_id':incident['id'],'actor_id':user['id'],'timestamp':now(),'decision':body.decision,'reason':body.reason}
            incident['status']='resolved' if body.decision=='approved' else 'denied'
            incident.pop('pending_approval_id', None)
            self.put('incidents',incident); self.put('approvals',approval)
            self.audit(user['id'],'action.'+body.decision, {'incident_id':incident['id'],'approval_id':approval['id'],'reason':body.reason,'simulated':True})
            if body.decision=='approved': self.put('metrics',metric())
            return {'incident':incident,'approval':approval}
    def reset(self,user,token=None):
        with self.lock,self.db:
            self.db.execute('BEGIN IMMEDIATE')
            for i in self.all('incidents'):
                if i['status'] != 'pending':
                    continue
                pending_id = i.pop('pending_approval_id', None)
                if pending_id:
                    approval = self.get('approvals', pending_id)
                    approval.update(decision='cancelled', reason='Simulation reset', actor_id=user['id'], timestamp=now())
                    self.put('approvals', approval)
                i['status'] = 'resolved'
                self.put('incidents', i)
            self.put('metrics',metric()); self.audit(user['id'],'demo.reset',{'history_retained':True})
        return {'message':'Baseline restored. Incident and audit history retained.'}
    def read_notification(self,id_,user,token=None):
        with self.lock,self.db:
            item=self.get('notifications',id_)
            if not item or item['user_id']!=user['id']: raise HTTPException(404,'Notification not found')
            item['read']=True; return self.put('notifications',item)

class SupabaseStore:
    """Every call carries the user's JWT; RLS and RPC enforce authorization again."""
    def __init__(self,settings): self.settings=settings
    def request(self,method,path,token,body=None,params=None):
        try:
            r=httpx.request(method,self.settings.supabase_url+'/rest/v1/'+path,headers={'apikey':self.settings.supabase_key,'Authorization':'Bearer '+token,'Prefer':'return=representation'},json=body,params=params,timeout=10)
            if r.status_code>=400:
                code=r.json().get('code','')
                if code=='P0002': raise HTTPException(404,'Record not found')
                if code=='23505': raise HTTPException(409,'Incident already reviewed')
                if code=='P0003': raise HTTPException(409,'The incident or reading changed. Re-verify the incident before requesting approval.')
                raise HTTPException(403 if r.status_code in [401,403] else 503,'Database operation unavailable or denied')
            return r.json() if r.content else None
        except httpx.HTTPError: raise HTTPException(503,'Database unavailable; retry shortly')
    def profile(self,user,token):
        rows=self.request('GET','profiles',token,params={'auth_user_id':'eq.'+user,'select':'auth_user_id,name,role,created_at'})
        return {**rows[0],'id':rows[0]['auth_user_id']} if rows else None
    def update_profile(self,user,name,token):
        self.request('PATCH','profiles',token,{'name':name},{'auth_user_id':'eq.'+user}); return self.profile(user,token)
    def list(self,kind,user,token):
        params={'select':'*','order':'timestamp.desc','limit':'120' if kind=='metrics' else '500'}
        if kind=='incidents' and user['role']!='admin': params['owner_id']='eq.'+user['id']
        if kind=='notifications': params['user_id']='eq.'+user['id']
        return list(reversed(self.request('GET',kind,token,params=params)))
    def simulate(self,incident,reading,user,token): return self.request('POST','rpc/record_simulation',token,{'p_incident':incident,'p_metric':reading})
    def denied_snapshot(self, incident_id, token):
        incident = self.request('GET', 'incidents', token, params={'id': 'eq.' + incident_id})
        incident = incident[0] if incident else None
        require_denied(incident)
        denial = self.request('GET', 'approvals', token, params={
            'incident_id': 'eq.' + incident_id, 'decision': 'eq.denied', 'order': 'timestamp.desc,id.desc', 'limit': 1,
        })
        reading = self.request('GET', 'metrics', token, params={'order': 'timestamp.desc,id.desc', 'limit': 1})
        return incident, denial[0] if denial else None, reading[0] if reading else None
    def request_approval(self, incident_id, body, detector, user, token):
        review = assess(*self.denied_snapshot(incident_id, token), detector)
        require_current_active(review, body)
        return self.request('POST', 'rpc/request_incident_approval', token, {
            'p_incident_id': incident_id, 'p_denial_id': str(body.denial_id), 'p_reading_id': str(body.reading_id),
        })
    def decide(self, body, user, token):
        return self.request('POST', 'rpc/decide_incident', token, {
            'p_incident_id': body.incident_id, 'p_decision': body.decision,
            'p_reason': body.reason, 'p_approval_id': str(body.approval_id) if body.approval_id else None,
        })
    def reset(self,user,token): return self.request('POST','rpc/reset_demo',token,{})
    def read_notification(self,id_,user,token):
        rows=self.request('PATCH','notifications',token,{'read':True},{'id':'eq.'+id_,'user_id':'eq.'+user['id']})
        if not rows: raise HTTPException(404,'Notification not found')
        return rows[0]

