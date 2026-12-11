"""Announce applied public-data changes, never polling timestamps or raw-source alerts."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VOLATILE = {'checkedAt', 'reviewedAt', 'sourceDate', 'sourceSha256', 'firstSeen',
            'lastSeen', 'history', 'retrievedAt', 'retrieved_at_utc', 'updatedAt'}


def semantic(value):
    if isinstance(value, dict):
        return {k: semantic(v) for k, v in value.items() if k not in VOLATILE}
    if isinstance(value, list):
        return [semantic(v) for v in value]
    return value


def digest(value):
    return hashlib.sha256(json.dumps(semantic(value), ensure_ascii=False, sort_keys=True,
                                      separators=(',', ':')).encode()).hexdigest()


def expiry(created):
    try:
        return created.replace(year=created.year + 5)
    except ValueError:
        return created.replace(year=created.year + 5, day=28)


def retained(items, now):
    result = []
    for item in items:
        try:
            created = datetime.fromisoformat(item['createdAt'].replace('Z', '+00:00'))
            if created.tzinfo and created <= now < expiry(created):
                result.append(item)
        except (KeyError, TypeError, ValueError):
            continue
    return sorted(result, key=lambda n: (n['createdAt'], n['id']), reverse=True)


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def inventory(root):
    web = root/'web'
    groups = {}

    def add(key, title, value, publish=True):
        group = groups.setdefault(key, dict(title=title, parts=[], publish=False))
        group['parts'].append(value)
        group['publish'] |= publish

    def rows(value):
        return sorted((semantic(v) for v in value), key=lambda v: json.dumps(v, sort_keys=True, ensure_ascii=False))

    def semester(term, value):
        year, part = term.split('-', 1)
        if part not in ('1', '2', 'summer', 'winter') or not year.isdigit():
            raise ValueError('Unexpected course semester')
        label = {'1':'1학기','2':'2학기','summer':'여름계절','winter':'겨울계절'}[part]
        add('courses:'+term, f'{year}년 {label} 수강편람', value, bool(value))

    for path in sorted((web/'data/courses').glob('*.json')):
        if path.stem in ('manifest', 'metadata'):
            continue
        data = read(path)
        semester(data['term'], rows(data['items']))
    timetable = web/'data/department/timetable.json'
    if timetable.exists():
        for term, data in sorted(read(timetable)['semesters'].items()):
            semester(term, rows(data['items']))

    for path in sorted((web/'data').rglob('*.json')):
        relative = path.relative_to(web/'data').as_posix()
        if relative.startswith('courses/') or relative in {
            'department/timetable.json', 'database-metadata.json', 'source-checks.json',
            'notices.json', 'notice-state.json', 'all-source-checks.json', 'transcript-template.json'}:
            continue
        data = read(path)
        if relative == 'program-rules.json':
            for program in data['items']:
                add('program:'+program['id'], program['name']+' 다전공 졸업요건', program)
            add('program-common', '다전공 공통 졸업요건', {k:v for k,v in data.items() if k not in ('items','version','sources')})
        elif relative == 'program-catalog.json':
            add('program-catalog', '다전공 목록', rows(data['items']))
        elif relative == 'department/faculty.json':
            add('faculty', '지구과학교육과 교수진', rows(data['professors']))
        elif relative == 'earth-2026.json':
            add('earth-rules', '지구과학교육과 졸업요건', data)
        elif relative.startswith('campus/'):
            add('campus', '건물 간 이동시간', data)
        else:
            titles = {'academic-calendar.json':'학사일정', 'grading-policy.json':'성적 산출 기준',
                      'gender-education-sources.json':'성인지교육 이수기준'}
            add(relative, titles.get(relative, '기초 자료'), data)
    # Only applied source files. Unreviewed snapshots in sources/updates are excluded.
    for path in sorted((web/'sources').rglob('*')):
        if not path.is_file() or 'updates' in path.relative_to(web/'sources').parts:
            continue
        key = 'earth-rules' if path.name.startswith('earth-') and path.suffix == '.pdf' else 'applied-sources'
        title = '지구과학교육과 졸업요건' if key == 'earth-rules' else '졸업요건 기준 자료'
        add(key, title, [path.relative_to(web).as_posix(), hashlib.sha256(path.read_bytes()).hexdigest()])
    metadata = web/'course-metadata.js'
    if metadata.exists():
        content = metadata.read_text(encoding='utf-8').strip()
        data = json.loads(content.split('=',1)[1].removesuffix(';'))
        add('course-metadata', '교양 영역·권장과목 정보', data)
    return {key:dict(title=g['title'], fingerprint=digest(g['parts']), publish=g['publish'])
            for key,g in groups.items()}


def update(previous, history, current, now):
    notices = retained(history, now)
    old = previous.get('datasets', {})
    if previous.get('schemaVersion') == 1:
        for key, group in current.items():
            if group['fingerprint'] != old.get(key) and (key in old or group['publish']):
                stamp = now.isoformat(timespec='seconds')
                identity = hashlib.sha256((key+'|'+group['fingerprint']+'|'+stamp).encode()).hexdigest()[:24]
                notices.append(dict(id=identity, content=group['title']+' 업데이트', createdAt=stamp))
        for key in old.keys()-current.keys():
            # Retain a public update event if a whole applied dataset is withdrawn.
            title = previous.get('titles', {}).get(key, '기초 자료')
            identity = hashlib.sha256((key+'|removed|'+now.isoformat()).encode()).hexdigest()[:24]
            notices.append(dict(id=identity, content=title+' 업데이트', createdAt=now.isoformat(timespec='seconds')))
    state = dict(schemaVersion=1, datasets={k:v['fingerprint'] for k,v in current.items()},
                 titles={k:v['title'] for k,v in current.items()})
    return state, dict(schemaVersion=1, items=retained(notices, now))


def main():
    target = ROOT/'web/data'
    old_path, notices_path = target/'notice-state.json', target/'notices.json'
    previous = read(old_path) if old_path.exists() else {}
    history = read(notices_path).get('items', []) if notices_path.exists() else []
    state, data = update(previous, history, inventory(ROOT), datetime.now(timezone.utc))
    old_path.write_text(json.dumps(state, ensure_ascii=False, indent=2)+'\n', encoding='utf-8', newline='\n')
    notices_path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8', newline='\n')
    (ROOT/'web/notices-data.js').write_text('globalThis.SNUSiteNotices='+json.dumps(data,ensure_ascii=False)+';\n', encoding='utf-8', newline='\n')
    print(f'Published notice history: {len(data["items"])} records')


if __name__ == '__main__':
    main()
