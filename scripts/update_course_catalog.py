"""Read the official all-course search and Excel export for current/next terms."""
import hashlib
import json
import math
import re
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import requests
import xlrd
from bs4 import BeautifulSoup
from update_department_timetable import TERMS, HEADERS, target_terms
from prepare_department_timetable import meetings, SOURCE

ROOT=Path(__file__).resolve().parents[1]

def parse(sheet,year,term,count,previous):
    clean=lambda v:re.sub(r'\s+','',str(v))
    if sheet.ncols!=24 or [clean(v) for v in sheet.row_values(2)]!=[clean(v) for v in HEADERS]:raise ValueError('Official columns changed')
    caption=str(sheet.cell_value(1,0))
    if not re.search(rf'년도\s*:\s*{year}학년도',caption) or not re.search(rf'학기\s*:\s*{TERMS[term][0]}(?:\s*[,，]|\s*$)',caption):raise ValueError('Wrong export semester')
    if sheet.nrows-3!=count:raise ValueError('Search/export count mismatch')
    old={(r['code'],r['section']):r['id'] for r in previous}
    courses=[];required=[];seen=set()
    for i in range(3,sheet.nrows):
        r=[str(v).strip() for v in sheet.row_values(i)];key=(r[5],r[6])
        if not r[7] or not all(key) or key in seen:raise ValueError('Missing/duplicate course identity')
        seen.add(key);credit=float(r[9]) if r[9] else None
        if credit is not None and (not math.isfinite(credit) or credit<0):raise ValueError('Invalid credits')
        if r[3] not in ['학사','석사','박사','석박사통합']:raise ValueError('Unknown academic career')
        courses.append(dict(id=old.get(key,f'{year}:{term}:{r[5]}:{r[6]}'),code=r[5],section=r[6],name=r[7],professor=r[15],department=r[2],college=r[1],credits=credit,category=r[0],academicCareer=r[3],language=r[22],recommended=bool(re.search(r'(?:\*|※|★)\s*권장과목',r[21]))))
        if r[2]=='지구과학교육과' and r[3]=='학사' and r[0]=='전필' and r[23]=='설강':
            times,review=meetings(r[12],r[14]);required.append(dict(code=r[5],section=r[6],name=r[7],professor=r[15],yearLevel=r[4],credits=credit,schedule=r[12],rooms=r[14],meetings=times,needsReview=review))
    return courses,sorted(required,key=lambda c:(c['code'],c['section']))

def fetch(session,year,term,previous):
    params=dict(srchOpenSchyy=str(year),srchOpenShtm=TERMS[term][1],pageNo='1',workType='S')
    time.sleep(5);r=session.post(SOURCE,data=params,timeout=(5,40));r.raise_for_status()
    p=BeautifulSoup(r.content,'html.parser');form=p.select_one('form#CC100');total=p.select_one('.total-list-count')
    if not form or not total:raise ValueError('Search unavailable')
    fields={i['name']:i.get('value','') for i in form.select('input[name][value]') if i['name'].startswith('srch') or i['name'] in ('pageNo','sortKey','sortOrder','seeMore')}
    if any(fields.get(k)!=params[k] for k in ('srchOpenSchyy','srchOpenShtm')):raise ValueError('Search semester mismatch')
    count=int(total.get_text(' ',strip=True).replace(',','').split()[0])
    if not count:return None
    time.sleep(5);r=session.post(SOURCE.replace('Srch.action','Excel.action'),data={**fields,**params,'workType':'EX'},timeout=(5,60));r.raise_for_status()
    if len(r.content)>32*1024*1024:raise ValueError('Oversized export')
    book=xlrd.open_workbook(file_contents=r.content)
    try:return parse(book.sheet_by_index(0),year,term,count,previous)
    finally:book.release_resources()

def main():
    folder=ROOT/'web/data/courses';calendar=json.loads((ROOT/'web/data/academic-calendar.json').read_text(encoding='utf-8'))
    timetable_path=ROOT/'web/data/department/timetable.json';timetable=json.loads(timetable_path.read_text(encoding='utf-8'))
    manifest_path=folder/'manifest.json';manifest=json.loads(manifest_path.read_text(encoding='utf-8'));records={r['term']:r for r in manifest['semesters']}
    today=datetime.now(ZoneInfo('Asia/Seoul')).date();errors=[]
    with requests.Session() as s:
        s.headers.update({'User-Agent':'SNU-Earth-Graduation-SourceCheck/1.0','Referer':SOURCE})
        s.get('https://sugang.snu.ac.kr/sugang/co/co010.action',timeout=(5,30)).raise_for_status()
        for year,term in target_terms(today,calendar):
            key=f'{year}-{term}';path=folder/f'{key}.json'
            try:
                old=json.loads(path.read_text(encoding='utf-8'))['items'] if path.exists() else []
                result=fetch(s,year,term,old)
                if result is None:print(f'{key}: unpublished/empty, retained validated catalog');continue
                courses,required=result
                if old and len(courses)<len(old)*.7:raise ValueError('Unexpected catalog shrinkage')
                payload=json.dumps(dict(schemaVersion=1,term=key,items=courses),ensure_ascii=False,separators=(',',':'))+'\n'
                path.write_text(payload,encoding='utf-8',newline='\n')
                records[key]=dict(term=key,count=len(courses),file=path.name,sha256=hashlib.sha256(payload.encode()).hexdigest())
                timetable['semesters'][key]=dict(items=required,sourceDate=today.isoformat())
                print(f'{key}: validated {len(courses)} official courses and {len(required)} department required courses')
            except Exception as error:errors.append(key);print(f'{key}: retained prior data ({type(error).__name__})')
    manifest['semesters']=sorted(records.values(),key=lambda r:r['term']);manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    timetable_path.write_text(json.dumps(timetable,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    (ROOT/'web/department-timetable-data.js').write_text('globalThis.SNUDepartmentTimetable='+json.dumps(timetable,ensure_ascii=False)+';\n',encoding='utf-8',newline='\n')
    if errors:raise RuntimeError('Official course update failed: '+','.join(errors))

if __name__=='__main__':main()
