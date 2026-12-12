import hashlib
import json
import math
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from prepare_public_site import prepare,read_json,snapshot

class PublicBuildTests(unittest.TestCase):
 def fixture(self,root):
  web=root/'web';folder=web/'data/courses';folder.mkdir(parents=True)
  raw=b'{"term":"2026-2","items":[{"id":"test","name":"test","code":"721.001","section":"001","credits":3}]}\n'
  (folder/'2026-2.json').write_bytes(raw)
  (folder/'manifest.json').write_text(json.dumps({'semesters':[{'term':'2026-2','file':'2026-2.json','count':1,'sha256':hashlib.sha256(raw).hexdigest()}]}))
  (web/'index.html').write_text('<script src="./app.js?v=1"></script>');(web/'app.js').write_text('/* unchanged */')
  (web/'data/program-catalog.json').write_text('{\n  "items": [null, false, true, 0, -0, 1.25, "한글 \\\"자료\\\""]\n}\n',encoding='utf-8')
  (web/'program-catalog.js').write_text('globalThis.SNUProgramCatalog='+(web/'data/program-catalog.json').read_text(encoding='utf-8').strip()+';\n',encoding='utf-8')
  return web
 def test_lossless_packing_preserves_source_inventory_and_hashed_catalog(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp);web=self.fixture(root);before=snapshot(web);output,report=prepare(root)
   self.assertEqual(snapshot(web),before);self.assertGreater(report['bytesSaved'],0)
   self.assertEqual((output/'data/courses/2026-2.json').read_bytes(),(web/'data/courses/2026-2.json').read_bytes())
   packed=read_json((output/'data/program-catalog.json').read_bytes());self.assertEqual(packed,read_json((web/'data/program-catalog.json').read_bytes()))
   self.assertEqual(math.copysign(1,packed['items'][4]),-1)
 def test_hash_mismatch_blocks_release_before_build_is_created(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp);web=self.fixture(root);(web/'data/courses/2026-2.json').write_text('{"term":"2026-2","items":[]}')
   with self.assertRaisesRegex(ValueError,'mismatch'):prepare(root)
   self.assertFalse((root/'tmp').exists())
 def test_missing_asset_blocks_release(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp);web=self.fixture(root);(web/'app.js').unlink()
   with self.assertRaisesRegex(ValueError,'asset'):prepare(root)
 def test_ambiguous_and_nonfinite_json_are_rejected(self):
  for raw in ['{"a":1,"a":2}','{"a":NaN}','{"a":Infinity}','{"a":1e400}']:
   with self.subTest(raw=raw),self.assertRaises(ValueError):read_json(raw)
 def test_stale_embedded_data_blocks_release(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp);web=self.fixture(root);(web/'program-catalog.js').write_text('globalThis.SNUProgramCatalog={"items":[]};\n')
   with self.assertRaisesRegex(ValueError,'differs'):prepare(root)
 def test_reviewed_graduation_data_and_javascript_mirrors_stay_equal(self):
  for name,script,variable,tail in [('earth-2026.json','rules-data.js','EarthGraduationRules','if(typeof module!=="undefined")module.exports=data;else root.EarthGraduationRules=data;'),('program-rules.json','program-rules-data.js','SNUProgramRulesData','root.SNUProgramRulesData=data;if(typeof module!=="undefined")module.exports=data;')]:
   with self.subTest(name=name),tempfile.TemporaryDirectory() as temp:
    root=Path(temp);web=self.fixture(root);raw='{\n  "items": [{"name":"검토 규정", "credits":21}]\n}\n'
    (web/'data'/name).write_text(raw,encoding='utf-8')
    (web/script).write_text('(function(root){const data='+raw.strip()+';'+tail+'})(globalThis);',encoding='utf-8')
    output,report=prepare(root)
    self.assertEqual(read_json((output/'data'/name).read_bytes()),read_json(raw));self.assertIn('data/'+name,report['packed'])
    (web/'data'/name).write_text('{"items":[]}',encoding='utf-8')
    with self.assertRaisesRegex(ValueError,'differs'):prepare(root)

if __name__=='__main__':unittest.main()
