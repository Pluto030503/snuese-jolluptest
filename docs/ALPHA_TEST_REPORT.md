# 알파 전 점검 결과

## 2026-12-13 추가 검증

실패 URL 64개와 공식 보완 주소 21개를 순차 재확인했다. 공개 본문·첨부와 브라우저 확인, 여전히 실패한 원주소를 구별한 상세 결과는 MULTI_MAJOR_REVIEW.md에 기록한다. 모든 전공의 학번별 세부 검토 완료를 뜻하지 않는다.

이번 수정까지 Node 221개·Python 62개, 합계 283개 자동 검사가 통과했다. 공개 ZIP만 별도 폴더에 풀어서도 Node 221개·Python 27개, 합계 248개와 검증용 배포 사본 생성이 통과했다. 새 검사는 전공·트랙별 학점, 공유 학부, 선이수, S/U 시행 학기, 대학원 오인 방지, 과목명·코드 동시 대조, 중복 한도와 여러 전공 간 독립 배분, 성적 재업로드의 수정값 보존을 포함한다. 실제 계정의 성적·학점 원본이나 서버 학생 기록은 수정하지 않았다.

공개 자산 감사와 검증용 배포 사본 생성은 별도 실행하며, 배포 전 통과해야 한다. 원문 연구 보관본·인증정보·개인 자료는 공개 패키지에 포함하지 않는다. 이 검사는 모든 환경·미확인 규정의 오류가 없다는 보증은 아니다.

> 운영 정책 변경: 현재 일정은 매일 04–05시의 요일별 분산 점검이다. 더미 계정 정책은 폐기하고 매일 03:47에 조회 전용 RPC를 호출한다. 아래 최초 점검의 더미 관련 검증은 변경 전 이력이며 현재 동작이 아니다. 새 구성은 Node 116개·Python 52개 검사를 통과했고 실제 heartbeat 응답 1을 확인했다. 현재 설정은 OPERATIONS.md를 따른다.

검사일: 2026-12-11 (Asia/Seoul). 이 보고서는 확인한 범위와 남은 제약을 기록한다. 모든 장애·보안 취약점이 없음을 보증하는 문서가 아니다.

## 기능·운영 검증

- Node 자동 검사 116개, Python 자동 검사 46개 통과. 졸업 규칙·학점/GPA·S/U·미확정 제외·다전공·계절학기·연도 범위·공지를 포함한다.
- 운영 Supabase에서 신규 가입의 빈 상태, 중복·예약 아이디·직접 Auth 가입 우회 차단, 비밀번호 검증, 암호화 저장과 별도 클라이언트 복원을 확인했다.
- 오프라인 캐시 저장 후 재연결 복구, 실제 revision 충돌과 명시적 선택, 서로 다른 계정 기록 격리, 익명 접근 차단을 확인했다.
- 삭제 API는 JWT만 가진 요청과 틀린 인증값을 거절하고 서버에서 비밀번호 유도 인증값을 다시 검증한다. 잘못된 JSON은 400, 4KB 초과 본문은 413을 반환했다.
- 보호 열 수정·비공개 정리 RPC·app_metadata 권한 상승을 거절했다. 더미 표식은 서버만 부여한다. 원문 개인정보와 서비스 키는 테스트에 사용하지 않았다.
- 더미 정리 함수는 트랜잭션 내 생성 시각을 조절한 뒤 검증하고 rollback했다. 25시간 된 지정 더미만 제거하고 새 더미·비표식 계정은 보존했다. 정기 cron 두 개의 활성화를 확인했다.
- 예약 스크립트로 실제 폐기 계정 생성 → 암호화 저장 → 다른 세션 읽기를 확인했다. 최종 정리 후 생성한 테스트 계정 0개, 고아 기록 0개이며 기존 사용자만 남았다.
- 실제 공식 엑셀 갱신: 2026년 2학기 8,654강좌, 겨울학기 279강좌. 지학과 전필 7/0강좌를 같은 수강편람에서 추출했다. 공개 데이터에 개인 성적을 포함하지 않았다.

## 브라우저·PDF

390×844, 320×740, 430×932 휴대폰 비율과 1440×1000 데스크톱에서 확인했다. 가로 넘침 없이 학점/성적 입력칸을 배치하고, 작은 화면에서는 교수 선택을 별도 줄로 옮긴다. 68vw 햄버거 메뉴, 바깥 음영, 닫기·메뉴 선택, 다크/라이트 모드, 데스크톱 전환을 확인했다. 모바일 시간표는 과목명만 표시하고 세부 시간 목록은 유지한다. 실제 iOS/Android 실기기 테스트를 대신하지는 않는다.

개인 성적증명서 대신 합성 PDF로 로딩 표시, 학기 분리, 5과목 입력, 재업로드 중복 방지, 일반선택/교수 선택, 학점·평점 반영을 확인했다. 합성 S/F/미확정 포함 기록은 취득 8학점·평점 3.12였고 F를 A0로 바꾸면 9학점·3.70으로 갱신됐다. 손상 PDF는 오류를 표시하고 기존 기록을 보존했다. 분석 후 파일 입력은 비워졌고 원본은 서버에 업로드하지 않는다. PDF.js CSP 실행과 콘솔 오류 여부도 확인했다.

비공개 테스트 서버에서 월요일 04:30 점검 그림·문구·입력 잠금과 05시 복구를 확인했다. 테스트용 날짜 변경 코드는 배포 파일에 넣지 않는다.

## 보안·최적화

기존 공개 Git 이력 384개 blob과 의심 파일 경로를 점검해 검사 패턴에 해당하는 서버 비밀키·개인 원본 경로를 발견하지 못했다. 배포 패키지 전체도 감사한다. 공개 publishable 키는 인증 비밀이 아니며 데이터 접근은 RLS로 제한한다. 원문 변경 감지 시 검토하지 않은 파일을 자동으로 공개 저장하던 경로를 제거했다.

OSV 조회에서 PDF.js 6.5.438 및 Supabase JS 2.120.0에 알려진 advisory가 반환되지 않았다. 공식 npm tarball 무결성과 배포 PDF.js 파일 188개 일치를 확인했다. 외부 종속성의 미래 취약점까지 보장하는 결과는 아니다.

CSP·referrer 정책을 추가하고 서버 삭제 재인증·본문 크기 제한을 강화했다. 계정 통신은 20초, 규정 PDF 분석은 60초 제한과 재시도 안내를 둔다. 동기화 polling은 revision만 먼저 읽고 변경이 있을 때만 전체 암호화 기록을 내려받는다. 중첩 polling을 막고 수강편람 캐시에 15분 만료를 적용했다. 불필요한 초기 그림 로드와 중복 학교 요청을 피한다.

## 남은 제약

- 무료 Supabase 비활동 정지와 GitHub 예약 실행의 정확한 시작 시각은 보장할 수 없다. 정지 중에는 서버 cron도 멈춘다.
- 1,699개 원문 후보는 모두 목록에 포함했지만 8초 간격의 한 시간 전수 검사는 불가능하다. 153개 요청/처리 상태 중 67개 접근·응답·파싱 실패, 1,546개 대기를 구분해 기록하고 다음 실행에서 오래된 것부터 진행한다. 전체 링크는 ALPHA_SOURCE_CHECKS.md를 참고한다.
- 기존 다전공 모델 148개는 모두 학번별 검증을 마친 상태가 아니다(coverageComplete=false). 이번 UI·보안 테스트 통과를 모든 전공의 졸업 판정 정확성으로 해석하면 안 된다. 학과별 추가 검토는 별도 필요하다.
- 점검 화면은 정적 사이트의 클라이언트 제어다. HTTP/API 접근 차단이나 서버의 접근 통제 대신으로 사용하지 않는다.

## 점검 일러스트 생성 기록

배포 자산: `web/assets/maintenance/server-maintenance.png`. 방식: imagegen generate, 1024×1024 PNG, 어두운 배경 유지.

Prompt: Create a polished minimal website maintenance illustration for a Korean university student graduation simulator, on an entirely uniform very dark charcoal #141414 background. Center a compact friendly isometric server rack with two rounded dark gray units, a small silver wrench leaning against it, and one subtle warm yellow status light. Restrained monochrome silver/gray palette with only the tiny yellow accent. Clean modern editorial 3D illustration, soft matte materials, uncluttered silhouette, no text, no letters, no numbers, no logos, no people, no photorealistic room. Lots of even dark negative space around the object, square composition, dark background exactly blends into #141414. Clear at small phone size, calm and reassuring rather than broken or dangerous.
