"""Merge the official SNU college/program directory into the site's catalog.

Requires requests and beautifulsoup4. Existing entries are retained for alumni
and earlier cohorts; directory membership does not establish minor eligibility.
"""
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
TARGET = ROOT / 'web/data/program-catalog.json'
SOURCE = 'https://www.snu.ac.kr/academics/undergraduate/colleges'
DETAILS = ROOT / 'scripts/program_details.json'


def expand_details(fetched):
    """Keep department containers for old records; expose documented child majors."""
    details = json.loads(DETAILS.read_text(encoding='utf-8'))
    result = []
    for item in fetched:
        children = details['departments'].get(item['department'], [])
        result.append(dict(item, selectable=not bool(children)))
        for name, page in children:
            result.append(dict(item, major=name, name=f"{item['department']}({name})",
                               source=details['source'], sourcePage=page, selectable=True,
                               directoryParent=item['department']))
    # Historical programs remain selectable for older approved records, not proof
    # that new applications are accepted today.
    result.extend(dict(p, source=p.get('source',details['source']), historical=True, selectable=True)
                  for p in details['historical'])
    return result


def identity(item):
    return tuple(item[k] for k in ('college', 'department', 'major'))


def parse_directory(html):
    soup = BeautifulSoup(html, 'html.parser')
    items = []
    for section in soup.select('.colleges-wrap .list-content'):
        heading = section.select_one('h3')
        if not heading:
            continue
        college = ''.join(str(t) for t in heading.find_all(string=True, recursive=False)).strip()
        for link in section.select('.link-list a[href]'):
            name = ' '.join(link.get_text(' ', strip=True).split())
            if not name or not college:
                raise ValueError('Empty official college or program name')
            match = re.fullmatch(r'(.+?)[(（](.+)[)）]', name)
            department = match[1] if match else college if college in ('연합전공', '연계전공') else name
            major = match[2] if match else name
            items.append(dict(college=college, department=department, major=major, name=name,
                              url=urljoin(SOURCE, link['href']), source=SOURCE))
    keys = [identity(p) for p in items]
    if len(keys) != len(set(keys)):
        raise ValueError('Duplicate directory entries')
    # A login/error page or changed HTML must not overwrite the last good data.
    colleges = {p['college'] for p in items}
    if len(items) < 80 or len(colleges) < 15 or not {'연합전공', '연계전공', '사범대학'} <= colleges:
        raise ValueError('Official directory incomplete or HTML structure changed')
    return items


def merge_catalog(previous, fetched, checked_at):
    old = {identity(p): p for p in previous.get('items', [])}
    known_sources = [p for p in old.values() if p.get('source') == SOURCE]
    if known_sources and len(fetched) < len(known_sources) * .8:
        raise ValueError('Unexpected directory shrinkage; existing data retained')
    latest_keys = {identity(p) for p in fetched}
    items = {k: dict(p, listedInLatest=k in latest_keys) for k, p in old.items()}
    added = []
    for item in fetched:
        key = identity(item)
        prior = old.get(key, {})
        stable_id = prior.get('id') or 'snu-' + hashlib.sha256('\0'.join(key).encode()).hexdigest()[:16]
        items[key] = dict(prior, **item, id=stable_id, firstSeen=prior.get('firstSeen', checked_at),
                          lastSeen=checked_at, listedInLatest=True, rulesStatus=prior.get('rulesStatus', 'unverified'))
        if key not in old:
            added.append(stable_id)
    # Preserve the existing locally reviewed common-science supplement separately.
    for key, p in items.items():
        if not p.get('id'):
            p['id'] = 'snu-' + hashlib.sha256('\0'.join(key).encode()).hexdigest()[:16]
        p.setdefault('rulesStatus', 'unverified')
    history = list(previous.get('history', []))
    missing = [p['id'] for p in items.values() if not p['listedInLatest'] and p.get('source') == SOURCE]
    if added or (history and history[-1].get('notListed', []) != missing):
        history.append(dict(date=checked_at, added=added, notListed=missing))
    return dict(schemaVersion=1, source=SOURCE, checkedAt=checked_at,
                items=list(items.values()), history=history)


def main():
    previous = json.loads(TARGET.read_text(encoding='utf-8'))
    response = requests.get(SOURCE, timeout=45)
    response.raise_for_status()
    response.encoding = 'utf-8'
    fetched = parse_directory(response.text)
    data = merge_catalog(previous, expand_details(fetched), datetime.now(ZoneInfo('Asia/Seoul')).date().isoformat())
    data['sourceSha256'] = hashlib.sha256(response.content).hexdigest()
    payload = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    script = '(function(root){\n const data=' + json.dumps(data, ensure_ascii=False) + ';\n root.SNUProgramCatalog=data;\n if(typeof module==="object"&&module.exports)module.exports=data;\n})(globalThis);\n'
    # All fetch/parse/validation steps finish before either public file is written.
    TARGET.write_text(payload, encoding='utf-8')
    (TARGET.parent.parent / 'program-catalog.js').write_text(script, encoding='utf-8')
    print(f'Official directory: {len(fetched)}; retained catalog: {len(data["items"])}')


if __name__ == '__main__':
    main()
