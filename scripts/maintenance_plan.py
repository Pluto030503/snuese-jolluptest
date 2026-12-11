"""Deterministic Seoul-time weekday plan; no external services or AI."""
import hashlib
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

KST=ZoneInfo('Asia/Seoul')

def weekday_bucket(url):
    return int.from_bytes(hashlib.sha256(url.encode()).digest()[:4],'big') % 7

def plan(now=None):
    now=(now or datetime.now(KST)).astimezone(KST)
    day=now.weekday()
    return {'date':now.date().isoformat(),'weekday':str(day),
            'courses':str(day in (0,3,5)).lower(),
            'programs':str(day in (1,4)).lower(),
            'faculty':str(day in (2,6)).lower(),
            'sources':str(day in (0,3)).lower(),
            'deadline':str(int(now.replace(hour=4,minute=50,second=0,microsecond=0).timestamp()))}

def select_references(refs, old, now=None, all_sources=False):
    now=(now or datetime.now(KST)).astimezone(KST)
    if all_sources:return sorted(refs,key=lambda r:(old.get(r[0],{}).get('checkedAt',''),r[0]))
    today=[r for r in refs if weekday_bucket(r[0])==now.weekday()]
    backlog=[]
    for item in refs:
        row=old.get(item[0],{})
        if weekday_bucket(item[0])==now.weekday():continue
        stamp=row.get('deferredAt') or row.get('checkedAt')
        if not stamp:continue
        try:age=now-datetime.fromisoformat(stamp).astimezone(KST)
        except (ValueError,TypeError):continue
        if row.get('deferredAt') or age>timedelta(days=8):backlog.append(item)
    key=lambda r:(old.get(r[0],{}).get('deferredAt') or old.get(r[0],{}).get('checkedAt',''),r[0])
    return sorted(backlog,key=key)[:30]+sorted(today,key=lambda r:(old.get(r[0],{}).get('checkedAt',''),r[0]))

if __name__=='__main__':
    now=datetime.now(KST)
    if os.environ.get('GITHUB_EVENT_NAME')=='schedule' and not(now.hour==4 and now.minute<40):
        raise SystemExit('Scheduled update arrived too late for the maintenance window')
    values=plan(now)
    # Manual runs have a 45-minute budget even when invoked outside maintenance.
    if os.environ.get('GITHUB_EVENT_NAME')!='schedule':values['deadline']=str(int((now+timedelta(minutes=45)).timestamp()))
    text=''.join(f'{k}={v}\n' for k,v in values.items())
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as out:out.write(text)
    print(text,end='')
