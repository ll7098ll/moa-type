# HandFont Studio — 내 손글씨 한글 폰트 제작 스튜디오

외장 GPU나 유료 결제 없이, 일반 PC(8GB RAM / CPU)에서 **15~30분 분량의 손글씨 입력만으로 현대 한글 11,172자 + 영문·숫자·기호가 모두 포함된 설치 가능한 폰트(`.ttf`, `.otf`, `.woff2`)**를 제작하는 로컬 우선(Local-First) 스튜디오입니다.

---

## 주요 기능

1. **이중 손글씨 입력 채널 (Dual Input)**
   - **디지털 필기 스튜디오**: `PointerEvents` + `perfect-freehand` 기반 가변 필압 벡터 캔버스 (PC 마우스/타블렛 지원 + **태블릿 QR 코드**로 같은 Wi-Fi의 아이패드 Apple Pencil / 갤럭시탭 S-Pen 즉시 연동)
   - **종이 템플릿 스캔 (Paper Scanner)**: 네 모서리 **ArUco 마커**와 하늘색 가이드가 인쇄된 A4 PDF 템플릿 출력 → 검은 펜으로 작성 후 사진/스캔 업로드 → OpenCV 원근 보정(실패 시 수동 4모서리 지정 폴백) + 그림자 제거 + `vtracer` 자동 곡선 벡터화
2. **8벌식 자소 조합 엔진 (Quick 67 → Pro 344 → 11,172자)**
   - **Quick Mode**: 기본 자소 **67개**(초성19 + 중성21 + 종성27)만 쓰면 `layout_rules.json` 8벌식 규칙으로 **KS X 1001 (2,350자) / 2,780자 / 현대 한글 전체 (11,172자)** 즉시 조합
   - **Pro Mode**: 초성 8벌·중성 4벌·종성 4벌(총 344자소) 문맥별 정밀 제어
   - **개별 글자 덮어쓰기(Override)**: 실시간 미리보기 문장에서 어색한 글자를 클릭해 즉시 직접 손글씨로 덮어쓰기
3. **실시간 미리보기 & 스타일 튜너**
   - 입력 문장만 즉시 컴파일하는 **Subset WOFF2 미리보기 (`< 300ms`)**
   - 획 굵기, 기울기(Slant), 자간(Tracking), 행간, 자소 크기, 손글씨 자연 흔들림(Jitter) 실시간 조절
4. **자동 품질 검증 & 배포 패키지**
   - `skia-pathops` Boolean Union으로 겹친 획 구멍(Self-Intersection) 제거
   - Windows·macOS·아래아한글(HWP)·Word 호환 테이블(`OS/2` Korean Wansung, 한/영 `name`, `cmap`, `.notdef`) 자동 검증기(Font Validator)
   - **Flatten(최대 호환)** / **Composite(초경량 11,172자 TTF ~680KB, WOFF2 ~41KB)** 선택 빌드
   - A4 **폰트 시편 PDF**, **30자 충돌 QA 시트 PNG**, 빌드 전 자동 스냅샷 백업 및 `.hfont.zip` 내보내기/복원
5. **Google Colab AI Few-Shot 브릿지 (선택 확장)**
   - 흘림체·캘리그라피 스타일 전이를 위해 50자 참조 PNG + `HandFont_Colab_AI_Bridge.ipynb` 노트북 원클릭 내보내기 및 AI 생성 PNG ZIP 일괄 벡터화 임포트

---

## 빠른 실행 (Windows)

### 1. 원클릭 실행 (권장)
프로젝트 폴더에서 **`start.bat`** 을 더블클릭하면 프론트엔드 + 백엔드 로컬 서버(`http://localhost:8000`)가 자동으로 열립니다.

### 2. 개발 모드 실행 (Hot Reload)
`start-dev.bat` 실행 시 백엔드(`8000`)와 Vite 프론트엔드(`5173`)가 각각 열립니다.

### 3. 수동 실행 및 테스트
```powershell
# 백엔드 의존성 동기화 & 전체 테스트 실행
cd backend
uv sync --python 3.12
uv run pytest -v

# 프론트엔드 타입 검사 & 프로덕션 빌드
cd ..\frontend
npm install
npx tsc --noEmit
npm run build
```

---

## 프로젝트 구조

```text
├── PLAN.md                  # Deep-Tier PRE-FLIGHT 개발 계획서 & 회고
├── start.bat                # Windows 원클릭 실행기 (로컬 + 태블릿 LAN 접속)
├── start-dev.bat            # 개발용 핫리로드 실행기
├── backend/                 # Python 3.12 (uv) + FastAPI + fontTools + skia-pathops + OpenCV + vtracer
│   ├── app/
│   │   ├── hangul/          # 유니코드 11,172 / KS X 1001, 8벌식 layout_rules.json, 조합기, 데모 시드
│   │   ├── engine/          # pathops 윤곽선 정리, TTF/OTF/WOFF2 컴파일러, Font Validator, 시편 PDF
│   │   ├── scanner/         # ArUco A4 템플릿 PDF 생성기, OpenCV 원근보정 + vtracer 벡터화
│   │   ├── ai_bridge/       # Google Colab 50자 데이터셋 + .ipynb 익스포트/임포트
│   │   ├── storage.py       # 원자적 JSON 저장 + 자동 백업 + .hfont.zip
│   │   └── main.py          # REST API + LAN QR + 정적 프론트엔드 서빙
│   └── tests/               # pytest 단위·통합·E2E 테스트 (13/13 pass)
└── frontend/                # React 19 + Vite + TypeScript + Tailwind CSS v4 + perfect-freehand
    └── src/components/      # DrawingCanvas, LivePreviewPanel, PaperScannerPanel, ExportPanel, AiBridgePanel, QrCompanionModal
```
