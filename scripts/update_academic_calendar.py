"""Refresh SNU seasonal teaching periods; never infer unpublished dates."""
import json
import re
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'web/data/academic-calendar.json'
SOURCE = 'https://snu.ac.kr/academics/resources/calendar'


def parse_calendar(html, year):
    soup = BeautifulSoup(html, 'html.parser')
    if not any(h.get_text(strip=True) == f'{year}학년도' for h in soup.select('h3')):
        return None  # Not yet published, or an unexpected response.
    events = {}
    for month in soup.select('.work-wrap'):
        title = month.select_one('.month-text')
        if not title:
            continue
        nums = [int(n) for n in re.findall(r'\d+', title.get_text())]
        y, m = nums if len(nums) == 2 else (year, nums[0])
        for work in month.select('.work'):
            desc, day = work.select_one('.desc'), work.select_one('.day')
            if not desc or not day:
                continue
            text = desc.get_text(' ', strip=True)
            for season, korean in [('summer', '하계'), ('winter', '동계')]:
                for edge, event in [('start', '개강'), ('end', '종강')]:
                    if re.search(korean + r'\s*계절(?:수업|학기)\s*' + event, text):
                        events.setdefault(season, {})[edge] = date(y, m, int(re.search(r'\d+', day.get_text())[0])).isoformat()
    periods = []
    for season in ('summer', 'winter'):
        p = events.get(season, {})
        if set(p) != {'start', 'end'} or p['start'] > p['end']:
            raise ValueError(f'{year} {season}: missing/invalid official dates')
        periods.append(dict(year=year, semester=season, **p))
    return periods


def main():
    now = datetime.now(ZoneInfo('Asia/Seoul'))
    existing = json.loads(TARGET.read_text(encoding='utf-8')) if TARGET.exists() else {'periods': []}
    by_year = {}
    for p in existing['periods']:
        by_year.setdefault(p['year'], []).append(p)
    fetched = []
    for year in range(now.year - 1, now.year + 2):
        response = requests.get(SOURCE, params={'year': year}, timeout=45)
        if response.status_code == 404:
            continue
        response.raise_for_status()
        response.encoding = 'utf-8'
        periods = parse_calendar(response.text, year)
        if periods:
            by_year[year] = periods
            fetched.append(year)
    academic_year = now.year - (now.month < 3)
    if academic_year not in fetched:
        raise ValueError('Current official academic calendar unavailable; existing file retained')
    data = dict(source=SOURCE, checkedAt=now.date().isoformat(), periods=[p for y in sorted(by_year) for p in by_year[y]])
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (TARGET.parent.parent / 'academic-calendar-data.js').write_text(
        'globalThis.SNUAcademicCalendarData=' + json.dumps(data, ensure_ascii=False) + ';\n', encoding='utf-8')
    print('Updated official seasonal calendars:', fetched)


if __name__ == '__main__':
    main()
