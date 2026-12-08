# Sourcing Desk

GitHub Pages는 `/docs`의 웹 화면을 제공합니다. 상품과 셀러 상세 필터, 필터 세트 저장, 앱 연결과 셀러명 번역을 포함합니다. 필터 세트는 브라우저에서 사이트 주소별로 저장됩니다.

## 자동 검색 연결

1. Cloudflare Workers에서 이 저장소를 연결합니다. 빌드 명령은 `npm run build`, 배포 명령은 `npx wrangler deploy`입니다. `wrangler.toml`의 `PAGES_ORIGIN`은 현재 GitHub Pages 출처입니다.
2. Worker의 Settings → Variables and Secrets에서 `BRAVE_SEARCH_API_KEY`와 `DESK_ACCESS_CODE`를 각각 Secret으로 등록합니다. 접속 코드는 암호 관리자에서 생성한 24~128자의 영문, 숫자, 밑줄, 하이픈 조합을 사용합니다. 두 값은 저장소에 커밋하지 않습니다.
3. `docs/index.html`의 `search-api-origin` 메타 태그에 배포한 Worker의 HTTPS 출처를 넣습니다.
4. GitHub Pages의 자동 검색 연결을 열고 개인 접속 코드를 입력한 뒤 연결을 확인합니다. Brave 키는 Worker에만 두므로 검색할 때마다 다시 입력할 필요가 없습니다.

Brave는 검색 엔진이 색인한 공개 페이지를 제공합니다. 앱에서만 보이는 매물과 셀러 정보는 검색 범위에 포함되지 않습니다.
