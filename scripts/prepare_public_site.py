"""Build a lossless public copy; never modify source data or user storage."""
import hashlib
import json
import math
import os
import re
import shutil
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote,urlsplit
from audit_public_assets import audit

ROOT=Path(__file__).resolve().parents[1]
COMPACT=frozenset({'data/program-catalog.json','data/academic-calendar.json',
 'data/all-source-checks.json','data/source-checks.json','data/notices.json',
 'data/department/faculty.json','data/department/timetable.json',
 'data/earth-2026.json','data/program-rules.json'})
MIRRORS=(('program-catalog.json','program-catalog.js','SNUProgramCatalog'),
 ('academic-calendar.json','academic-calendar-data.js','SNUAcademicCalendarData'),
 ('department/faculty.json','department-faculty-data.js','SNUDepartmentFaculty'),
 ('department/timetable.json','department-timetable-data.js','SNUDepartmentTimetable'),
 ('notices.json','notices-data.js','SNUSiteNotices'),
 ('source-checks.json','source-checks-data.js','SNUSourceChecks'),
 ('database-metadata.json','database-metadata.js','SNUDatabaseMetadata'),
 ('earth-2026.json','rules-data.js','EarthGraduationRules'),
 ('program-rules.json','program-rules-data.js','SNUProgramRulesData'))

def unique_object(pairs):
    result={}
    for key,value in pairs:
        if key in result:raise ValueError('Duplicate JSON object key')
        result[key]=value
    return result

def read_json(raw):
    def invalid(value):raise ValueError('Non-finite JSON number')
    def finite(value):
        number=float(value)
        if not math.isfinite(number):raise ValueError('Non-finite JSON number')
        return number
    return json.loads(raw,object_pairs_hook=unique_object,parse_constant=invalid,
                      parse_int=lambda value:-0.0 if value=='-0' else int(value),parse_float=finite)

def semantic(value):
    return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')

def snapshot(web):
    return {p.relative_to(web).as_posix():hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(web.rglob('*')) if p.is_file()}

class AssetLinks(HTMLParser):
    def __init__(self):super().__init__();self.assets=[]
    def handle_starttag(self,tag,attributes):
        attrs=dict(attributes)
        key='src' if tag in ('script','img') else 'href' if tag=='link' else None
        if key and attrs.get(key):self.assets.append(attrs[key])

def validate(web):
    # Parse all public JSON strictly; invalid/truncated/ambiguous files block release.
    for path in web.rglob('*.json'):read_json(path.read_bytes())
    catalogs=web/'data/courses';manifest=read_json((catalogs/'manifest.json').read_bytes())
    terms=set();total=0
    for row in manifest['semesters']:
        term=row['term'];name=row['file']
        if not re.fullmatch(r'20\d{2}-(?:1|2|summer|winter)',term) or term in terms or name!=term+'.json':raise ValueError('Invalid/duplicate catalog manifest term')
        terms.add(term);raw=(catalogs/name).read_bytes();data=read_json(raw);items=data['items']
        if data['term']!=term or len(items)!=row['count'] or hashlib.sha256(raw).hexdigest()!=row['sha256']:raise ValueError('Catalog count, term or hash mismatch: '+term)
        identities=[(r['code'],r['section']) for r in items]
        if len(set(identities))!=len(identities):raise ValueError('Duplicate course section: '+term)
        for item in items:
            if any(not isinstance(item.get(key),str) or not item[key] for key in ('id','code','section','name')):raise ValueError('Invalid course identity: '+term)
            credit=item.get('credits')
            if credit is not None and (type(credit) not in (int,float) or not math.isfinite(credit) or credit<0):raise ValueError('Invalid course credit: '+term)
        total+=len(items)
    mirrors=0
    for relative,script,variable in MIRRORS:
        data=web/'data'/relative
        if not data.exists():continue
        text=(web/script).read_text(encoding='utf-8')
        match=re.search(r'globalThis\.'+variable+r'\s*=\s*(\{.*\});?\s*$',text,re.S)
        if not match and variable=='SNUProgramCatalog':match=re.search(r'const data=(\{.*\});\s*root\.SNUProgramCatalog=data;',text,re.S)
        if not match and variable=='EarthGraduationRules':match=re.search(r'const data\s*=\s*(\{.*\});\s*if\(typeof module',text,re.S)
        if not match and variable=='SNUProgramRulesData':match=re.search(r'const data\s*=\s*(\{.*\});\s*root\.SNUProgramRulesData=data;',text,re.S)
        if not match or semantic(read_json(match[1]))!=semantic(read_json(data.read_bytes())):raise ValueError('Bundled data differs from JSON: '+relative)
        mirrors+=1
    linked=AssetLinks();linked.feed((web/'index.html').read_text(encoding='utf-8'))
    for value in linked.assets:
        parts=urlsplit(value)
        if parts.scheme or parts.netloc:continue
        path=(web/unquote(parts.path)).resolve()
        if not path.is_relative_to(web.resolve()) or not path.is_file():raise ValueError('Missing/unsafe linked asset: '+value)
    findings=audit(web.parent)
    if findings:raise ValueError('Public asset audit failed: '+repr(findings))
    return {'catalogs':len(terms),'courses':total,'linkedAssets':len(linked.assets),'mirrors':mirrors}

def prepare(root=ROOT):
    web=root/'web';checks=validate(web);before=snapshot(web)
    temp=root/'tmp';temp.mkdir(exist_ok=True)
    build=Path(tempfile.mkdtemp(prefix='public-build-',dir=temp));output=build/'web'
    shutil.copytree(web,output)
    saved=0;packed=[]
    for relative in sorted(COMPACT):
        path=output/relative
        if not path.exists():continue
        raw=path.read_bytes();data=read_json(raw)
        compact=json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8')+b'\n'
        if semantic(data)!=semantic(read_json(compact)):raise ValueError('JSON packing changed data: '+relative)
        if len(compact)<len(raw):path.write_bytes(compact);saved+=len(raw)-len(compact);packed.append(relative)
    if snapshot(web)!=before:raise ValueError('Source files changed while preparing release')
    after=snapshot(output)
    if before.keys()!=after.keys():raise ValueError('Release file inventory changed')
    for relative in before:
        if before[relative]==after[relative]:continue
        if relative not in COMPACT or semantic(read_json((web/relative).read_bytes()))!=semantic(read_json((output/relative).read_bytes())):
            raise ValueError('Unexpected release change: '+relative)
    if validate(output)!=checks:raise ValueError('Release validation changed after packing')
    report={**checks,'files':len(before),'bytesSaved':saved,'packed':packed,'sourceUnchanged':True}
    (build/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    return output,report

def main():
    output,report=prepare();print(json.dumps(report,ensure_ascii=True))
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as handle:handle.write('site_path='+output.relative_to(ROOT).as_posix()+'\n')
    print('Verified public build: '+output.relative_to(ROOT).as_posix())

if __name__=='__main__':main()
