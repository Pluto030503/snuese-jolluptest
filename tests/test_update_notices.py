import sys
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
from update_notices import digest, update, retained

NOW=datetime(2026,12,11,12,tzinfo=timezone.utc)
def dataset(title, value, publish=True): return dict(title=title,fingerprint=digest(value),publish=publish)

class NoticeTests(unittest.TestCase):
    def test_first_install_is_a_baseline_not_an_update(self):
        state,data=update({},[],{'earth':dataset('지구과학교육과 졸업요건',1)},NOW)
        self.assertEqual(data['items'],[])
        self.assertEqual(update(state,[],{'earth':dataset('지구과학교육과 졸업요건',1)},NOW)[1]['items'],[])

    def test_applied_changes_new_terms_and_reruns(self):
        old={'earth':dataset('지구과학교육과 졸업요건',1)}
        state,_=update({},[],old,NOW)
        current={'earth':dataset('지구과학교육과 졸업요건',2),
                 'courses:2027-1':dataset('2027년 1학기 수강편람',[1])}
        state,data=update(state,[],current,NOW)
        self.assertEqual({n['content'] for n in data['items']},{'지구과학교육과 졸업요건 업데이트','2027년 1학기 수강편람 업데이트'})
        self.assertEqual(update(state,data['items'],current,NOW+timedelta(days=1))[1]['items'],data['items'])

    def test_polling_dates_do_not_make_fake_updates(self):
        a={'checkedAt':'2026-01-01','items':[{'name':'교수','lastSeen':'2026-01-01'}]}
        b={'checkedAt':'2026-12-11','items':[{'name':'교수','lastSeen':'2026-12-11'}]}
        self.assertEqual(digest(a),digest(b))
        self.assertNotEqual(digest(a),digest({**a,'items':[{'name':'새 교수'}]}))

    def test_expiry_is_calendar_five_years_including_leap_day(self):
        make=lambda stamp:dict(id=stamp,content='이수규정 업데이트',createdAt=stamp)
        old=make('2021-12-11T12:00:00+00:00')
        fresh=make('2021-12-11T12:00:01+00:00')
        self.assertEqual(retained([old,fresh],NOW),[fresh])
        leap=make('2024-02-29T12:00:00+00:00')
        self.assertEqual(retained([leap],datetime(2029,2,28,12,tzinfo=timezone.utc)),[])

    def test_unpublished_empty_future_term_is_not_announced(self):
        state,_=update({},[],{},NOW)
        state,data=update(state,[],{'courses:2027-1':dataset('2027년 1학기 수강편람',[],False)},NOW)
        self.assertEqual(data['items'],[])
        _,data=update(state,[],{'courses:2027-1':dataset('2027년 1학기 수강편람',[1])},NOW)
        self.assertEqual(len(data['items']),1)

if __name__=='__main__':unittest.main()
