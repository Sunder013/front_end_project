# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""JWT validation, verified Supabase identity, and database-owned roles."""
from fastapi import HTTPException, Request
from fastapi.security import HTTPBearer
import jwt
import httpx
from starlette.concurrency import run_in_threadpool

bearer = HTTPBearer(auto_error=False)

async def identity(request: Request):
    credentials = await bearer(request)
    if not credentials: raise HTTPException(401, 'Sign in to continue', headers={'WWW-Authenticate':'Bearer'})
    token=credentials.credentials
    settings=request.app.state.settings
    try:
        if settings.demo:
            payload=jwt.decode(token, settings.demo_secret, algorithms=['HS256'], audience='sentriova-demo', issuer='sentriova-local',options={'require':['exp','iat','sub','aud','iss']})
            profile=request.app.state.store.profile(payload['sub'])
            if not profile: raise HTTPException(401,'Invalid demo identity')
        else:
            if not settings.supabase_url or not settings.supabase_key: raise HTTPException(503,'Supabase has not been configured')
            signing_key=(await run_in_threadpool(request.app.state.jwks.get_signing_key_from_jwt,token)).key
            payload=jwt.decode(token,signing_key,algorithms=['ES256','RS256'],audience='authenticated',issuer=settings.supabase_url+'/auth/v1',options={'require':['exp','iat','sub','aud','iss']})
            # Verify current account and email confirmation with Auth, not client-editable metadata.
            async with httpx.AsyncClient(timeout=10) as client:
                response=await client.get(settings.supabase_url+'/auth/v1/user',headers={'apikey':settings.supabase_key,'Authorization':'Bearer '+token})
            if response.status_code!=200: raise HTTPException(401,'Session is invalid or expired')
            current=response.json()
            if current.get('id')!=payload['sub'] or not current.get('email_confirmed_at'): raise HTTPException(403,'Verify your email first')
            profile=await run_in_threadpool(request.app.state.store.profile,payload['sub'],token)
            if not profile: raise HTTPException(403,'Account profile is not provisioned')
            profile['email']=current.get('email','')
        if profile.get('role') not in ['admin','user']: raise HTTPException(403,'Invalid account role')
        request.state.token=token
        return profile
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(503,'Identity signing keys unavailable; retry shortly')
    except (jwt.PyJWTError, ValueError, KeyError):
        raise HTTPException(401,'Session is invalid or expired',headers={'WWW-Authenticate':'Bearer'})
    except httpx.HTTPError:
        raise HTTPException(503,'Identity provider unavailable')

async def administrator(request: Request):
    user=await identity(request)
    if user['role']!='admin': raise HTTPException(403,'Administrator access required')
    return user


