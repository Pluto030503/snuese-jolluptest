# 지구과학교육과 졸업 시뮬레이션

계정 기능은 `account-config.js`에 Supabase 프로젝트를 연결한 뒤 사용할 수 있습니다. 초기 설정은 연결되지 않은 상태입니다. 별도 동봉한 `docs/ACCOUNTS.md`의 SQL·Edge Function·공개 키 설정 순서를 따르세요. 서버 비밀 키를 웹 파일에 넣으면 안 됩니다. 새 계정은 예시 성적 없이 시작하며 기록과 규정 첨부 파일은 브라우저에서 암호화해 저장합니다.

빌드나 API 키 없이 GitHub Pages에서 동작하는 HTML/CSS/JavaScript 사이트입니다.

- 나의 정보: 학번·입학 영어점수·다전공·교직 검사와 응급처치 교육 기록
- 졸업 시뮬레이션: 2026년 학과 PDF 기반 입력 대조, 부족·확인 필요·충족과 근거 페이지
- 나의 성적: 과목·수강 학기·성적·개설 학과·전공 배분과 재수강 기록, 백업·불러오기

사이트는 세 탭으로 구성합니다. 시간표 마법사는 현재 메뉴와 화면에서 제외했습니다. 예전 화면 코드는 `archive/ui/timetable-preview-2026-12-10.js`, 강좌·이동시간 자료는 기존 데이터 폴더에 보관합니다.

연도와 학기는 각각 목록에서 고릅니다. 기존 `2026학년도 2학기`, `2024-1` 형식의 기록도 그대로 읽습니다. 성적에는 여름·겨울학기도 선택할 수 있고, 교직 검사·응급처치·다전공 선발은 정규학기를 고릅니다. 확인 근거·규정 URL·수동 세부규칙 입력란은 현재 화면에서 제외했습니다. 기존 백업의 해당 정보는 보존하며, 입력란 제거를 졸업요건 충족으로 간주하지 않습니다.

검토 학번은 2020~2026입니다. 다른 학과의 다전공은 해당 학과 규정과 추가요건 확인이 필요하고 공통과학 교직연합은 별도 50학점 모델을 적용합니다. PDF의 불일치·미수록 요건은 확인 필요로 남깁니다. 학교 공식 졸업사정과 별개인 입력 기반 참고 결과입니다.

입력은 브라우저 localStorage에 보관하며 외부 서버로 보내지 않습니다. 브라우저 변경·데이터 삭제에 대비해 JSON 백업을 받으세요. 빈 템플릿은 `data/transcript-template.json`입니다. 사이트 코드와 원문 PDF는 공개 파일입니다.

## 로컬 실행

저장소 루트에서 실행합니다.

```powershell
python -m http.server 4173 --bind 127.0.0.1 --directory web
node --test tests/graduation-engine.test.cjs
```

[로컬 미리보기](http://127.0.0.1:4173/). 외부 폰트에 연결되지 않으면 시스템 글꼴을 사용합니다.

상세 규정·다전공 범위·갱신 방법은 저장소의 `docs/GRADUATION_RULES.md`에 있습니다. `scripts/prepare_earth_rules.py`가 규정 데이터와 원문 사본을 재생성합니다.

## GitHub Pages

`.github/workflows/pages.yml`이 `web/`만 배포합니다. Settings → Pages → Build and deployment의 Source를 **GitHub Actions**로 설정하고 main에 푸시합니다. 상대 경로를 사용해 `https://사용자.github.io/저장소/`에서도 동작합니다.

공개 사이트용 새 저장소에는 배포 패키지의 `web/`, `.github/workflows/pages.yml`, 필요한 `scripts/` 파일을 함께 복사합니다. `python scripts/package_site.py`로 이 파일들을 담은 `output/github-pages-ready.zip`을 만들 수 있습니다. 개인 성적 JSON과 대용량 수집 자료는 공개 저장소에 추가하지 마세요.

전공 선택 목록은 본부 공식 목록을 자동 수집합니다. 갱신 범위와 GitHub 설정은 [전공 목록 자동 갱신](../docs/PROGRAM_CATALOG.md)을 참고하세요.

규정 원문은 매일 변경 여부를 확인하고 변경 시 사이트 상단에 공지합니다. 이수요건 데이터는 자동 수정하지 않습니다. 접근 범위와 설정은 [원문 변경 점검](../docs/SOURCE_MONITORING.md)을 참고하세요.
