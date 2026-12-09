# Repository Guidelines

이 문서는 이 저장소에서 새 세션이 시작될 때 우선 적용되는 기본 작업 지침이다.

## Working Priority
- 이 저장소는 웹 버전만을 대상으로 작업한다.
- 목표는 기존 GUI(Electron) 앱을 웹으로 완전히 전환하는 것이다.
- 현재 저장소에 Electron 관련 코드가 남아 있어도, 새 작업은 웹 전용 단순화를 우선한다.
- Electron, IPC, preload, 데스크톱 전용 분기 호환을 유지하기 위한 새 코드는 추가하지 않는다.
- 기존 Electron 구현을 우선 사용하는 임시 fallback, 브리지 재사용, 웹/데스크톱 겸용 분기는 금지한다.
- 웹 기능으로 대체 가능한 기존 데스크톱 전용 코드는 제거 방향을 우선 검토한다.
- 웹 전환 중에도 기존 GUI에서 검증된 비즈니스 로직과 판정 규칙은 변경하지 않는다.
- 입력 기준, 판정 기준, 출력 결과는 기존 GUI와 동일해야 한다.
- 로직 변경이 불가피하면 임의로 바꾸지 말고 변경 사유와 영향 범위를 먼저 명시적으로 확인받는다.

## Project Structure & Module Organization
- React renderer lives under `src/view`, grouped by feature such as `features/search/pages/SearchPage.jsx`.
- Shared UI and logic components sit in `src/components`, `src/shared`, and `utils`.
- Static assets are located in `src/assets` and `image/`. Build artifacts land in `dist/` after running the Vite build.
- Legacy Electron main-process and preload files such as `main.js`, `preload.js`, and `src/main/**` may still exist during migration, but they are not the target architecture for new work.
- Excel parsing and business logic modules may exist across legacy and migrated paths; preserve behavior while moving implementation toward web-facing structure.

## UI Rules
- 모달창, 알림창, 확인창, 팝업창은 브라우저 기본 `alert`, `confirm`, `prompt` 또는 운영체제 기본 팝업에 의존하지 않는다.
- 가능한 한 앱 내부의 자체 UI를 사용한다.
- 공통 알림/확인 UI가 필요하면 `src/components/FeedbackProvider.jsx`와 관련 스타일을 우선 사용한다.
- 새 입력 UI가 필요할 때도 브라우저 기본 팝업보다 앱 내부 패널, 자체 다이얼로그, 별도 화면 등 포커스를 직접 제어할 수 있는 구조를 우선한다.

## Design Rules
- `docs` 폴더의 협정보드 리팩토링 관련 문서들에 정리된 방향을 우선 참고한다.
- 기능 구현 시 로직과 UI를 한 파일에 계속 누적하지 말고 역할별로 분리하는 설계를 우선한다.
- 새로운 기능을 만들거나 기존 기능을 확장할 때도 동일한 원칙을 적용한다.
- 화면 컴포넌트, 상태 관리, 비즈니스 로직, 데이터 처리, 공통 UI를 가능한 한 분리한다.
- 한 파일이 과도하게 커지면 하위 컴포넌트, 훅, 유틸, 서비스 레이어로 나누는 방향을 먼저 검토한다.
- 기존 기능에 임시 코드만 덧붙이기보다, 이후 유지보수와 확장을 고려한 구조로 정리한다.

## Role-Based Architecture Rules
- 새 기능과 기존 기능 확장은 기능별 모듈 안에서 역할을 분리하는 계층형 설계를 기본으로 한다. Spring의 Controller·Service·Repository 개념을 참고하되 현재 Node.js·React 구조에 맞게 적용한다.
- **Controller / API Handler**: HTTP 요청 파싱, 입력 형식 검증, 인증·권한 확인 연결, Service 호출, 응답 상태·형식 변환을 담당한다. SQL, 외부 API 호출, 평가·수집·보관 규칙을 직접 구현하지 않는다.
- **Service**: 조회·수집·갱신·보관·기능 간 연결의 업무 흐름과 규칙을 담당한다. Controller, Worker, 다른 기능에서 동일한 Service를 재사용하고, HTTP 요청·응답 객체나 화면 상태에 의존하지 않는다.
- **Repository / Store**: DB·파일 저장소 접근, 쿼리, 트랜잭션, 영속화 처리를 담당한다. Controller와 화면에서 직접 접근하지 않고 Service를 통해 사용한다. 외부 API 통신이나 업무 판정 규칙을 넣지 않는다.
- **External API Client**: 외부 서비스의 인증키 적용, 요청·응답 처리, 페이지 조회, 통신 오류·재시도를 담당한다. 수집 주기, 공고의 보관·삭제 기준, 협정보드 판정 규칙을 넣지 않는다.
- **Model / Mapper / Policy**: 데이터 구조, 원본 응답과 내부 데이터 간 변환, 공통 판정·계산 규칙을 역할에 따라 분리한다. 순수 변환·계산 함수는 DB, 네트워크, React에 의존하지 않게 한다. 외부 응답 필드를 여러 화면·Service에서 제각각 해석하지 않는다.
- **Worker / Scheduler**: 실행 시점, 작업 시작·종료, 중복 실행 방지, 중단 후 재개를 담당하며 실제 업무 처리는 Service에 위임한다. 웹앱 재배포와 수집 실행을 독립적으로 관리할 수 있는 구조를 우선하고, 별도 프로세스 분리 시에는 DB 동시 접근과 작업 잠금도 함께 설계한다.
- **Frontend**: Page·Component는 표시와 사용자 상호작용, Hook은 화면 상태와 요청 생명주기, API 모듈은 서버 통신을 담당한다. 화면에서 DB 접근, 외부 서비스 인증키 사용, 서버 업무 규칙의 복제 구현을 하지 않는다.
- 기본 의존 방향은 `Controller / Worker → Service → Repository / External API Client`로 유지한다. 하위 계층에서 상위 계층을 호출하거나 순환 참조를 만들지 않는다.
- 웹앱과 외부 GUI 등 여러 클라이언트가 같은 기능을 사용할 때 업무 규칙과 데이터 조회 기준은 서버 Service에서 공유한다. 각 클라이언트에는 화면 표시와 사용자 입력 처리를 둔다.
- 파일 수를 늘리는 것 자체를 목표로 삼지 않는다. 작은 기능은 필요한 역할만 분리하고, 여러 책임이 섞이거나 독립적으로 변경·검증해야 할 때 분리한다. 하나의 거대한 Service에 모든 흐름을 계속 누적하지 않는다.
- 기존 구조에 맞지 않는 코드가 있으면 해당 기능을 수정·확장하는 범위에서 점진적으로 정리한다. 이 규칙만을 이유로 관련 없는 기능을 일괄 변경하지 않으며, 계층 분리 과정에서도 기존 계산·판정·출력 동작을 유지한다.
- 구조 변경 검증은 화면 테스트에만 의존하지 않는다. 변경한 업무 규칙·데이터 변환·저장소 경계에 맞는 회귀 검증을 수행하고, 실제 운영 반영 여부와 남은 제약을 인계 문서에 기록한다.

## Agreement Score Rules
- 협정보드의 경영점수, 재무비율, 신용평가, 영업기간 계산은 가능한 한 공통 평가 로직을 사용한다.
- 새 발주처나 금액대를 추가할 때 발주처별/금액대별 차이는 별도 계산 함수를 새로 만들기보다 설정값, 배점표, 기준표, 만점, 반올림 규칙으로 반영한다.
- 부채비율과 유동비율처럼 여러 발주처가 공유하는 판정 방식은 공통 로직을 우선 사용하고, 특정 구간 전용 산식을 복사해 구현하지 않는다.
- 신용평가가 없거나 유효기간이 만료된 경우 재무비율 평가로 전환하는 흐름도 공통 로직을 따른다.
- 신용평가 만료 업체에 남아 있는 기존 신용점수, 경영점수, 캐시 값이 재무비율 평가 결과를 덮어쓰지 않도록 주의한다.
- 신인도 가점은 사용자가 별도 상한값을 명시하거나 기준 문서/설정에 상한이 명확히 있는 경우에만 상한을 적용한다.
- 신인도 상한값이 `null`, `undefined`, 빈 값이면 0점 상한이 아니라 "상한 없음"으로 처리한다. `Number(null) === 0` 같은 변환으로 신인도 반영점수를 0점으로 잘라내지 않는다.
- 신인도 개별 반영점수와 신인도 합계는 같은 산식과 같은 상한 처리 기준을 사용해야 한다. 예: 국가철도공단 50억 미만은 `신인도 × 지분 × 0.5/3`이며, 신인도 3점과 지분 80%는 0.40점으로 반영된다.
- 특정 발주처/금액대에서 공통 로직으로 처리하기 어려운 예외가 있으면, 임의로 전용 분기를 만들지 말고 예외 사유와 다른 구간에 미치는 영향 범위를 먼저 확인한다.

## Build, Test, and Development Commands
- `npm run dev` starts the Vite renderer for web development.
- `npm run build` performs a production Vite build.
- `npm run preview` serves the built renderer locally for verification.
- `npm run serve` starts the Node web server with the configured data root.
- `npm run serve:lan` starts the Node web server bound to `0.0.0.0`.
- `npm run serve:prod` builds and serves the production web app.
- `npm run start:dev` runs the current multi-process development stack used during migration.
- Legacy Electron packaging commands such as `npm run start`, `npm run dist:win`, and `npm run dist:portable` may remain for transition purposes, but new work should not depend on them unless explicitly requested.

## Coding Style & Naming Conventions
- Use 2-space indentation for JavaScript and JSX.
- Prefer descriptive camelCase for variables and functions. React components remain PascalCase.
- Follow existing naming patterns: feature directories in kebab-case, component files in PascalCase, helper files in camelCase.
- Run ESLint with `npx eslint src` when touching complex logic. The project uses the config in `eslint.config.js`.

## Testing Guidelines
- Automated tests are not yet established; rely on manual verification within the web app and related local services.
- When adding logic-heavy modules, include ad-hoc scripts or console assertions where useful and document follow-up test needs.
- When migrating legacy behavior, verify that the resulting web behavior matches the prior GUI logic and output.

## Commit & Pull Request Guidelines
- Write imperative, concise commit subjects such as `Normalize file-type lookups in main process`.
- Group related file changes together.
- Pull requests should summarize motivation, list user-facing effects, and note manual test coverage.
- Attach screenshots or logs for UI regressions, migration-sensitive behavior changes, or server/API errors.
- Reference relevant issues or TODOs from `work.md` or `docs/` so maintainers can trace outstanding work.

## Security & Configuration Tips
- Configuration such as file path settings is persisted in `CONFIG_PATH`; avoid committing environment-specific copies.
- Never store production Excel data in the repo. Load local paths through the app's configuration flows.
- Before PC recovery or handoff, verify restoration of root env files and data folders such as `.env`, `.env.local`, `db/`, `template/`, and `템플릿/`.

## Environment & Handoff
- The default development environment is `Windows + WSL + VS Code Remote`.
- Prefer running development commands inside WSL.
- Before handing work to Codex on a new machine, ensure `WSL2`, `Ubuntu`, `Node.js`, `npm`, and `git` are already installed.
- Before installing Codex CLI, confirm `node -v` and `npm -v` work correctly inside WSL.
- Follow `docs/pc백업.md` and `scripts/setup-wsl-dev.sh` for WSL recovery and machine setup.
