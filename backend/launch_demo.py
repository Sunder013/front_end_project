# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""Serve the built frontend and local API from one loopback address."""
import argparse
import os
from pathlib import Path
import socket
import sys
import threading
import time
import webbrowser

import uvicorn


def main():
    parser = argparse.ArgumentParser(description='Launch the local Sentriova workspace')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    backend = Path(__file__).resolve().parent
    frontend = backend.parent / 'frontend' / 'dist'
    if not (frontend / 'index.html').is_file():
        raise SystemExit('Missing frontend/dist/index.html. Extract the entire release ZIP first.')

    with socket.socket() as listener:
        try:
            listener.bind(('127.0.0.1', args.port))
        except OSError:
            listener.bind(('127.0.0.1', 0))
        port = listener.getsockname()[1]
        listener.listen()
        url = f'http://127.0.0.1:{port}'
        os.environ.update({
            'DEMO_MODE': 'true',
            'DEMO_QUICK_LOGIN': 'false',
            'DEMO_DATABASE': str(backend / 'data' / 'demo.sqlite'),
            'CORS_ORIGINS': url,
            'SENTRIOVA_STATIC_DIR': str(frontend),
        })
        from app.main import create_app
        # A reset browser connection can stall Proactor transport shutdown on Windows.
        loop = 'asyncio:SelectorEventLoop' if sys.platform == 'win32' else 'auto'
        config = uvicorn.Config(
            create_app(), host='127.0.0.1', port=port, proxy_headers=False,
            access_log=False, loop=loop,
        )
        server = uvicorn.Server(config)
        print(f'Open {url} once startup completes.', flush=True)
        print(f'Admin sign-in is saved in {backend / "data" / "admin-login.txt"}', flush=True)
        print('Press Ctrl+C once to stop Sentriova.', flush=True)

        def open_when_ready():
            for _ in range(200):
                if server.started:
                    webbrowser.open(url)
                    return
                time.sleep(0.1)

        if not args.no_browser:
            threading.Thread(target=open_when_ready, daemon=True).start()
        try:
            server.run(sockets=[listener])
        except KeyboardInterrupt:
            # Uvicorn can re-raise Ctrl+C after its graceful shutdown.
            pass
        print('Sentriova stopped.', flush=True)


if __name__ == '__main__':
    main()
