"""Daily, notice-only checks of the source documents used by this site."""
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urljoin
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / 'scripts/site_data_sources.json'
OUTPUT = ROOT / 'web/data/source-checks.json'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def document_content(source, raw):
    if source['kind'] == 'pdf':
        if not raw[:1024].find(b'%PDF-') >= 0:
            raise ValueError('PDF instead returned a login/error page')
        return raw, '.pdf'
    soup = BeautifulSoup(raw, 'html.parser', from_encoding='utf-8')
    body = soup.select_one(source['selector'])
    if body is None:
        raise ValueError('Source body unavailable (may require sign-in)')
    for el in body.select('script,style,nav,header,footer,form'):
        el.decompose()
    text = re.sub(r'\s+', ' ', body.get_text(' ', strip=True))
    if len(text) < source.get('minTextLength', 100):
        raise ValueError('Source body too short')
    # Attachment URLs matter even if the page's visible title stays unchanged.
    links = sorted({urljoin(source['url'], a['href']) for a in body.select('a[href]')})
    return (text + '\n' + '\n'.join(links)).encode(), '.txt'


def record_observation(previous, source, fingerprint, checked_at, snapshot=None):
    old = next((s for s in previous.get('sources', []) if s['id'] == source['id']), {})
    baseline = source.get('reviewedSha256') or old.get('baselineSha256') or fingerprint
    changed = fingerprint != baseline
    row = dict(id=source['id'], title=source['title'], url=source.get('url'),
               checkedAt=checked_at, status='changed' if changed else 'unchanged',
               baselineSha256=baseline, observedSha256=fingerprint)
    notice = None
    if changed:
        notice = dict(id=source['id']+'-'+fingerprint[:16], sourceId=source['id'],
                      title=source['title'], url=source.get('url'),
                      detectedAt=checked_at, sha256=fingerprint, snapshot=snapshot,
                      message='원문 내용이 바뀌었어요. 현재 사이트의 이수요건은 이전 자료를 기준으로 하고 있어요.')
    return row, notice


def main():
    registry = json.loads(REGISTRY.read_text(encoding='utf-8'))
    previous = json.loads(OUTPUT.read_text(encoding='utf-8')) if OUTPUT.exists() else {}
    checked_at = datetime.now(ZoneInfo('Asia/Seoul')).isoformat(timespec='seconds')
    rows, notices = [], {n['id']: n for n in previous.get('notices', [])}
    failures = []
    for source in registry['sources']:
        try:
            if source['kind'] == 'local':
                raw = (ROOT / source['path']).read_bytes()
                fingerprint, extension = digest(raw), '.pdf'
            else:
                response = requests.get(source['url'], timeout=30)
                response.raise_for_status()
                if len(response.content) > 32*1024*1024:
                    raise ValueError('Source larger than 32MB')
                normalized, extension = document_content(source, response.content)
                raw, fingerprint = normalized, digest(normalized)
            row, notice = record_observation(previous, source, fingerprint, checked_at)
            if source['kind'] == 'local' and row['status'] == 'unchanged':
                row['status'] = 'local_only'
            if notice:
                relative = f'sources/updates/{source["id"]}/{fingerprint[:16]}{extension}'
                target = ROOT / 'web' / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(raw)
                notice['snapshot'] = relative
                notices.setdefault(notice['id'], notice)
            rows.append(row)
        except (requests.RequestException, OSError, ValueError) as error:
            old = next((s for s in previous.get('sources', []) if s['id'] == source['id']), {})
            rows.append(dict(old, id=source['id'], title=source['title'], url=source.get('url'),
                             checkedAt=checked_at, status='unavailable', error=str(error)))
            if not source.get('mayRequireLogin'):
                failures.append(source['id'])
    data = dict(schemaVersion=1, checkedAt=checked_at, sources=rows,
                notices=sorted(notices.values(), key=lambda n:n['detectedAt'], reverse=True))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    (ROOT/'web/source-checks-data.js').write_text('globalThis.SNUSourceChecks='+json.dumps(data, ensure_ascii=False)+';\n', encoding='utf-8')
    print(f'Checked {len(rows)} sources; notices {len(notices)}; unavailable {sum(r["status"]=="unavailable" for r in rows)}')
    if failures:
        raise SystemExit('Source fetch failed (last results retained): '+', '.join(failures))


if __name__ == '__main__':
    main()
