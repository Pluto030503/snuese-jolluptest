import sys
import unittest
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
from update_department_timetable import HEADERS, parse_sheet, target_terms


class Sheet:
    def __init__(self, rows, caption='년도 : 2027학년도, 학기 : 1학기, 개설학과 : 지구과학교육과'):
        self.rows = [['']*24, [caption]+['']*23, HEADERS[:]] + rows
        self.nrows, self.ncols = len(self.rows), 24
    def row_values(self, i): return self.rows[i]
    def cell_value(self, i, j): return self.rows[i][j]


def course(category='전필', program='학사'):
    row = ['']*24
    for i, v in {0:category,2:'지구과학교육과',3:program,4:'2학년',5:'721.222',6:'001',7:'새 전공필수',9:'3',12:'화(09:00~10:50)/목(14:00~15:50)',14:'13-101/13-102',15:'교수',23:'설강'}.items(): row[i]=v
    return row


class RefreshTests(unittest.TestCase):
    def test_calendar_matches_seasonal_and_academic_year_boundaries(self):
        calendar={'periods':[{'year':2026,'semester':'winter','start':'2026-12-22','end':'2027-01-25'}]}
        self.assertEqual(target_terms(date(2027,1,3),calendar),[(2026,'winter'),(2027,'1')])
        self.assertEqual(target_terms(date(2027,2,3),calendar)[0],(2026,'2'))
        self.assertEqual(target_terms(date(2027,3,3),calendar),[(2027,'1'),(2027,'summer')])

    def test_export_filters_undergraduate_required_and_retains_each_room(self):
        items=parse_sheet(Sheet([course(),course('전선'),course(program='석사')]),2027,'1',3)
        self.assertEqual(len(items),1)
        self.assertEqual([m['room'] for m in items[0]['meetings']],['13-101','13-102'])

    def test_rejects_wrong_semester_truncation_schema_and_department(self):
        for year,term,count in [(2026,'1',1),(2027,'2',1),(2027,'1',2)]:
            with self.assertRaises(ValueError): parse_sheet(Sheet([course()]),year,term,count)
        sheet=Sheet([course()]);sheet.rows[2][0]='changed'
        with self.assertRaises(ValueError): parse_sheet(sheet,2027,'1',1)
        row=course();row[2]='다른 학과'
        with self.assertRaises(ValueError): parse_sheet(Sheet([row]),2027,'1',1)

if __name__=='__main__': unittest.main()
