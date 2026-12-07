# 배포 가이드 (Deployment Guide)

MOA Type (모아) v3.0은 **백엔드 서버가 전혀 필요 없는 순수 정적 WebAssembly 앱**이므로, GitHub Pages만으로 전체 기능(필기, 문장 추출, 종이 스캔, 실시간 시편, 11,172자 `.ttf` 빌드 & 다운로드)을 24시간 무중단·무료로 운영합니다.

---

## 1. 배포 파이프라인

```mermaid
flowchart LR
  Push["git push origin main"] --> Actions["GitHub Actions\n(.github/workflows/deploy-pages.yml)"]
  Actions --> Rust["Rust stable + wasm32-unknown-unknown"]
  Rust --> Trunk["trunk build --release\n--public-url /moa-type/"]
  Trunk --> Dist["crates/moa-web/dist/\nindex.html · 404.html · .nojekyll\nmoa-web-*.wasm · main-*.css"]
  Dist --> Pages["GitHub Pages\nhttps://ll7098ll.github.io/moa-type/"]
```

---

## 2. GitHub Pages 자동 배포 (`.github/workflows/deploy-pages.yml`)

`main` 브랜치에 푸시하거나 GitHub Actions 탭에서 **Deploy to GitHub Pages**를 수동 실행하면 자동 배포됩니다.

1. `dtolnay/rust-toolchain@stable`로 `wasm32-unknown-unknown` 타깃 설치 (`Swatinem/rust-cache@v2` 캐시 활용).
2. 사전 빌드된 `trunk` Linux 바이너리 설치 (~2초).
3. `crates/moa-web`에서 `trunk build --release --public-url /moa-type/` 실행.
4. `dist/index.html`을 `dist/404.html`로 복사하고 `dist/.nojekyll` 생성.
5. `actions/upload-pages-artifact@v3` + `actions/deploy-pages@v4`로 `https://ll7098ll.github.io/moa-type/` 게시.

---

## 3. 로컬 정적 호스팅 / 개발 실행

```bash
cd crates/moa-web
trunk serve --open
```

또는 정적 번들을 생성해 임의의 정적 웹 서버(Nginx, Cloudflare Pages, Netlify 등)에 배포할 수 있습니다.

```bash
cd crates/moa-web
trunk build --release --public-url /
```

---

## 4. 롤백

GitHub **Actions → Deploy to GitHub Pages**에서 이전 정상 커밋의 워크플로를 재실행하거나 `git revert <commit>` 후 `main`에 푸시하면 즉시 이전 WASM 번들로 복구됩니다.
