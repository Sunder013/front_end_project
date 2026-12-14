# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""Password accounts for the loopback-only presentation workspace."""
from hashlib import pbkdf2_hmac
from hmac import compare_digest
from pathlib import Path
from secrets import token_bytes, token_urlsafe
from sqlite3 import IntegrityError

from fastapi import HTTPException

from .store import ADMIN_ID, now, uid


def password_hash(password, salt):
    return pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 600_000)


class LocalAccounts:
    def __init__(self, store, credential_file, admin_password=None):
        self.store = store
        self.db = store.db
        self.db.execute('''CREATE TABLE IF NOT EXISTS local_credentials (
            email TEXT PRIMARY KEY COLLATE NOCASE,
            user_id TEXT NOT NULL UNIQUE,
            salt BLOB NOT NULL,
            digest BLOB NOT NULL,
            created_at TEXT NOT NULL
        )''')
        self.bootstrap_admin(Path(credential_file), admin_password)

    def bootstrap_admin(self, credential_file, configured_password):
        with self.store.lock, self.db:
            current = self.db.execute(
                'SELECT email FROM local_credentials WHERE user_id=?', (ADMIN_ID,)
            ).fetchone()
            if current and not configured_password:
                return
            profile = self.store.profile(ADMIN_ID)
            password = configured_password or token_urlsafe(15)
            email = current[0] if current else profile['email']
            salt = token_bytes(16)
            self.db.execute(
                '''INSERT INTO local_credentials VALUES (?,?,?,?,?)
                   ON CONFLICT(user_id) DO UPDATE SET salt=excluded.salt,digest=excluded.digest''',
                (email, ADMIN_ID, salt, password_hash(password, salt), now()),
            )
            if not configured_password:
                credential_file.parent.mkdir(parents=True, exist_ok=True)
                pending_file = credential_file.with_suffix('.tmp')
                pending_file.write_text(
                    f'Local Sentriova administrator\nEmail: {email}\nPassword: {password}\n',
                    encoding='utf-8',
                )
                pending_file.replace(credential_file)

    def register(self, name, email, password):
        email = email.lower()
        if email == 'user@demo.local':
            raise HTTPException(409, 'That address is reserved. Choose another sample email.')
        user_id = uid()
        created_at = now()
        salt = token_bytes(16)
        digest = password_hash(password, salt)
        profile = {'id': user_id, 'auth_user_id': user_id, 'name': name,
                   'email': email, 'role': 'user', 'created_at': created_at}
        try:
            with self.store.lock, self.db:
                self.db.execute('INSERT INTO local_credentials VALUES (?,?,?,?,?)',
                                (email, user_id, salt, digest, created_at))
                self.store.put('profiles', profile)
                self.store.audit(user_id, 'account.registered', {'user_id': user_id})
        except IntegrityError as exc:
            raise HTTPException(409, 'An account with that email already exists. Sign in instead.') from exc
        return profile

    def authenticate(self, email, password):
        with self.store.lock:
            record = self.db.execute(
                'SELECT user_id,salt,digest FROM local_credentials WHERE email=?',
                (email.lower(),),
            ).fetchone()
        salt = record[1] if record else bytes(16)
        digest = record[2] if record else bytes(32)
        if not compare_digest(password_hash(password, salt), digest) or not record:
            raise HTTPException(401, 'Invalid Credentials Pls Register.')
        profile = self.store.profile(record[0])
        if not profile:
            raise HTTPException(401, 'Email or password is incorrect.')
        return profile

    def list_accounts(self):
        with self.store.lock:
            rows = self.db.execute(
                'SELECT user_id,created_at FROM local_credentials ORDER BY created_at DESC'
            ).fetchall()
            items = []
            for user_id, created_at in rows:
                profile = self.store.profile(user_id)
                if profile:
                    items.append({**profile, 'created_at': created_at})
            return items
