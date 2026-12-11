"""Derive undergraduate required-course meetings from verified official exports."""
import json
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'https://sugang.snu.ac.kr/sugang/cc/cc100InterfaceSrch.action'
DAYS = '월화수목금토일'


def meetings(schedule, rooms):
    matches = list(re.finditer(r'([월화수목금토일])\((\d{1,2}):(\d{2})\s*[~∼～-]\s*(\d{1,2}):(\d{2})\)', schedule))
    room_parts = rooms.split('/')
    result = []
    for index, match in enumerate(matches):
        day, sh, sm, eh, em = match.groups()
        start, end = int(sh)*60+int(sm), int(eh)*60+int(em)
        if not 0 <= start < end <= 24*60:
            raise ValueError('Invalid meeting interval')
        result.append(dict(day=DAYS.index(day), start=start, end=end,
                           room=room_parts[index] if len(room_parts)==len(matches) else rooms))
    residue = re.sub(r'[\s/;,]+', '', re.sub(r'([월화수목금토일])\(\d{1,2}:\d{2}\s*[~∼～-]\s*\d{1,2}:\d{2}\)', '', schedule))
    return result, bool(residue or not result)


def main():
    db = sqlite3.connect(ROOT/'data/courses/processed/courses.sqlite3')
    db.row_factory = sqlite3.Row
    sources = {(r['year'],r['term']):r for r in json.loads((ROOT/'data/courses/download_log.json').read_text(encoding='utf-8'))}
    semesters = {}
    for year, term in db.execute('select academic_year,term from semesters'):
        items = []
        for row in db.execute('select * from courses where academic_year=? and term=? and department=? and program=? and course_category=?',
                              (year, term, '지구과학교육과', '학사', '전필')):
            if row['offering_status'] != '설강':
                continue
            times, needs_review = meetings(row['schedule_raw'], row['room_raw'])
            items.append(dict(code=row['course_code'], section=row['section'], name=row['course_name'],
                              professor=row['instructor'], yearLevel=row['academic_year_level'],
                              credits=row['credits'], schedule=row['schedule_raw'], rooms=row['room_raw'],
                              meetings=times, needsReview=needs_review))
        retrieved = datetime.fromisoformat(sources[(year,term)]['retrieved_at_utc'])
        semesters[f'{year}-{term}'] = dict(items=items, sourceDate=retrieved.astimezone(ZoneInfo('Asia/Seoul')).date().isoformat())
    db.close()
    data = dict(schemaVersion=1, source=SOURCE, semesters=semesters)
    target = ROOT/'web/data/department'
    target.mkdir(parents=True, exist_ok=True)
    (target/'timetable.json').write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8', newline='\n')
    (ROOT/'web/department-timetable-data.js').write_text('globalThis.SNUDepartmentTimetable='+json.dumps(data, ensure_ascii=False)+';\n', encoding='utf-8', newline='\n')
    print('Prepared required-course timetables for '+str(len(semesters))+' semesters')


if __name__ == '__main__':
    main()
