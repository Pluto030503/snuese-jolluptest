# 공식 자료 변경 점검

현재 운영 절차와 요일별 분산표는 [OPERATIONS.md](OPERATIONS.md)를 따른다. 매일 04:00–05:00 KST에 GitHub Actions에서 수집·검사·배포하며, 이전 매일 06:17 Pages 일정과 로컬 07시 점검을 대체한다.

주요 원문은 `scripts/site_data_sources.json`, 보관함의 공개 GET 원문은 `scripts/archived_source_links.json`에 기록한다. `check_site_sources.py`는 주요 규정 변경 상태를, `check_all_sources.py`는 모든 기록 링크의 조건부 해시·접근 상태와 다음 실행 대기를 저장한다. 원문 변경본을 검토 없이 공개 배포하거나 판정 규칙에 자동 적용하지 않는다.

일반 공지는 `update_notices.py`가 검증된 데이터의 실제 적용 변경을 기준으로 생성한다. 화면 표시·기록 보존은 [NOTICES.md](NOTICES.md)를 따른다. 접근 제한, 미점검, 로그인 필요 자료를 변경 없음이나 졸업요건 확보 완료로 표시하지 않는다.

전체 보관 링크는 7개 요일 묶음으로 나누며 다음 날의 보충 점검과 04:50 종료 예산을 적용한다. GPT·Codex 예약 실행이나 AI API에 의존하지 않는다. DB 활동 확인은 별도 일일 RPC 작업이다.
