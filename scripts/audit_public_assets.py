"""Fail packaging/deployment on private artifacts or high-confidence exposed secrets."""
import base64
import json
import re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
APPROVED_PDFS={'sources/earth-2026.pdf','sources/gender-education-2021.pdf','sources/gender-education-2022.pdf','assets/brand/License-OhsquareAir.pdf'}
ROOT_JSON={'academic-calendar.json','all-source-checks.json','database-metadata.json','earth-2026.json','gender-education-sources.json','grading-policy.json','notice-state.json','notices.json','program-catalog.json','program-rules.json','source-checks.json','transcript-template.json'}
PATTERNS=[('secret API key',re.compile(rb'\bsb_secret_[A-Za-z0-9_-]{16,}')),
          ('GitHub credential',re.compile(rb'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})')),
          ('private key',re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----')),
          ('cloud access key',re.compile(rb'\bAKIA[A-Z0-9]{16}\b')),
          ('database password URI',re.compile(rb'postgres(?:ql)?://[^\s:/]+:[^\s@<>]{8,}@'))]

def issues(raw):
    result=[name for name,pattern in PATTERNS if pattern.search(raw)]
    for match in re.finditer(rb'eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+',raw):
        try:
            value=match[1];payload=json.loads(base64.urlsafe_b64decode(value+b'='*(-len(value)%4)))
            if payload.get('role') in ('service_role','supabase_admin'):result.append('privileged JWT')
        except (ValueError,UnicodeDecodeError):pass
    return sorted(set(result))

def audit(root=ROOT):
    findings=[]
    for path in (root/'web').rglob('*'):
        relative=path.relative_to(root/'web').as_posix()
        if path.is_symlink():findings.append((relative,'symlink'));continue
        if not path.is_file():continue
        if any(part.lower() in ('.git','tmp','raw','node_modules','output','__pycache__') for part in path.relative_to(root/'web').parts) or path.name.startswith('.env'):
            findings.append((relative,'private directory/configuration'))
        if path.suffix.lower() in ('.sqlite','.sqlite3','.db','.xlsx','.xls','.csv','.zip','.log','.pem','.key'):
            findings.append((relative,'unapproved private/bulk artifact'))
        if path.suffix.lower()=='.pdf' and relative not in APPROVED_PDFS and not relative.startswith('sources/updates/'):
            findings.append((relative,'unapproved PDF'))
        raw=path.read_bytes()
        if path.suffix.lower() in ('.js','.mjs','.json','.webmanifest','.svg','.html','.css','.txt','.md'):
            findings.extend((relative,reason) for reason in issues(raw))
        if path.suffix=='.json':
            approved=(relative in {'data/'+name for name in ROOT_JSON}
                or relative in {'vendor/pdfjs/version.json','vendor/tesseract/version.json','data/courses/manifest.json','data/courses/metadata.json','data/department/faculty.json','data/department/timetable.json','data/campus/buildings.json','data/campus/summary.json','data/campus/travel-matrix.json'}
                or re.fullmatch(r'data/courses/20\d{2}-(?:1|2|summer|winter)\.json',relative))
            if not approved:findings.append((relative,'unreviewed JSON destination'))
            data=json.loads(raw)
            if isinstance(data,dict) and isinstance(data.get('profile'),dict) and (data.get('grades') or data.get('courses')):
                findings.append((relative,'student record payload'))
            if relative.startswith('data/courses/') and isinstance(data,dict) and isinstance(data.get('items'),list):
                if any(isinstance(row,dict) and any(k in row for k in ('grade','studentId','studentName','encrypted_payload')) for row in data['items']):findings.append((relative,'student fields in public course catalog'))
    return findings

def main():
    findings=audit()
    if findings:
        for path,reason in findings:print(f'BLOCKED: {path}: {reason}')
        raise SystemExit('Public asset audit failed; no artifact should be published')
    print('PASS: reviewed public assets contain no blocked artifacts or recognized server secrets')

def audit_archive(path):
    """Check every packaged source too; never print a matched secret value."""
    from zipfile import ZipFile
    findings=[];seen=set()
    with ZipFile(path) as archive:
        for entry in archive.infolist():
            name=entry.filename
            if name in seen or name.startswith(('/', '\\')) or '..' in Path(name).parts:
                findings.append((name,'unsafe/duplicate archive path'))
            seen.add(name)
            if not name.startswith(('web/','scripts/','docs/','tests/','supabase/','.github/workflows/')):
                findings.append((name,'unapproved archive destination'))
            if entry.external_attr >> 16 & 0o170000 == 0o120000:
                findings.append((name,'archive symlink'))
            if Path(name).suffix.lower() in ('.js','.mjs','.cjs','.ts','.sql','.py','.json','.webmanifest','.svg','.html','.css','.md','.yml','.yaml','.txt'):
                findings.extend((name,reason) for reason in issues(archive.read(entry)))
    if findings:
        for name,reason in findings:print(f'BLOCKED: {name}: {reason}')
        raise SystemExit('Public archive audit failed')
    print(f'PASS: {len(seen)} archive entries reviewed for paths and recognized server secrets')

if __name__=='__main__':main()
