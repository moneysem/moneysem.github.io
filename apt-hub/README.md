# 부동산 3사 바로가기

단지 이름 하나로 **네이버 부동산 · 호갱노노 · 아실**의 같은 단지 페이지를 한 번에 여는 웹페이지입니다.
머니셈(moneysem.net) 계산기와 같은 디자인 체계를 쓰는 공개 웹서비스 형태이며, 설치 없이 브라우저에서 열고 홈 화면에 추가해 앱처럼 쓸 수 있습니다.

- 주소: https://moneysem.net/apt-hub/
- 검색 색인 제외(`noindex, nofollow, noarchive`, `robots.txt` Disallow) — 애드센스 심사 전까지 유지합니다.

## 화면 구성 (2026-12 개편)

| 구간 | 구성 |
| --- | --- |
| 모바일 (390px) | 검색을 시작하면 히어로가 접혀 결과가 첫 화면에 보입니다. 카드마다 3사 버튼(높이 56px, 엄지 영역)을 두고, 최근 본 단지는 가로 칩으로 다시 찾습니다. |
| 태블릿 (768px) | 카드 2열, 비교 패널은 화면 폭이 1080px 이상일 때 나타납니다. |
| 데스크톱 (1280px) | 결과 그리드 + 오른쪽 고정 비교 패널. 선택한 단지의 3사 연결 상태(직접/검색)와 주소, 번호 등록, 3사 모두 열기를 한곳에 모읍니다. |

키보드: `/` 검색, `↑` `↓` 단지 이동, `1` 네이버 · `2` 호갱노노 · `3` 아실 열기, `Enter` 선택 단지의 네이버 열기, `Esc` 선택 해제·시트 닫기.

## 어떻게 동작하나

| 사이트 | 방식 |
| --- | --- |
| 호갱노노 | 브라우저에서 호갱노노 자동완성 API(`/api/v2/searches/suggestions/new`, CORS 허용)를 직접 호출해 **이름만으로 정확한 단지 페이지**(`/apt/{hash}`)를 엽니다. |
| 네이버 부동산 | `data/complexes.json` 에 단지 id 가 있으면 `fin.land.naver.com/complexes/{id}`, 없으면 네이버 통합검색으로 연결합니다. |
| 아실 | 같은 파일의 `apt` 번호가 있으면 `asil.kr/app/apt_info.jsp?apt={seq}`(Android 앱 설치 시 앱 단지 상세), 없으면 아실 지역 목록으로 연결합니다. |

번호가 없는 단지는 버튼이 **검색으로** 상태로 바뀌고, 카드의 `번호 등록`으로 한 번만 넣어 두면 그 브라우저에서 다음부터 정확한 페이지로 바로 열립니다(`localStorage`, 서버 전송 없음).

### Android 휴대폰·태블릿의 앱 열기

Android 브라우저에서 네이버 부동산·호갱노노·아실 링크는 `intent://...#Intent;...;S.browser_fallback_url=<웹주소>;end` 형식으로 만듭니다.
해당 앱이 설치돼 있으면 앱이 열리고, 없으면 `browser_fallback_url`의 웹 페이지가 열립니다.

| 사이트 | 연결 방식 | 앱이 없거나 앱 연결이 안 될 때 |
| --- | --- | --- |
| 네이버 부동산 | `naverpayapp://inappbrowser?url=<fin.land 단지 주소>` (`com.naverfin.payapp`, 2024-11 네이버 부동산 앱 종료·통합). 번호가 없으면 `naverpayapp://showservicemenu?menuName=realestate` | `fin.land.naver.com` 또는 네이버 검색 |
| 호갱노노 | `intent://hogangnono.com/apt/{hash}#Intent;scheme=https;package=com.hogangnono.hogangnono;...;S.browser_fallback_url=<웹주소>;end` — 앱 매니페스트의 `VIEW/DEFAULT/BROWSABLE` 필터(scheme=https, host=hogangnono.com, autoVerify)로 앱이 같은 단지 URL을 받습니다. 번호가 없으면 `hogangnono.com/search?q=...` 도 같은 방식 | `https://hogangnono.com/apt/{hash}` (또는 검색) 웹 페이지 |
| 아실 | `intent://login?KAKAO_APTINFO={seq}#Intent;scheme=koreachart;package=kr.co.koreachart.city;S.browser_fallback_url=<웹주소>;end` — 앱(15.6.4+) 매니페스트의 `VIEW/DEFAULT/BROWSABLE` 필터(scheme=koreachart, host=login)로 앱이 단지 상세를 바로 엽니다. 단지 번호(seq)가 없으면 intent 없이 기존 웹 URL | `https://asil.kr/app/apt_info.jsp?apt={seq}` 웹 페이지 (또는 `asil.kr` 지역 목록) |

- 호갱노노는 검증된 App Links(`hogangnono.com/.well-known/assetlinks.json` 200, 앱 서명 SHA-256 일치)가 있지만, https 링크를 새 탭(`target="_blank"`)으로만 넘기면 브라우저·기기 상태에 따라 앱 대신 웹이 열릴 수 있어(2026-12-18 수정) **package 를 지정한 intent 로 같은 탭에서 앱을 직접 호출**합니다. 앱이 없으면 같은 단지의 웹 페이지로 fallback 됩니다.
- 아실 앱(15.6.4, `kr.co.koreachart.city`)은 커스텀 스킴 `koreachart://login?KAKAO_APTINFO={seq}` 딥링크로 단지 상세를 받습니다(앱 매니페스트에 https intent-filter 없음, `asil.kr` 에 `assetlinks.json` 없음(App Links 미검증)). 그래서 단지 번호(seq)가 있으면 `package=kr.co.koreachart.city` 를 지정한 intent 로 같은 탭에서 앱을 직접 호출하고, 번호가 없는 fallback(지역 목록 등)은 기존처럼 웹 URL 로 엽니다. 앱이 없거나 앱 연결이 안 되면 `browser_fallback_url` 로 같은 단지의 웹 페이지가 열립니다(카드 보조 문구는 Android 에서 “앱으로 열기”).
- intent 링크는 사용자 동작(user gesture)으로 인정되도록 새 탭이 아닌 같은 탭에서 엽니다. Android 의 ‘3사 모두 열기’는 `window.open` 으로 앱 intent 를 띄울 수 없어, 웹 링크만 새 탭으로 열고 앱으로 여는 사이트는 버튼으로 하나씩 열도록 안내합니다(“네이버·호갱노노·아실은 카드의 버튼으로 하나씩 앱에서 열어 주세요”).
- iOS·데스크톱은 아실을 포함해 `https://` 링크와 `target="_blank"` 그대로입니다.

네이버 부동산과 아실은 교차 출처 요청을 막아 두어(CORS 미허용) 브라우저에서 직접 조회할 수 없습니다.
그래서 두 사이트의 단지 번호는 미리 확인해 `data/complexes.json` 에 담아 두고, 없는 단지는 검색 페이지로 보냅니다.

## 파일

- `index.html` — 페이지 전체(스타일·스크립트 포함, 의존성 없음)
- `data/complexes.json` — 3사 단지 번호 인덱스 (단지명·지역·세대수·준공·호갱노노 hash·네이버 id·아실 seq)
- `manifest.webmanifest`, `icons/`, `icon.svg`, `apple-touch-icon.png` — 홈 화면 추가용. 아이콘은 머니셈 브랜드 파랑 그라데이션.
- `tools/build_seed.py` — 번호 인덱스 생성 스크립트
