# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""Configuration defaults fail closed; demo must be explicitly enabled."""
import os
from pathlib import Path
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parents[1] / '.env')
class Settings:
    def __init__(self):
        self.demo = os.getenv('DEMO_MODE', 'false').lower() == 'true'
        self.demo_quick_login = os.getenv('DEMO_QUICK_LOGIN', 'false').lower() == 'true'
        self.demo_admin_password = os.getenv('DEMO_ADMIN_PASSWORD')
        self.static_dir = os.getenv('SENTRIOVA_STATIC_DIR', '')
        self.supabase_url = os.getenv('SUPABASE_URL', '').strip().rstrip('/')
        self.supabase_key = os.getenv('SUPABASE_PUBLISHABLE_KEY', '').strip() or os.getenv('SUPABASE_ANON_KEY', '').strip()
        self.demo_assignee_id = os.getenv('SIMULATION_ASSIGNEE_ID', '')
        self.database = os.getenv('DEMO_DATABASE', str(Path(__file__).resolve().parents[1] / 'data' / 'demo.sqlite'))
        self.origins = os.getenv('CORS_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173').split(',')
        self.demo_secret = os.getenv('DEMO_JWT_SECRET') or __import__('secrets').token_urlsafe(48)

