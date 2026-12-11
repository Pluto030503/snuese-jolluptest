"""Check every recorded public reference sequentially with conditional requests."""
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone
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
    if soup.select_one('input[type="password"]'):raise ValueError('Sign-in required')
    for el in soup.select('script,style,nav,header,footer,form'):el.decompose()
    body=soup.select_one('main,article,.entry-content') or soup
    text=' '.join(body.get_text(' ',strip=True).split())
    if len(text)<80:raise ValueError('Incomplete document')
    links=sorted(a['href'] for a in body.select('a[href]'))
    return (text+'\n'+'\n'.join(links)).encode()

def main():
    path=ROOT/'web/data/all-source-checks.json'
    previous=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    old={r['url']:r for r in previous.get('items',[])};new_only='--new-only' in sys.argv;retry='--retry-unavailable' in sys.argv;rows=[r for r in old.values() if not retry or r.get('status')!='unavailable'] if new_only or retry else []
    delay=max(3,float(os.environ.get('SOURCE_REQUEST_GAP','8')))
    deadline=float(os.environ.get('UPDATE_DEADLINE_EPOCH',str(time.time()+45*60)))
    blocked=set()
    with requests.Session() as s:
        s.headers['User-Agent']='SNU-Earth-Graduation-SourceCheck/1.0'
        # Unvisited/deferred entries go first. This preserves progress across the
        # one-hour window instead of repeatedly checking only the first hosts.
        ordered=sorted(references(),key=lambda item:(old.get(item[0],{}).get('checkedAt',''),item[0]))
        for url,title in ordered:
            if new_only and url in old:continue
            if retry and old.get(url,{}).get('status')!='unavailable':continue
            prior=old.get(url,{})
            if urlparse(url).hostname in blocked:
                rows.append({**prior,'url':url,'title':title,'checkedAt':datetime.now(timezone.utc).isoformat(timespec='seconds'),'status':'unavailable','reason':'host_cooldown'});continue
            if time.time()+20>=deadline:
                rows.append({**prior,'url':url,'title':title,'status':'deferred'});continue
            time.sleep(delay);headers={}
            if prior.get('etag'):headers['If-None-Match']=prior['etag']
            if prior.get('lastModified'):headers['If-Modified-Since']=prior['lastModified']
            row={**prior,'url':url,'title':title,'checkedAt':datetime.now(timezone.utc).isoformat(timespec='seconds')}
            try:
                with s.get(url,headers=headers,timeout=(3,10),stream=True) as response:
                    row['httpStatus']=response.status_code
                    if response.status_code in (403,429,503):blocked.add(urlparse(url).hostname)
                    if response.status_code==304:row['status']='unchanged'
                    else:
                        response.raise_for_status();chunks=[];size=0
                        for chunk in response.iter_content(65536):
                            size+=len(chunk)
                            if size>32*1024*1024:raise ValueError('Document too large')
                            chunks.append(chunk)
                        sha=hashlib.sha256(normalized(b''.join(chunks),response.headers.get('content-type',''))).hexdigest()
                        row.update(status='changed' if prior.get('fingerprint') and prior['fingerprint']!=sha else 'unchanged',fingerprint=sha,etag=response.headers.get('etag'),lastModified=response.headers.get('last-modified'))
                    row.pop('reason',None)
            except (requests.RequestException,ValueError) as error:
                row['status']='unavailable'
                row['reason']='requires_login' if 'Sign-in required' in str(error) else 'access_restricted' if row.get('httpStatus') in (401,403) else 'rate_limited' if row.get('httpStatus')==429 else 'timeout' if isinstance(error,requests.Timeout) else 'fetch_or_parse_failed'
            rows.append(row)
    data=dict(schemaVersion=1,items=rows)
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    print(f'Reference checks: {len(rows)}; changed: {sum(r["status"]=="changed" for r in rows)}; unavailable: {sum(r["status"]=="unavailable" for r in rows)}; deferred: {sum(r["status"]=="deferred" for r in rows)}')
    # Deferred work is persisted and prioritized on the following run.

if __name__=='__main__':main()
