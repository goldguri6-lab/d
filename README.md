# Black Flash Arena

주술회전 팬 1인칭 3D 액션 웹게임 (three.js 단일 HTML).

## 바로 플레이

- PC/모바일: https://goldguri6-lab.github.io/d/
  - 저장소 Settings → Pages 에서 Source 를 `Deploy from a branch` / `main` / `/ (root)` 로 한 번만 켜두면 위 주소로 열립니다.
- Pages 를 켜기 전 임시 주소: https://rawcdn.githack.com/goldguri6-lab/d/main/index.html (첫 방문에 `Open the page` 한 번 누르면 실행)

## 조작

- **데스크톱**: 화면 클릭으로 시작 · WASD 이동 · Shift 달리기 · Space 점프 · 마우스 좌클릭 공격 · 1~5 스킬 · Q 퀘스트 화살표 · E 대화 · T 캐릭터 · ESC 스탯
- **모바일**: 왼쪽 조이스틱 이동 · 화면 드래그로 시점 · 오른쪽 공격/점프/대화 버튼 · 스킬 1~5 버튼(쿨다운 표시)

## 파일

- `index.html` — 게임 본체 (three.js CDN, YouTube IFrame API)
- `server.js` — 세이브 저장용 Node 서버 (`/api/save`), Render 배포용
- `render.yaml` — Render 배포 설정
- `CHANGELOG.md` — 최근 변경 내역

GitHub Pages처럼 서버가 없는 정적 호스팅에서는 진행 상황이 브라우저(localStorage)에 자동 저장됩니다.
