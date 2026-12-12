# Backend contract
Workspace routes require Authorization: Bearer token. The status routes and local sign-in and registration do not. Local accounts require DEMO_MODE=true and a loopback request. Errors use {detail:string}.
GET /api/health => {status,mode,configured,quick_login,model}
GET /api/ready => {status:"ready"} or 503 when cloud configuration is missing. This checks process readiness and required configuration without calling Supabase.
POST /api/demo/session {role:admin|user} => {access_token,token_type,expires_in,user:{id,name,email,role}} when local quick sign-in is enabled.
POST /api/demo/register {name,email,password} and POST /api/demo/login {email,password} return the same session shape.
GET/PATCH /api/me => {id,name,email,role}, patch body {name}
GET /api/metrics => {items:[{id,timestamp,request_rate,latency_ms,error_rate,failed_logins}],current:{...},mode:"synthetic"}
GET /api/incidents => {items:[{id,timestamp,owner_id,scenario,title,severity,status,metrics,prediction,recommendation,impact,risk,rollback}]}
POST /api/simulate {scenario:traffic_spike|slow_endpoint|failed_logins} => incident object (admin)
POST /api/predict {request_rate,latency_ms,error_rate,failed_logins} => {prediction:normal|anomaly,anomaly_score,raw_score,threshold,deviations:[{feature,observed,expected_min,expected_max}],severity,recommendation,disclaimer}
GET /api/incidents/{incident_id}/reverify (admin) => {incident_id,denial_id,checked_at,reading,status:active|normal|unavailable}. A reading is fresh for five minutes and must be from the incident's original reading or later.
POST /api/incidents/{incident_id}/request-approval {reading_id,denial_id} (admin) => 201 {incident,approval}; the current reading and latest denial must match, and the scenario must still be active. Duplicate or stale requests return 409.
POST /api/actions {incident_id,decision:approved|denied,reason,approval_id?} => {incident,approval}; a retried decision must include the matching pending approval ID. Duplicate decisions return 409. Approval resolves the incident and resets metrics. Denial is retained in the history.
POST /api/demo/reset => {message}; retains history, marks pending incidents resolved, adds audit (admin).
GET /api/audit => {items:[{id,actor_id,event_type,details,timestamp}]} (admin)
GET /api/notifications => {items:[{id,incident_id,title,message,timestamp,read}]}; PATCH /api/notifications/{id} => notification marked read (ownership enforced)
GET /api/model => {name,features,baseline,validation,disclaimer}
Incidents are demo-wide admin visible; users only owner_id matches. Alerts generated per simulated incident for demo-user and initiating admin, no external notifications. Baseline metrics are public-to-authenticated synthetic service health.
