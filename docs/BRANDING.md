# 지학지니

## 설치용 아이콘

`web/assets/app/`는 사용자 제공 지학과 원본 로고를 바탕으로 이미지 편집 도구에서 만든 흑백 설치용 문양의 배포용 크기별 내보내기다. 192·512px PNG, iOS용 불투명 180px PNG와 별도의 512px maskable PNG를 사용한다. maskable 버전은 나침반 글자가 잘리지 않도록 중앙 안전 영역에 여유를 둔다. 기존 로그인·메뉴 문양은 교체하지 않는다.

`favicon.svg`는 자체 포함 PNG와 `prefers-color-scheme`으로 브라우저 탭의 밝고 어두운 표시를 전환한다. manifest의 `monochrome` 아이콘은 이를 지원하는 운영체제에 기존 투명 문양을 제공한다. 설치된 홈 화면 아이콘의 실시간 테마 전환은 운영체제와 런처가 결정하며, iOS를 포함한 모든 환경에 강제할 수 없다. 기본 설치 아이콘은 어두운 배경의 밝은 문양이다.

## 웹앱 설치

로그인 화면과 메뉴의 ‘앱으로 설치’는 지원되는 브라우저에서 사용자 클릭으로만 설치 창을 연다. 설치 이벤트가 없는 브라우저에서는 플랫폼별 안내를 표시한다. iOS/iPadOS는 Safari의 공유 → 홈 화면에 추가를 안내한다. scope·start_url 및 모든 자원 URL은 상대 경로로 Pages 저장소 경로를 유지한다. manifest id만 표준에 따라 start_url의 origin을 기준으로 해석되므로 `snuese-jolluptest/`로 지정해 같은 GitHub 계정의 다른 사이트와 설치 ID가 겹치지 않도록 한다.

서비스 워커는 네트워크 탐색만 처리하며 CacheStorage를 사용하지 않는다. API 요청, 성적증명서, 계정과 성적 데이터는 가로채거나 추가 저장하지 않는다. 연결 실패 시 재시도 화면을 표시한다. 과거 수강편람·졸업 판정을 오프라인 화면으로 제공하지 않는다. 기존 암호화된 계정 동기화·로컬 저장 정책은 유지한다.

참고: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable · https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/

로그인 로고는 가로 지학과 세로 지니가 첫 글자 지를 공유한다. 로그인 로고의 지만 노란색 #f4d34e로 표시한다. 왼쪽 메뉴에는 문양과 가로 지학지니를 배치한다. 글자는 HTML로 표시한다.

- 현재 문양: `web/assets/brand/earth-crest-transparent.png`. 안팎의 어두운 배경을 제거한 흰색 문양의 실제 투명 PNG다. 불투명 배경과 혼합 효과를 제거했다. 알파 경계의 위·아래 여백 차이는 CSS의 1.7943% 위치 보정으로 맞췄다.
- 글꼴: 사용자 제공 `web/assets/brand/Cafe24OhsquareAir-v2.0.woff2` 원본. 로그인·메뉴 로고에 카페24 아네모네 에어를 적용한다. 본문 글꼴은 유지한다. 제공 라이선스 원문: `web/assets/brand/License-OhsquareAir.pdf`.
- 로그인 문양 프레임 아래 여백: 28px에서 12px로 줄였다.
- 제작 방식: built-in imagegen의 배경 제거 편집. 선택한 출력 PNG를 추가 비트맵 처리 없이 프로젝트에 복사했다. 알파 채널과 실제 브라우저의 어두운 배경에서 투명도를 검증했다.
- 이전 불투명 PNG와 고운바탕 글꼴은 현재 화면에서 사용하지 않는다.

최종 편집 프롬프트:

> BACKGROUND REMOVAL ONLY of this exact existing WHITE emblem on a dark charcoal background. Keep all WHITE artwork pixel-faithfully, unchanged. Remove ALL DARK/BLACK/CHARCOAL pixels to actual transparent alpha, INCLUDING every dark gap inside the wreath, the dark central Korean glyph, all dark Latin letters and dark lines of the book, all dark areas inside the circle, as well as the entire outside dark background. The dark central letter and dark Latin book letters MUST become TRANSPARENT HOLES, not white. The inside gaps between white leaves MUST be transparent holes. Do not fill the circle with white. Do not redraw or reinterpret. Keep the original white shapes exactly as they are. No black ink added. No glow, no shadow, no texture, no gray/white background, no disk. Output only the existing white ink on real transparency with crisp antialiased edges. Center the full emblem including N E S W in a square PNG with equal small top and bottom margins. No new text.
