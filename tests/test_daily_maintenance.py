import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime,timedelta,timezone
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import check_all_sources as checker
from maintenance_plan import KST,plan,select_references,weekday_bucket
from keep_supabase_alive import configuration,ping

class DailyMaintenanceTests(unittest.TestCase):
 def test_public_regulation_body_is_not_blocked_by_a_separate_login_widget(self):
  for wrapper in ['<div class="xe_content">{}</div>','<section id="content">{}</section>','<main>{}</main>']:
   with self.subTest(wrapper=wrapper):
    document=wrapper.format('<p>'+'Public graduation requirements and course rules. '*4+'</p><a href="rules.pdf">Rules</a>')
    raw=(document+'<form><input type="password" name="password"></form>').encode()
    normalized=checker.normalized(raw,'text/html')
    self.assertIn(b'Public graduation requirements',normalized);self.assertIn(b'rules.pdf',normalized)
 def test_authentication_inside_document_body_is_not_saved_as_regulations(self):
  raw=b'<main><p>'+b'Login instructions '*20+b'</p><form><input type="password"></form></main>'
  with self.assertRaisesRegex(ValueError,'Sign-in'):checker.normalized(raw,'text/html')
 def test_password_page_without_an_identified_document_remains_unavailable(self):
  raw=b'<form><input type="password"></form><div>'+b'Generic footer text '*20+b'</div>'
  with self.assertRaisesRegex(ValueError,'Sign-in'):checker.normalized(raw,'text/html')
 def test_week_partitions_every_reference_once_and_keeps_assignment(self):
  refs=checker.references();monday=datetime(2026,12,14,4,tzinfo=KST)
  groups=[select_references(refs,{},monday+timedelta(days=d)) for d in range(7)]
  flat=[u for g in groups for u,_ in g]
  self.assertEqual(len(flat),len(set(flat)));self.assertEqual(set(flat),{u for u,_ in refs})
  self.assertLess(max(map(len,groups)),320)
 def test_seoul_midnight_and_saturday_course_refresh(self):
  saturday=datetime(2026,12,11,19,tzinfo=timezone.utc)
  p=plan(saturday);self.assertEqual(p['weekday'],'5');self.assertEqual(p['courses'],'true');self.assertEqual(p['programs'],'false')
  self.assertEqual(datetime.fromtimestamp(int(p['deadline']),KST).strftime('%H:%M'),'04:50')
 def test_deferred_work_precedes_today_and_backlog_is_bounded(self):
  now=datetime(2026,12,14,4,tzinfo=KST);refs=[(f'https://unit.invalid/{i}','test') for i in range(500)]
  old={u:{'deferredAt':(now-timedelta(days=1)).isoformat()} for u,_ in refs if weekday_bucket(u)!=0}
  chosen=select_references(refs,old,now);backlog=[u for u,_ in chosen if weekday_bucket(u)!=0]
  self.assertEqual(len(backlog),30);self.assertEqual([u for u,_ in chosen[:30]],backlog)
 def test_deadline_preserves_other_days_and_marks_only_due_entries(self):
  day=datetime.now(KST).weekday();refs=[(f'https://unit.invalid/{i}','test') for i in range(40)]
  today=next(r for r in refs if weekday_bucket(r[0])==day);other=next(r for r in refs if weekday_bucket(r[0])!=day)
  row={'url':other[0],'title':'test','status':'unchanged','fingerprint':'preserved','checkedAt':datetime.now(KST).isoformat()}
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);path=root/'web/data/all-source-checks.json';path.parent.mkdir(parents=True);path.write_text(json.dumps({'items':[row]}))
   with patch.object(checker,'ROOT',root),patch.object(checker,'references',return_value=[today,other]),patch.dict(os.environ,{'UPDATE_DEADLINE_EPOCH':'0'}),contextlib.redirect_stdout(io.StringIO()):checker.main()
   result=json.loads(path.read_text(encoding='utf-8'));rows={r['url']:r for r in result['items']}
   self.assertEqual(rows[other[0]],row);self.assertEqual(rows[today[0]]['status'],'deferred');self.assertIn('deferredAt',rows[today[0]]);self.assertEqual(result['lastRun']['attempted'],0)
 def test_heartbeat_sends_no_user_identity_or_record(self):
  class Response:
   status=200
   def read(self,n):return b'1'
   def __enter__(self):return self
   def __exit__(self,*args):pass
  def opener(request,timeout):
   self.assertTrue(request.full_url.endswith('/rest/v1/rpc/heartbeat_rpc'));self.assertEqual(request.data,b'{}');self.assertNotIn('Authorization',request.headers);self.assertEqual(timeout,20);return Response()
  ping(configuration(),opener)
 def test_retired_dummy_policy_is_not_in_current_account_code(self):
  root=Path(__file__).resolve().parents[1];source=(root/'supabase/functions/accounts/index.ts').read_text(encoding='utf-8')
  self.assertNotIn('simulator_dummy',source);self.assertNotIn('dummy_identity',source)
  migration=(root/'supabase/migrations/202612110004_heartbeat_replace_dummies.sql').read_text(encoding='utf-8')
  self.assertIn('cron.unschedule',migration);self.assertIn('security invoker',migration);self.assertNotIn('delete from auth.users',migration.lower())

if __name__=='__main__':unittest.main()
