# 지학지니

로그인 로고는 가로 지학과 세로 지니가 첫 글자 지를 공유한다. 로그인 로고의 지만 노란색 #f4d34e로 표시한다. 왼쪽 메뉴에는 문양과 가로 지학지니를 배치한다. 글자는 HTML로 표시한다.

- 현재 문양: `web/assets/brand/earth-crest-transparent.png`. 안팎의 어두운 배경을 제거한 흰색 문양의 실제 투명 PNG다. 불투명 배경과 혼합 효과를 제거했다. 알파 경계의 위·아래 여백 차이는 CSS의 1.7943% 위치 보정으로 맞췄다.
- 글꼴: 사용자 제공 `web/assets/brand/Cafe24OhsquareAir-v2.0.woff2` 원본. 로그인·메뉴 로고에 카페24 아네모네 에어를 적용한다. 본문 글꼴은 유지한다. 제공 라이선스 원문: `web/assets/brand/License-OhsquareAir.pdf`.
- 로그인 문양 프레임 아래 여백: 28px에서 12px로 줄였다.
- 제작 방식: built-in imagegen의 배경 제거 편집. 선택한 출력 PNG를 추가 비트맵 처리 없이 프로젝트에 복사했다. 알파 채널과 실제 브라우저의 어두운 배경에서 투명도를 검증했다.
- 이전 불투명 PNG와 고운바탕 글꼴은 현재 화면에서 사용하지 않는다.

최종 편집 프롬프트:

> BACKGROUND REMOVAL ONLY of this exact existing WHITE emblem on a dark charcoal background. Keep all WHITE artwork pixel-faithfully, unchanged. Remove ALL DARK/BLACK/CHARCOAL pixels to actual transparent alpha, INCLUDING every dark gap inside the wreath, the dark central Korean glyph, all dark Latin letters and dark lines of the book, all dark areas inside the circle, as well as the entire outside dark background. The dark central letter and dark Latin book letters MUST become TRANSPARENT HOLES, not white. The inside gaps between white leaves MUST be transparent holes. Do not fill the circle with white. Do not redraw or reinterpret. Keep the original white shapes exactly as they are. No black ink added. No glow, no shadow, no texture, no gray/white background, no disk. Output only the existing white ink on real transparency with crisp antialiased edges. Center the full emblem including N E S W in a square PNG with equal small top and bottom margins. No new text.
