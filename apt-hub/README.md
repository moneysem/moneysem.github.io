# 부동산 3사 바로가기

단지 이름 하나로 **네이버 부동산 · 호갱노노 · 아실**의 같은 단지 페이지를 한 번에 여는 개인용 웹페이지입니다.
설치 없이 브라우저에서 열고, 홈 화면에 추가해 앱처럼 쓸 수 있습니다.

- 주소: https://moneysem.net/apt-hub/
- 검색 색인 제외(`noindex`, `robots.txt`) — 개인용 도구이며 머니셈 본 사이트와 분리되어 있습니다.

## 어떻게 동작하나

| 사이트 | 방식 |
| --- | --- |
| 호갱노노 | 브라우저에서 호갱노노 자동완성 API(`/api/v2/searches/suggestions/new`, CORS 허용)를 직접 호출해 **이름만으로 정확한 단지 페이지**(`/apt/{hash}`)를 엽니다. |
| 네이버 부동산 | `data/complexes.json` 에 단지 id 가 있으면 `fin.land.naver.com/complexes/{id}`, 없으면 네이버 통합검색으로 연결합니다. |
| 아실 | 같은 파일의 `apt` 번호가 있으면 `asil.kr/app/apt_info.jsp?apt={seq}`, 없으면 아실 지역 목록으로 연결합니다. |

### Android 휴대폰·태블릿의 앱 우선 열기(2026-12-17 추가)

Android 브라우저에서는 `intent://...#Intent;...;S.browser_fallback_url=<웹주소>;end` 형식으로 링크를 만듭니다.
해당 앱이 설치돼 있으면 앱이 열리고, 없으면 `browser_fallback_url`의 웹 페이지가 열립니다.

| 사이트 | 앱(패키지) | 앱 딥링크 | 앱이 없을 때 |
| --- | --- | --- | --- |
| 네이버 부동산 | 네이버페이 `com.naverfin.payapp` (2024-11 네이버 부동산 앱 종료·통합) | 단지 번호 있음: `naverpayapp://inappbrowser?url=<fin.land 단지 주소>` / 없음: `naverpayapp://showservicemenu?menuName=realestate` | `fin.land.naver.com` 또는 네이버 검색 |
| 호갱노노 | `com.hogangnono.hogangnono` | `https://hogangnono.com/...` 그대로 (검증된 Android App Links, `assetlinks.json` 200) | 웹 페이지 그대로 |
| 아실 | `kr.co.koreachart.city` | `koreachart://login` (앱 매니페스트의 유일한 BROWSABLE 딥링크, 앱 메인만 열림) | `asil.kr` 단지·지역 목록 |

- 아실 앱은 웹에서 단지 번호를 받는 딥링크가 없어 앱 메인 화면까지만 열립니다.
- intent 링크는 사용자 동작(user gesture)으로 인정되도록 새 탭이 아닌 같은 탭에서 엽니다.
- iOS·데스크톱은 기존 `https://` 링크 그대로입니다.

네이버 부동산과 아실은 교차 출처 요청을 막아 두어(CORS 미허용) 브라우저에서 직접 조회할 수 없습니다.
그래서 두 사이트의 단지 번호는 미리 확인해 `data/complexes.json` 에 담아 두고, 없는 단지는 검색 페이지로 보냅니다.
페이지 안의 **번호 등록**으로 한 번만 넣어 두면 그 브라우저에서 다음부터는 정확한 페이지로 바로 열립니다(로컬 저장).

## 파일

- `index.html` — 페이지 전체(스타일·스크립트 포함, 의존성 없음)
- `data/complexes.json` — 3사 단지 번호 인덱스 (단지명·지역·세대수·준공·호갱노노 hash·네이버 id·아실 seq)
- `manifest.webmanifest`, `icons/`, `icon.svg` — 홈 화면 추가용
- `tools/build_seed.py` — 인덱스 생성 스크립트(참고용, 3사 조회)

## 갱신

`tools/build_seed.py` 의 `FAMOUS`/`ASIL_LISTS` 목록을 고쳐 실행하면 `data/complexes.json` 을 다시 만들 수 있습니다.
각 사이트의 공개 검색 결과를 단지 하나당 3회씩, 간격을 두고 조회합니다.
