import sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from audit_public_assets import issues,audit
from update_course_catalog import parse,HEADERS

class Sheet:
 def __init__(self):
  row=['']*24
  for i,v in {0:'전필',2:'지구과학교육과',3:'학사',4:'2학년',5:'721.222',6:'001',7:'실험',9:'3',12:'화(09:00~10:50)/목(14:00~15:50)',14:'13-101/13-102',15:'교수',23:'설강'}.items():row[i]=v
  self.rows=[['']*24,['년도 : 2027학년도, 학기 : 1학기,']+['']*23,HEADERS[:],row];self.nrows=4;self.ncols=24
 def row_values(self,i):return self.rows[i]
 def cell_value(self,i,j):return self.rows[i][j]

class AlphaTests(unittest.TestCase):
 def test_secrets_are_blocked_without_printing_values(self):
  self.assertIn('secret API key',issues(b'sb_secret_'+b'a'*30))
  self.assertEqual(issues(b'sb_publishable_'+b'a'*30),[])
 def test_private_artifact_stops_packaging(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);(root/'web').mkdir();(root/'web/report.pdf').write_bytes(b'%PDF-test')
   self.assertTrue(audit(root))
 def test_course_export_preserves_saved_section_identity_and_rooms(self):
  courses,required=parse(Sheet(),2027,'1',1,[dict(code='721.222',section='001',id='saved-id')])
  self.assertEqual(courses[0]['academicCareer'],'학사')
  self.assertEqual(courses[0]['id'],'saved-id');self.assertEqual([m['room'] for m in required[0]['meetings']],['13-101','13-102'])
  for y,t,n in [(2026,'1',1),(2027,'2',1),(2027,'1',2)]:
   with self.assertRaises(ValueError):parse(Sheet(),y,t,n,[])
 def test_course_export_preserves_graduate_career_and_rejects_unknown_career(self):
  sheet=Sheet();sheet.rows[3][3]='석사'
  courses,required=parse(sheet,2027,'1',1,[])
  self.assertEqual(courses[0]['category'],'전필');self.assertEqual(courses[0]['academicCareer'],'석사');self.assertEqual(required,[])
  sheet.rows[3][3]=''
  with self.assertRaises(ValueError):parse(sheet,2027,'1',1,[])

if __name__=='__main__':unittest.main()
