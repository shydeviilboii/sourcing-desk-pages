# Sourcing Desk

GitHub Pages는 `/docs`의 웹 화면을 제공합니다. 상품과 셀러 상세 필터, 필터 세트 저장, 앱 연결과 셀러명 번역을 포함한 기존 화면을 사용합니다. 필터 세트는 브라우저에서 사이트 주소별로 저장됩니다.

## 자동 검색 연결

GitHub Pages는 정적 호스팅이므로 자동 검색에는 별도의 HTTPS 서버가 필요합니다. 이 저장소의 Worker가 Brave 검색과 셀러 프로필, 검색어 번역 요청을 처리합니다.

1. `npm run build`로 Worker를 만들고 Wrangler에서 배포합니다. `wrangler.toml`의 `PAGES_ORIGIN`은 GitHub Pages 출처를 지정합니다.
2. `docs/index.html`의 `search-api-origin` 메타 태그에 배포한 Worker의 HTTPS 출처를 넣습니다.
3. 사이트의 자동 검색 연결에서 기존 Brave 검색 키를 입력하고 연결을 확인합니다. 키는 저장소나 필터 세트에 저장되지 않습니다.

Brave는 검색 엔진이 색인한 공개 페이지를 제공합니다. 앱에서만 보이는 매물과 셀러 정보는 검색 범위에 포함되지 않습니다.
