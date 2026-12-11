# 지학과 소개

`department` 탭은 나의 학기 다음에 표시한다. 교수진은 학과의 현직 교수 목록에서 이름·전공·주소·연락처·이메일만 수집한다. 사진·학력 등 별도 상세 페이지는 요청하지 않는다.

`scripts/update_department_faculty.py`는 공식 목록 한 페이지만 요청한다. 모든 카드 검증 후 `web/data/department/faculty.json`과 `web/department-faculty-data.js`를 갱신한다. 인원수에 고정 제한이 없고 현재 공식 목록에서 빠진 교수는 새 목록에서 제외한다. 파싱·접근 실패 시 마지막 정상 자료를 보존하고 Actions를 실패 상태로 알린다. 기존 매일 06:17 KST 갱신 작업에 연결했다.

시간표는 2026-12-10에 공식 수강신청 사이트에서 내려받은 원본 Excel을 검증한 로컬 SQLite에서 생성한다. `scripts/prepare_department_timetable.py`가 개설 학과=지구과학교육과, 이수과정=학사, 교과구분=전필, 개설상태=설강인 행만 고른다. 교직·교양·전선·대학원 과목은 제외한다. 강의와 실험의 여러 시간 및 각 강의실을 보존한다. 2026-2에는 7과목·14개 시간이 있다.

시간표는 서울대 공식 학사일정에 따른 현재 학기를 선택하며 09:00~19:00를 표시한다. 겹치는 수업은 나란히 배치하고 주말 수업은 해당 요일을 확장한다. 범위 밖 시간과 파싱할 수 없는 시간은 별도 목록에 남긴다. 화면의 과목별 시간 목록으로도 전체 값을 볼 수 있다. 현재 학기 자료가 없으면 이전 학기로 대체하지 않는다.

지학과 시간표는 아래의 일일 갱신으로 현재·다음 학기 수강편람을 확인한다. 학교 전체 강좌 데이터의 수집과는 별개다.

사이트에는 관리자 로그인이나 사용자 권한 상승 기능이 없다. 2026-12-11 운영 Auth 점검에서 관리자 역할·superuser·예약 아이디 계정이 모두 0개였다. GitHub/Supabase 운영자 계정은 학생 사이트 계정과 별개다. 예약 아이디는 `admin`, `administrator`, `root`, `superuser`이며 대소문자·앞뒤 공백·전각 변형도 차단한다. 일반 사용자의 기존 로그인은 바꾸지 않는다.

운영 Supabase의 Authentication → Sign In / Providers에서 ‘Allow new users to sign up’을 끄고, 공개 Auth API를 통한 직접 가입 우회를 막았다. 사이트의 가입은 `accounts` 함수가 Admin createUser로 처리하므로 계속 동작한다. 공개 설정 API의 `disable_signup=true`와 일반 가입 성공을 함께 검증했다.

가입 시 서버는 아이디와 입학연도를 일시적으로 받아 예약 아이디를 검사하고 SHA-256 식별값과 일치하는지 검증한다. 다른 아이디를 주장하면서 예약 아이디의 해시로 가입하는 우회를 막는다. 원문 아이디·입학연도를 Auth 메타데이터나 데이터베이스에 평문 저장하지 않고, 비밀번호 원문은 전송하지 않는다. 정상 계정의 암호화·복호화 방식은 유지한다.

## Scheduled timetable refresh

`update_department_timetable.py` runs daily at 06:17 KST with the Pages refresh. It reads the official academic calendar to fetch the current and next term through the public official search and Excel export, using at most five sequential requests with a one-second gap. It validates the export year, semester, department, headers and complete search count before extracting undergraduate required courses and lecture/lab rooms. Unavailable future terms and invalid responses retain previous validated data. Missing current terms never fall back to older terms. The manual validated-archive builder remains available.

The timetable accepts `{compact:true}` to show course names only in the future mobile layout. Full meeting information remains in accessible titles and the course list. Desktop remains the default. Faculty and schedule panels have a 24px gap.
