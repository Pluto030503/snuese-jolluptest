"""One harmless database RPC per daily server run. No accounts or AI calls."""
import json
import re
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT=Path(__file__).resolve().parents[1]

def configuration():
    source=(ROOT/'web/account-config.js').read_text(encoding='utf-8')
    match=re.search(r'globalThis[.]SNUAccountConfig\s*=\s*(\{[^;]+\})\s*;',source)
    if not match:raise ValueError('Public project configuration unavailable')
    config=json.loads(match[1])
    if not re.fullmatch(r'https://[a-z0-9-]+[.]supabase[.]co',config['url']) or not config['publishableKey'].startswith('sb_publishable_'):
        raise ValueError('Expected a public project URL and publishable key')
    return config

def ping(config, opener=urlopen):
    request=Request(config['url']+'/rest/v1/rpc/heartbeat_rpc',data=b'{}',method='POST',
                    headers={'apikey':config['publishableKey'],'Content-Type':'application/json','User-Agent':'SNU-Graduation-HealthCheck/1.0'})
    with opener(request,timeout=20) as response:
        raw=response.read(1024)
        if response.status!=200 or json.loads(raw)!=1:raise ValueError('Unexpected database health response')

def main():
    config=configuration()
    for attempt in range(3):
        try:ping(config);print('PASS: database heartbeat returned 1; no accounts or records created');return
        except HTTPError as error:
            if error.code not in (408,429,500,502,503,504) or attempt==2:
                raise SystemExit(f'Database heartbeat failed (HTTP {error.code}); check the project status') from None
        except (URLError,TimeoutError,ValueError):
            if attempt==2:raise SystemExit('Database heartbeat failed; check the project status') from None
        time.sleep(10*(attempt+1))

if __name__=='__main__':main()
