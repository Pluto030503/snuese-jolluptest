"""Record when the public database snapshot changes, independently of page visits."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'web/data/database-metadata.json'


def main():
    digest = hashlib.sha256()
    for file in sorted((ROOT / 'web/data').rglob('*')):
        if file.is_file() and file != TARGET and file.name not in ('notices.json','notice-state.json'):
            digest.update(file.relative_to(ROOT / 'web').as_posix().encode())
            digest.update(b'\0')
            digest.update(hashlib.sha256(file.read_bytes()).digest())
    fingerprint = digest.hexdigest()
    previous = json.loads(TARGET.read_text(encoding='utf-8')) if TARGET.exists() else {}
    data = previous if previous.get('fingerprint') == fingerprint else dict(
        schemaVersion=1, updatedAt=datetime.now(timezone.utc).isoformat(timespec='seconds'),
        fingerprint=fingerprint)
    TARGET.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (ROOT / 'web/database-metadata.js').write_text(
        'globalThis.SNUDatabaseMetadata=' + json.dumps(data) + ';\n', encoding='utf-8')
    print(data['updatedAt'])


if __name__ == '__main__':
    main()
