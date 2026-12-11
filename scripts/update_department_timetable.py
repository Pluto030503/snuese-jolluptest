"""Refresh only Earth Science Education's current/next term from public SNU exports.

Five requests at most per daily run, sequential and spaced. No login or student data.
Invalid responses preserve the last validated semester instead of replacing it.
"""
import json
import re
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
import xlrd
from bs4 import BeautifulSoup
from prepare_department_timetable import meetings, SOURCE

ROOT = Path(__file__).resolve().parents[1]
TERMS = {'1': ('1학기', 'U000200001U000300001'),
         'summer': ('여름학기', 'U000200001U000300002'),
         '2': ('2학기', 'U000200002U000300001'),
         'winter': ('겨울학기', 'U000200002U000300002')}
HEADERS = ['교과구분','개설대학','개설학과','이수과정','학년','교과목번호','강좌번호','교과목명','부제명','학점','강의','실습','수업교시','수업형태','강의실(동-호)(#연건, *평창)','주담당교수','장바구니신청','재학생장바구니신청','신입생장바구니신청','정원','수강신청인원','비고','강의언어','개설상태']


def target_terms(day, calendar):
    period = next((p for p in calendar['periods'] if p['start'] <= day.isoformat() <= p['end']), None)
    year = period['year'] if period else day.year - (day.month < 3)
    term = period['semester'] if period else ('1' if 3 <= day.month < 9 else '2')
    order = list(TERMS)
    index = order.index(term)
    return [(year, term), (year + (index == 3), order[(index + 1) % 4])]


def parse_sheet(sheet, year, term, count):
    normalize = lambda v: re.sub(r'\s+', '', str(v))
    if sheet.ncols != len(HEADERS) or [normalize(v) for v in sheet.row_values(2)] != [normalize(v) for v in HEADERS]:
        raise ValueError('Official export columns changed')
    caption = str(sheet.cell_value(1, 0))
    if not re.search(rf'년도\s*:\s*{year}학년도', caption) or not re.search(rf'학기\s*:\s*{TERMS[term][0]}(?:\s*[,，]|\s*$)', caption):
        raise ValueError('Export year/semester mismatch')
    if sheet.nrows - 3 != count:
        raise ValueError('Export/search count mismatch: refuse a truncated result')
    items, seen = [], set()
    for index in range(3, sheet.nrows):
        row = [str(v).strip() for v in sheet.row_values(index)]
        if row[2] != '지구과학교육과':
            raise ValueError('Unexpected department in export')
        if row[0] != '전필' or row[3] != '학사' or row[23] != '설강':
            continue
        key = (row[5], row[6])
        if not all(key) or not row[7] or key in seen:
            raise ValueError('Missing or duplicate course identity')
        seen.add(key)
        times, review = meetings(row[12], row[14])
        items.append(dict(code=row[5], section=row[6], name=row[7], professor=row[15],
                          yearLevel=row[4], credits=float(row[9]), schedule=row[12],
                          rooms=row[14], meetings=times, needsReview=review))
    return sorted(items, key=lambda c: (c['code'], c['section']))


def fetch_term(session, year, term):
    params = dict(srchOpenSchyy=str(year), srchOpenShtm=TERMS[term][1],
                  srchOpenUpDeptCd='700', srchOpenDeptCd='721',
                  srchOpenSubmattCorsFg='U040800001', pageNo='1', workType='S')
    time.sleep(1)
    response = session.post(SOURCE, data=params, timeout=35)
    response.raise_for_status()
    page = BeautifulSoup(response.content, 'html.parser')
    form, total = page.select_one('form#CC100'), page.select_one('.total-list-count')
    if not form or not total:
        raise ValueError('Search unavailable or response format changed')
    fields = {i['name']: i.get('value', '') for i in form.select('input[name][value]')
              if i['name'].startswith('srch') or i['name'] in ('pageNo','sortKey','sortOrder','seeMore')}
    for name in ('srchOpenSchyy', 'srchOpenShtm', 'srchOpenDeptCd'):
        if fields.get(name) != params[name]:
            raise ValueError('Search silently changed the requested term or department')
    count_match = re.fullmatch(r'\s*([\d,]+)\s*건\s*', total.get_text(' ', strip=True))
    if not count_match:
        raise ValueError('Missing reliable search count')
    count = int(count_match[1].replace(',', ''))
    if not count:
        # A future term with no published courses is not a confirmed empty timetable.
        return None
    time.sleep(1)
    response = session.post(SOURCE.replace('Srch.action', 'Excel.action'),
                            data={**fields, **params, 'workType':'EX'}, timeout=35)
    response.raise_for_status()
    book = xlrd.open_workbook(file_contents=response.content)
    try:
        if book.nsheets != 1:
            raise ValueError('Unexpected export worksheets')
        return parse_sheet(book.sheet_by_index(0), year, term, count)
    finally:
        book.release_resources()


def main():
    today = datetime.now(ZoneInfo('Asia/Seoul')).date()
    calendar = json.loads((ROOT/'web/data/academic-calendar.json').read_text(encoding='utf-8'))
    path = ROOT/'web/data/department/timetable.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    session = requests.Session()
    session.headers.update({'User-Agent':'SNU-Earth-Graduation-SourceCheck/1.0', 'Referer':SOURCE})
    session.get('https://sugang.snu.ac.kr/sugang/co/co010.action', timeout=35).raise_for_status()
    errors = []
    for year, term in target_terms(today, calendar):
        key = f'{year}-{term}'
        try:
            items = fetch_term(session, year, term)
            if items is None:
                print(f'{key}: no published courses; preserved existing data')
                continue
            data['semesters'][key] = dict(items=items, sourceDate=today.isoformat())
            print(f'{key}: validated {len(items)} required courses')
        except Exception as error:
            errors.append(key)
            print(f'{key}: retained previous data ({type(error).__name__}: {error})')
    session.close()
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8', newline='\n')
    (ROOT/'web/department-timetable-data.js').write_text('globalThis.SNUDepartmentTimetable='+json.dumps(data, ensure_ascii=False)+';\n', encoding='utf-8', newline='\n')
    if errors:
        raise RuntimeError('Timetable update failed: '+', '.join(errors))


if __name__ == '__main__':
    main()
