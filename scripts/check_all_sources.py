"""Check every recorded public reference sequentially with conditional requests."""
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone
from maintenance_plan import select_references, KST, weekday_bucket
from pathlib import Path
from urllib.parse import urldefrag,urlparse
import requests
from bs4 import BeautifulSoup

ROOT=Path(__file__).resolve().parents[1]

def references(root=ROOT):
    found={}
    def walk(v,title='기준 자료'):
        if isinstance(v,dict):
            title=str(v.get('title') or v.get('name') or title)
            for key,value in v.items():
                if key in ('url','source') and isinstance(value,str) and value.startswith(('https://','http://')):
                    url=urldefrag(value)[0];parts=urlparse(url)
                    if not parts.username and not parts.password and parts.hostname not in ('localhost','127.0.0.1','::1') and parts.hostname!='sugang.snu.ac.kr':found.setdefault(url,title)
                elif isinstance(value,(list,dict)):walk(value,title)
        elif isinstance(v,list):
            for row in v:walk(row,title)
    walk(json.loads((root/'scripts/site_data_sources.json').read_text(encoding='utf-8')))
    archive_registry=root/'scripts/archived_source_links.json'
    if archive_registry.exists():walk(json.loads(archive_registry.read_text(encoding='utf-8')))
    for path in sorted((root/'web/data').rglob('*.json')):
        if path.name in ('notices.json','notice-state.json','all-source-checks.json'):
            continue
        walk(json.loads(path.read_text(encoding='utf-8')))
    return sorted(found.items())

def normalized(raw,content_type):
    if raw.lstrip().startswith(b'%PDF-') or 'pdf' in content_type:return raw
    if 'html' not in content_type:return raw
    soup=BeautifulSoup(raw,'html.parser')
    body=soup.select_one('main,article,.entry-content,.xe_content,#content')
    passwords=soup.select('input[type="password"]')
    if passwords and (body is None or any(any(parent is body for parent in field.parents) for field in passwords)):
        raise ValueError('Sign-in required or authentication form inside source body')
    for el in soup.select('script,style,nav,header,footer,form'):el.decompose()
    body=body or soup
    text=' '.join(body.get_text(' ',strip=True).split())
    if len(text)<80:raise ValueError('Incomplete document')
    links=sorted(a['href'] for a in body.select('a[href]'))
    return (text+'\n'+'\n'.join(links)).encode()

def main():
    path=ROOT/'web/data/all-source-checks.json'
    previous=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    old={r['url']:r for r in previous.get('items',[])}
    new_only='--new-only' in sys.argv;retry='--retry-unavailable' in sys.argv
    refs=references();now=datetime.now(KST)
    selected=select_references(refs,old,now,all_sources='--all' in sys.argv or new_only or retry)
    if new_only:selected=[r for r in selected if r[0] not in old]
    if retry:selected=[r for r in selected if old.get(r[0],{}).get('status')=='unavailable']
    if '--plan-only' in sys.argv:
        print(json.dumps({'total':len(refs),'selected':len(selected),'weekday':now.weekday(),'weeklyBuckets':[sum(weekday_bucket(u)==d for u,_ in refs) for d in range(7)]}));return
    rows_by_url={u:{**old.get(u,{}),'url':u,'title':t} for u,t in refs}
    for row in rows_by_url.values():row.setdefault('status','deferred')
    delay=max(3,float(os.environ.get('SOURCE_REQUEST_GAP','8')))
    deadline=float(os.environ.get('UPDATE_DEADLINE_EPOCH',str(time.time()+45*60)))
    blocked=set();attempted=0;deferred=0
    with requests.Session() as s:
        s.headers['User-Agent']='SNU-Earth-Graduation-SourceCheck/1.0'
        for url,title in selected:
            prior=old.get(url,{})
            if urlparse(url).hostname in blocked:
                rows_by_url[url]={**prior,'url':url,'title':title,'checkedAt':datetime.now(timezone.utc).isoformat(timespec='seconds'),'status':'unavailable','reason':'host_cooldown'};continue
            if time.time()+delay+15>=deadline:
                rows_by_url[url]={**prior,'url':url,'title':title,'status':'deferred','deferredAt':prior.get('deferredAt') or datetime.now(timezone.utc).isoformat(timespec='seconds')};deferred+=1;continue
            time.sleep(delay);headers={};attempted+=1
            if prior.get('etag'):headers['If-None-Match']=prior['etag']
            if prior.get('lastModified'):headers['If-Modified-Since']=prior['lastModified']
            row={**prior,'url':url,'title':title,'checkedAt':datetime.now(timezone.utc).isoformat(timespec='seconds')}
            row.pop('deferredAt',None)
            try:
                with s.get(url,headers=headers,timeout=(3,10),stream=True) as response:
                    row['httpStatus']=response.status_code
                    if response.status_code in (401,403,429,503):blocked.add(urlparse(url).hostname)
                    if response.status_code==304:row['status']='unchanged'
                    else:
                        response.raise_for_status();chunks=[];size=0
                        for chunk in response.iter_content(65536):
                            if time.time()>=deadline:raise requests.Timeout('Maintenance deadline reached')
                            size+=len(chunk)
                            if size>32*1024*1024:raise ValueError('Document too large')
                            chunks.append(chunk)
                        sha=hashlib.sha256(normalized(b''.join(chunks),response.headers.get('content-type',''))).hexdigest()
                        row.update(status='changed' if prior.get('fingerprint') and prior['fingerprint']!=sha else 'unchanged',fingerprint=sha,etag=response.headers.get('etag'),lastModified=response.headers.get('last-modified'))
                    row.pop('reason',None)
            except (requests.RequestException,ValueError) as error:
                row['status']='unavailable'
                row['reason']='requires_login' if 'Sign-in required' in str(error) else 'access_restricted' if row.get('httpStatus') in (401,403) else 'rate_limited' if row.get('httpStatus')==429 else 'timeout' if isinstance(error,requests.Timeout) else 'fetch_or_parse_failed'
            rows_by_url[url]=row
    rows=[rows_by_url[u] for u in sorted(rows_by_url)]
    run=dict(date=now.date().isoformat(),weekday=now.weekday(),selected=len(selected),attempted=attempted,deferredThisRun=deferred)
    data=dict(schemaVersion=1,lastRun=run,items=rows)
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    print(f'Daily selection: {len(selected)}; attempted: {attempted}; remaining in this selection: {deferred}')
    print(f'Reference checks: {len(rows)}; changed: {sum(r["status"]=="changed" for r in rows)}; unavailable: {sum(r["status"]=="unavailable" for r in rows)}; deferred: {sum(r["status"]=="deferred" for r in rows)}')
    # Deferred work is persisted and prioritized on the following run.

if __name__=='__main__':main()
