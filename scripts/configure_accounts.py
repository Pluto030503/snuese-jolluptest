"""Write public Supabase connection settings; reject all server-only keys."""
import argparse
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--url',required=True)
    parser.add_argument('--publishable-key',required=True)
    args=parser.parse_args()
    url=args.url.rstrip('/')
    if not re.fullmatch(r'https://[a-z0-9-]+\.supabase\.co',url):
        raise SystemExit('Use the HTTPS Supabase project URL.')
    key=args.publishable_key
    safe=key.startswith('sb_publishable_')
    if not safe:
        try:
            data=key.split('.')[1]
            safe=json.loads(base64.urlsafe_b64decode(data+'='*(-len(data)%4)))['role']=='anon'
        except (ValueError,KeyError,IndexError):
            safe=False
    if not safe:
        raise SystemExit('Only a publishable/anon key is allowed. Never use a secret/service-role key.')
    (ROOT/'web/account-config.js').write_text('// Public browser configuration. No server secrets.\n'+'globalThis.SNUAccountConfig='+json.dumps(dict(url=url,publishableKey=key))+';\n',encoding='utf-8')
    print('Public connection settings written. Rebuild the site package after configuring the backend.')


if __name__=='__main__':
    main()
