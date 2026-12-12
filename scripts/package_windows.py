"""Build the portable Windows release from committed source and the mentor build."""
import argparse
import io
import json
from pathlib import Path, PurePosixPath
import subprocess
import sys
import sysconfig
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
RELEASE_ROOT = 'Sentriova_AI'
PRIVATE_NAMES = {'.env', '.env.local', 'admin-login.txt', 'node_modules', '.venv'}
IGNORED_RUNTIME_DIRS = {
    '__pycache__', 'test', 'tests', 'idlelib', 'tkinter', 'turtledemo', 'ensurepip',
}


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def add_tree(archive, source, destination, excluded=()):
    for file in sorted(source.rglob('*')):
        if not file.is_file():
            continue
        relative = file.relative_to(source)
        if set(relative.parts).intersection(excluded) or file.suffix in {'.pyc', '.whl'}:
            continue
        archive.write(file, f'{RELEASE_ROOT}/{destination}/{relative.as_posix()}')


def validate(archive):
    names = {PurePosixPath(name) for name in archive.namelist()}
    required = [
        'Start_Sentriova.cmd', 'Open_Admin_Login.cmd', 'START_HERE.txt',
        'backend/launch_demo.py', 'frontend/dist/index.html', 'frontend/dist/videos/logo.mp4',
        'runtime/python.exe', 'runtime/Lib/site-packages/sklearn/__init__.py',
    ]
    for name in required:
        if PurePosixPath(RELEASE_ROOT, name) not in names:
            raise RuntimeError(f'Missing release file: {name}')
    for name in names:
        if PRIVATE_NAMES.intersection(name.parts) or name.parts[1:3] == ('backend', 'data'):
            raise RuntimeError(f'Private file in release: {name}')
    damaged = archive.testzip()
    if damaged:
        raise RuntimeError(f'ZIP integrity check failed: {damaged}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if sysconfig.get_platform() != 'win-amd64' or sys.version_info[:2] != (3, 14) or sys.prefix == sys.base_prefix:
        parser.error("Run this with the project's 64-bit Windows Python 3.14 virtual environment.")
    if git('status', '--porcelain', '--untracked-files=no').strip():
        parser.error('Commit the tracked changes before packaging.')

    dist = ROOT / 'frontend' / 'dist'
    if not (dist / 'index.html').is_file():
        parser.error('Build the frontend first with npm run build -- --mode mentor.')
    python_home = Path(sys.base_prefix)
    site_packages = Path(sysconfig.get_path('purelib'))
    commit = git('rev-parse', 'HEAD').decode().strip()
    committed_source = git('archive', '--format=zip', 'HEAD')
    output = args.output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.zip.tmp')

    try:
        with ZipFile(temporary, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
            with ZipFile(io.BytesIO(committed_source)) as source:
                for item in source.infolist():
                    if not item.is_dir():
                        archive.writestr(f'{RELEASE_ROOT}/{item.filename}', source.read(item))
            add_tree(archive, dist, 'frontend/dist')
            for name in ('python.exe', 'python314.dll', 'python3.dll', 'vcruntime140.dll',
                         'vcruntime140_1.dll', 'LICENSE.txt'):
                archive.write(python_home / name, f'{RELEASE_ROOT}/runtime/{name}')
            add_tree(archive, python_home / 'DLLs', 'runtime/DLLs')
            add_tree(archive, python_home / 'Lib', 'runtime/Lib', IGNORED_RUNTIME_DIRS | {'site-packages'})
            add_tree(archive, site_packages, 'runtime/Lib/site-packages', IGNORED_RUNTIME_DIRS)
            manifest = {'commit': commit, 'edition': 'Windows x64 offline', 'python': sys.version.split()[0]}
            archive.writestr(f'{RELEASE_ROOT}/RELEASE_MANIFEST.json', json.dumps(manifest, indent=2))
        with ZipFile(temporary) as archive:
            validate(archive)
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)
    print(f'{output} ({output.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
