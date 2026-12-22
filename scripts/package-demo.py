#!/usr/bin/env python3
"""Package the standalone website, keeping demo/ as the archive's top folder."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parent.parent
source = root / 'demo'
destination = root / 'dist' / 'hoverlight-website.zip'
destination.parent.mkdir(exist_ok=True)
with ZipFile(destination, 'w', ZIP_DEFLATED, compresslevel=9) as archive:
    for path in sorted(source.rglob('*')):
        if path.is_symlink():
            raise SystemExit(f'Symlinks are not allowed in the website package: {path}')
        if path.is_file() and not any(part.startswith('.') for part in path.relative_to(source).parts):
            archive.write(path, path.relative_to(root))
with ZipFile(destination) as archive:
    assert archive.testzip() is None
print(f'Created {destination.relative_to(root)} ({destination.stat().st_size:,} bytes)')
