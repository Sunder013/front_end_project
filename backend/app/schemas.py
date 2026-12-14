# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
class Metrics(StrictModel):
    request_rate: float = Field(ge=0, le=1000000)
    latency_ms: float = Field(ge=0, le=300000)
    error_rate: float = Field(ge=0, le=100)
    failed_logins: int = Field(ge=0, le=1000000)
class Scenario(StrictModel):
    scenario: Literal['traffic_spike','slow_endpoint','failed_logins']
class Decision(StrictModel):
    incident_id: str = Field(pattern=r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$')
    decision: Literal['approved','denied']
    reason: str = Field(min_length=3,max_length=500)
    approval_id: UUID | None = None
class ApprovalRetry(StrictModel):
    reading_id: UUID
    denial_id: UUID
class DemoSession(StrictModel):
    role: Literal['admin','user']
class ProfileUpdate(StrictModel):
    name: str = Field(min_length=2,max_length=80,pattern=r'^\S(?:.*\S)?$')

class LocalLogin(StrictModel):
    email: str = Field(max_length=254, pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
    password: str = Field(min_length=1, max_length=128)

class LocalRegistration(LocalLogin):
    name: str = Field(min_length=2, max_length=80, pattern=r'^\S(?:.*\S)?$')
    password: str = Field(min_length=8, max_length=128)

