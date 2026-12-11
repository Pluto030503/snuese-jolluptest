"""Read chunks from the reviewed public deployment archive, never private files."""
import base64
import hashlib
import json
import sys
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
with ZipFile(root / 'output/github-pages-ready.zip') as archive:
    entries = archive.infolist()
    if len(sys.argv) == 1:
        result = []
        for index, entry in enumerate(entries):
            data = archive.read(entry)
            result.append({'index': index, 'path': entry.filename, 'size': len(data),
                           'sha': hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()})
        print(json.dumps(result))
    else:
        index, offset, length = map(int, sys.argv[1:])
        data = archive.read(entries[index])[offset:offset + length]
        print(base64.b64encode(data).decode('ascii'))
