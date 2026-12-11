"""Refresh public faculty facts with one request; retain last good data on failure."""
import json
import re
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'https://earthedu.snu.ac.kr/교수진-목록/'


def parse_faculty(html):
    soup = BeautifulSoup(html, 'html.parser')
    result, seen = [], set()
    for heading in soup.select('h2.jet-headline'):
        name_node = heading.select_one('.jet-headline__first .jet-headline__label')
        if not name_node:
            continue
        card = heading.find_parent('div', class_='elementor-widget-wrap')
        if card is None:
            raise ValueError('Faculty card layout changed')
        name = ' '.join(name_node.get_text(' ', strip=True).split())
        fields = {}
        for field in card.select('.jet-listing-dynamic-field__content'):
            label = field.find('strong')
            if not label:
                continue
            key = label.get_text(strip=True)
            value = ' '.join(field.get_text(' ', strip=True).removeprefix(key).split())
            fields[key] = value
        if not all(fields.get(key) for key in ('전공', '주소', '연락처', '이메일')):
            raise ValueError('Incomplete faculty card: ' + name)
        email = fields['이메일'].strip()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) or email in seen:
            raise ValueError('Invalid or duplicate faculty email')
        seen.add(email)
        result.append(dict(name=name, specialty=fields['전공'], address=fields['주소'],
                           phone=fields['연락처'], email=email))
    if not result:
        raise ValueError('No faculty cards found; retaining previous directory')
    return result


def main():
    response = requests.get(SOURCE, timeout=25)
    response.raise_for_status()
    data = dict(schemaVersion=1, source=SOURCE,
                checkedAt=datetime.now(ZoneInfo('Asia/Seoul')).isoformat(timespec='seconds'),
                professors=parse_faculty(response.content))
    directory = ROOT / 'web/data/department'
    directory.mkdir(parents=True, exist_ok=True)
    targets = [(directory/'faculty.json', json.dumps(data, ensure_ascii=False, indent=2)+'\n'),
               (ROOT/'web/department-faculty-data.js', 'globalThis.SNUDepartmentFaculty='+json.dumps(data, ensure_ascii=False)+';\n')]
    for path, content in targets:
        temp = path.with_suffix(path.suffix+'.tmp')
        temp.write_text(content, encoding='utf-8', newline='\n')
        temp.replace(path)
    print('Updated faculty directory: ' + str(len(data['professors'])))


if __name__ == '__main__':
    main()
