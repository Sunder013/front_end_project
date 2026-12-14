# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""Sentriova AI API. Start with uvicorn app.main:app --host 127.0.0.1."""
from contextlib import asynccontextmanager
from datetime import datetime, timezone, timedelta
from collections import defaultdict, deque
from pathlib import Path
import ipaddress
import time
from uuid import UUID
import jwt
from fastapi import FastAPI, Depends, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.responses import FileResponse, JSONResponse
from .config import Settings
from .ml import Detector
from .store import LocalStore, SupabaseStore, ADMIN_ID, USER_ID, metric, now, uid
from .auth import identity, administrator
from .local_accounts import LocalAccounts
from .schemas import Metrics, Scenario, Decision, DemoSession, ProfileUpdate, LocalLogin, LocalRegistration, ApprovalRetry
from .reverification import assess


def create_app(settings=None):
    settings=settings or Settings()
    configured = settings.demo or bool(settings.supabase_url and settings.supabase_key)
    @asynccontextmanager
    async def lifespan(app):
        app.state.detector=Detector()
        app.state.store=LocalStore(settings.database) if settings.demo else SupabaseStore(settings)
        try:
            if settings.demo:
                app.state.accounts = LocalAccounts(
                    app.state.store, Path(settings.database).with_name('admin-login.txt'),
                    settings.demo_admin_password,
                )
            app.state.jwks=jwt.PyJWKClient(settings.supabase_url+'/auth/v1/.well-known/jwks.json',cache_keys=True, lifespan=300,timeout=5) if settings.supabase_url else None
            yield
        finally:
            if settings.demo:
                app.state.store.db.close()
    app=FastAPI(title='Sentriova AI',version='1.0.0',lifespan=lifespan)
    app.state.settings=settings
    @app.exception_handler(RequestValidationError)
    async def validation_error(request, error):
        if request.url.path in ('/api/demo/register', '/api/demo/login'):
            return JSONResponse({'detail': 'Check the name, email and password fields. New passwords need at least 8 characters.'}, status_code=422)
        return await request_validation_exception_handler(request, error)
    app.add_middleware(CORSMiddleware,allow_origins=settings.origins,allow_methods=['GET','POST','PATCH'],allow_headers=['Authorization','Content-Type'])
    if settings.demo:
        app.add_middleware(TrustedHostMiddleware,allowed_hosts=['localhost','127.0.0.1','[::1]','testserver'])
    windows=defaultdict(deque)
    @app.middleware('http')
    async def headers(request,call_next):
        # Explicit simulator isolation; forwarded headers never grant loopback access.
        if settings.demo:
            host=request.client.host if request.client else ''
            try: local=ipaddress.ip_address(host).is_loopback
            except ValueError: local=host=='testclient'
            if not local:
                from starlette.responses import JSONResponse
                return JSONResponse({'detail':'Demo mode is available on loopback only'},status_code=403)
        if request.method in ['POST','PATCH']:
            origin=request.headers.get('origin')
            if origin and origin not in settings.origins:
                from starlette.responses import JSONResponse
                return JSONResponse({'detail':'Untrusted request origin'},status_code=403)
            key=(request.client.host if request.client else '',request.url.path)
            window=windows[key]; current=time.monotonic()
            while window and current-window[0]>60: window.popleft()
            if len(window)>=30:
                from starlette.responses import JSONResponse
                return JSONResponse({'detail':'Too many requests; retry in one minute'},status_code=429,headers={'Retry-After':'60'})
            window.append(current)
        response=await call_next(request)
        response.headers['X-Content-Type-Options']='nosniff'
        response.headers['Cache-Control']='no-store'
        response.headers['Referrer-Policy']='no-referrer'
        return response
    @app.get('/api/health')
    def health(): return {'status':'ok','mode':'demo' if settings.demo else 'supabase','configured':configured,'quick_login':settings.demo and settings.demo_quick_login,'model':'IsolationForest'}
    @app.get('/api/ready')
    def ready():
        if not configured:
            raise HTTPException(503, 'Cloud authentication configuration is missing')
        return {'status': 'ready'}
    def local_session(profile):
        issued = datetime.now(timezone.utc)
        token = jwt.encode({'sub':profile['id'],'aud':'sentriova-demo','iss':'sentriova-local',
                            'iat':issued,'exp':issued+timedelta(hours=2)},
                           settings.demo_secret,algorithm='HS256')
        return {'access_token':token,'token_type':'bearer','expires_in':7200,'user':profile}
    @app.post('/api/demo/session')
    def session(body:DemoSession,request:Request):
        if not settings.demo or not settings.demo_quick_login:
            raise HTTPException(404,'Quick demo sign-in is disabled')
        subject=ADMIN_ID if body.role=='admin' else USER_ID
        return local_session(request.app.state.store.profile(subject))
    @app.post('/api/demo/register', status_code=201)
    def local_register(body: LocalRegistration, request: Request):
        if not settings.demo: raise HTTPException(404, 'Local registration is disabled')
        profile = request.app.state.accounts.register(body.name, body.email, body.password)
        return local_session(profile)
    @app.post('/api/demo/login')
    def local_login(body: LocalLogin, request: Request):
        if not settings.demo: raise HTTPException(404, 'Local sign-in is disabled')
        return local_session(request.app.state.accounts.authenticate(body.email, body.password))
    @app.get('/api/accounts')
    def registered_accounts(request: Request, user=Depends(administrator)):
        if not settings.demo: raise HTTPException(404, 'Local account directory is disabled')
        return {'items': request.app.state.accounts.list_accounts()}
    @app.get('/api/me')
    def me(user=Depends(identity)): return user
    @app.patch('/api/me')
    def update_me(body:ProfileUpdate,request:Request,user=Depends(identity)):
        updated = request.app.state.store.update_profile(user['id'],body.name,request.state.token)
        return {**updated, 'email': user.get('email', '')}
    @app.get('/api/metrics')
    def metrics(request:Request,user=Depends(identity)):
        items=request.app.state.store.list('metrics',user,request.state.token)[-120:]
        if not items: items=[metric()]
        return {'items':items,'current':items[-1],'mode':'synthetic'}
    @app.get('/api/incidents')
    def incidents(request:Request,user=Depends(identity)):
        return {'items':list(reversed(request.app.state.store.list('incidents',user,request.state.token)))}
    @app.get('/api/incidents/{incident_id}/reverify')
    def reverify(incident_id: UUID, request: Request, user=Depends(administrator)):
        snapshot = request.app.state.store.denied_snapshot(str(incident_id), request.state.token)
        return assess(*snapshot, request.app.state.detector)
    @app.post('/api/incidents/{incident_id}/request-approval', status_code=201)
    def request_approval(incident_id: UUID, body: ApprovalRetry, request: Request, user=Depends(administrator)):
        return request.app.state.store.request_approval(
            str(incident_id), body, request.app.state.detector, user, request.state.token,
        )
    @app.get('/api/audit')
    def audit(request:Request,user=Depends(administrator)):
        return {'items':list(reversed(request.app.state.store.list('audit_log',user,request.state.token)))}
    @app.get('/api/model')
    def model(request:Request,user=Depends(identity)): return request.app.state.detector.info()
    @app.post('/api/predict')
    def predict(body:Metrics,request:Request,user=Depends(identity)): return request.app.state.detector.predict(body.model_dump())
    @app.post('/api/simulate')
    def simulate(body:Scenario,request:Request,user=Depends(administrator)):
        readings={'traffic_spike':{'request_rate':920},'slow_endpoint':{'latency_ms':1850,'error_rate':31},'failed_logins':{'failed_logins':110}}
        titles={'traffic_spike':'Unusual traffic surge','slow_endpoint':'Endpoint latency degradation','failed_logins':'Repeated failed sign-ins'}
        reading=metric(**readings[body.scenario]); prediction=request.app.state.detector.predict(reading)
        owner = USER_ID if settings.demo else (settings.demo_assignee_id or user['id'])
        if settings.demo:
            registered_users = [p for p in request.app.state.accounts.list_accounts() if p['role']=='user']
            if registered_users:
                owner = registered_users[0]['id']
        incident={'id':uid(),'timestamp':now(),'owner_id':owner,'scenario':body.scenario,'title':titles[body.scenario],
            'severity':prediction['severity'],'status':'pending','metrics':reading,'prediction':prediction,'recommendation':prediction['recommendation'],
            'impact':'Only synthetic monitoring state changes. No live systems are modified.','risk':'Low: simulator-only response.','rollback':'Reset demo to restore synthetic baseline. History remains available.'}
        return request.app.state.store.simulate(incident,reading,user,request.state.token)
    @app.post('/api/actions')
    def actions(body:Decision,request:Request,user=Depends(administrator)):
        return request.app.state.store.decide(body,user,request.state.token)
    @app.post('/api/demo/reset')
    def reset(request:Request,user=Depends(administrator)): return request.app.state.store.reset(user,request.state.token)
    @app.get('/api/notifications')
    def notifications(request:Request,user=Depends(identity)):
        return {'items':list(reversed(request.app.state.store.list('notifications',user,request.state.token)))}
    @app.patch('/api/notifications/{notification_id}')
    def read_notification(notification_id:str,request:Request,user=Depends(identity)):
        return request.app.state.store.read_notification(notification_id,user,request.state.token)
    if settings.static_dir:
        static_root = Path(settings.static_dir).resolve()
        if not (static_root / 'index.html').is_file():
            raise RuntimeError('Build the frontend before serving the local workspace')

        @app.get('/{page:path}', include_in_schema=False)
        def serve_frontend(page: str):
            if page == 'api' or page.startswith('api/'):
                raise HTTPException(404, 'API route not found')
            requested = (static_root / page).resolve()
            if not requested.is_relative_to(static_root):
                raise HTTPException(404, 'File not found')
            if requested.is_file():
                return FileResponse(requested)
            if requested.suffix or page.startswith(('assets/', 'videos/')):
                raise HTTPException(404, 'File not found')
            return FileResponse(static_root / 'index.html')
    return app

app=create_app()


