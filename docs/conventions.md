# Git 컨벤션

## 1. 기본 원칙

- `main`은 검증을 마친 `dev`를 병합하는 기본 브랜치로 유지한다.
- `dev`는 작업 브랜치를 병합하고 통합 검증을 수행하는 브랜치로 유지한다.
- 로드맵의 검증 가능한 작업 하나를 기준으로 Issue, 브랜치 및 PR을 구성한다.
- 민감정보, 실제 지원 자료, API 키, 생성물을 커밋하지 않는다.
  필요한 설정 예시는 비밀값 없이 제공한다.

## 2. 브랜치

형식: `<type>/<short-description>` (영문 소문자, kebab-case)

| 유형 | 용도 | 예시 |
| --- | --- | --- |
| feat | 기능 추가 | feat/interview-session |
| fix | 버그 수정 | fix/question-retry |
| refactor | 동작 변경 없는 구조 개선 | refactor/session-service |
| test | 테스트 추가·개선 | test/session-state |
| docs | 문서 변경 | docs/verification-guide |
| chore | 설정·빌드·유지보수 | chore/ci-setup |

Issue 계획 승인 후 최신 `dev`를 기준으로 작업 브랜치를 분기한다.
관련 없는 변경은 별도 브랜치로 분리한다.
기존 작업이 있다면 덮어쓰지 않는다.

## 3. 커밋

Conventional Commits 형태를 사용한다.

```text
<type>(<scope>): <description>
```

scope는 선택 사항이다. 제목은 변경의 목적을 간결히 설명하고,
필요한 경우 본문에 이유와 영향을 기록한다.

- `feat(backend): 면접 세션 저장 기능 추가`
- `fix(frontend): 타이머 종료 시 중복 제출 방지`
- `test(backend): 질문 재시도 한도 검증`
- `docs: 검증 절차 추가`

유형은 브랜치 표와 동일하게 사용하며, 필요하면 ci, build, perf를 추가한다.
하나의 커밋은 논리적으로 일관된 변경을 담는다.
기능과 그 기능을 검증하는 테스트는 같은 커밋에 포함해도 된다.

## 4. Issue 및 Pull Request

### 4.1. 공통 작성 원칙

- 작성 직전에 해당 템플릿의 최신 내용을 확인한다.
- 템플릿의 섹션 제목, 순서, 체크박스, 표 등 Markdown 형식을 준수한다.
- 체크박스(`- [ ]`)를 일반 불릿으로 변경하지 않는다.
- 지정된 항목을 임의로 생략하지 않으며, 적용 대상이 아닌 항목은
  해당 없음과 그 사유를 기록한다.
- 등록 전에 템플릿 준수 여부를 확인한다.
- 실제로 완료하거나 검증한 항목만 체크한다.

### 4.2. 작업 분류 규칙

Issue와 PR은 일관된 기준으로 작업 유형과 영역을 분류한다.

#### Type

Issue의 Type은 작업의 목적을 나타낸다.

| Type | 용도 |
| --- | --- |
| Feature | 신규 기능 추가 및 기능 개선 |
| Bug | 기존 기능의 오류 수정 |
| Task | 리팩토링, 테스트, 문서, 설정 및 유지보수 |

PR의 작업 유형은 Conventional Commits 형식의 제목으로 구분한다.

#### Label

Issue와 PR은 다음 영역별 Label을 공통으로 사용한다.

| Label | 용도 |
| --- | --- |
| area:backend | 백엔드 |
| area:frontend | 프런트엔드 |
| area:ai | AI 연동, 프롬프트 및 품질 |
| area:infra | 인프라, CI/CD 및 빌드 환경 |
| area:docs | 문서 |
| area:test | 독립적인 테스트 및 검증 작업 |

#### 적용 원칙

- 모든 작업 Issue에는 적절한 Type 하나를 지정한다.
- Issue와 PR에는 주요 작업 영역에 해당하는 Label을
  하나 이상 지정한다.
- 여러 영역에 걸친 작업에는 복수의 Label을 지정할 수 있다.
- PR은 관련 Issue의 영역별 Label을 기본적으로 계승하되,
  실제 변경 범위에 따라 조정한다.
- 기능 구현에 수반되는 일반적인 테스트와 문서 수정에는
  별도의 테스트 및 문서 Label을 강제하지 않는다.
- 작업 유형 및 진행 상태와 중복되는 Label은 사용하지 않는다.
- 진행 상태는 GitHub Projects의 Status로 관리하고,
  우선순위는 필요한 경우 Priority로 관리한다.
- 기존 분류로 표현하기 어려운 경우에만 새로운 분류를 제안한다.
- 사용자 승인 없이 새로운 Type이나 Label을 생성하지 않는다.

### 4.3. Issue

- `.github/ISSUE_TEMPLATE/feature.md` 또는 `.github/ISSUE_TEMPLATE/implementation.md`를 사용한다.
- 작업 목적, 요구사항, 범위, 구현 계획, 인수 기준, 검증 계획 및 의존성을 기록한다.
- 각 검증 시나리오에 고유 ID를 부여한다.
- 기존에 동일한 작업의 Issue가 있으면 재사용한다.
- Issue 등록 시 기존 Milestone을 지정한다. 배정 규칙은 [프로젝트 관리](project-management.md#milestone-관리)를 따른다.
- 신규 Issue를 InterviewLoop Development 보드에 추가하고, `Projects` 연결과 `Backlog` 상태를 확인한다. 기존 Issue를 재사용할 때도 보드 연결을 확인한다. 자세한 절차는 [프로젝트 관리](project-management.md#github-projects와-issue-관리)를 따른다.
- Issue 등록 후 사용자에게 계획 검토를 요청한다. 계획 승인은 작업 브랜치 생성, 구현, 테스트, 원격 push 및 작업 PR 생성 권한을 포함한다.

### 4.4. Pull Request

- 제목은 커밋 제목과 동일한 Conventional Commits 형식을 사용한다.
- `.github/pull_request_template.md`를 사용한다.
- 목적, 변경 범위, 관련 로드맵·ADR·Issue, 검증 결과,
  미검증 사항을 기록한다.
- PR 등록 시 GitHub의 Milestone 필드에 해당 Milestone을 지정하고,
  등록 후 지정 값을 확인한다. 배정은 [프로젝트 관리](project-management.md#milestone-관리)를 따른다.
- 작업 PR과 릴리스 PR을 생성한 직후 InterviewLoop Development 보드에 추가하고, PR의 `Projects`에서 연결을 확인한다.
- 작업 PR에서 `Refs #번호`로 관련 Issue를 참조한다. Issue의 인수 기준과 검증 시나리오 ID를 PR의 실제 결과에 대응시킨다.
- 자동화 테스트 및 AI 자체 리뷰를 마친 뒤 작업 PR을 생성한다. 개발자 코드 리뷰 및 수동 검증은 PR에서 진행한다.
- 리뷰 수정은 기존 작업 브랜치에 추가 커밋으로 반영하고 같은 PR을 갱신한다. 수정 근거, 리뷰 이력 및 재검증 결과를 PR에 남긴다.
- AI가 수행한 테스트 및 리뷰 결과와 개발자가 직접 확인한 결과를 구분한다.
- 작업 PR의 대상은 `dev`로, 통합 검증을 마친 `dev`의 PR 대상은
  `main`으로 설정한다.
- 최신 변경본의 필수 테스트·개발자 리뷰·수동 검증과 수정 요청 해결을 확인하고 사용자의 최종 승인 후 병합한다. 관련 Issue는 병합 확인 후 종료한다.
- CI 도입 후에는 병합 대상 PR에 지정된 필수 CI 검사가 모두 통과해야 한다.
  검사 설정과 검증 범위는 [검증 가이드](validation/validation-guide.md#7-ci-도입)를 따른다.

## 5. 병합 및 브랜치 정리

### 5.1. 병합 단위와 방식

- 작업 브랜치를 `dev`에 병합할 때는 squash merge를 기본으로 한다.
- `dev → main` 병합은 Milestone 단위로 수행한다. [프로젝트 관리](project-management.md#통합-검증과-milestone-종료)에 따라 해당 Milestone의 모든 작업을 완료하고, 병합 후보 커밋의 통합 검증을 통과한 뒤 사용자 릴리스 승인을 받아 merge commit 방식으로 병합한다.
- 병합 이후에도 `dev`는 다음 개발 작업의 기준 브랜치로 유지한다.

### 5.2. 병합 후 정리

PR이 정상적으로 병합되었음을 확인한 후 다음 절차를 수행한다.

- 로컬 및 원격 브랜치 상태와 PR의 병합 여부를 확인한다.
- 병합이 완료되어 삭제 가능한 로컬 및 원격 작업 브랜치를 식별한다.
- `main`, `dev` 등 지속적으로 사용하는 브랜치는 삭제 대상에서 제외한다.
- 미병합 변경사항이 있거나 다른 작업에서 사용 중인 브랜치는
  삭제 대상에서 제외한다.
- Squash Merge의 경우 커밋 포함 여부만으로 판단하지 않고
  PR의 실제 병합 상태와 미반영 변경사항을 확인한다.
- 삭제 대상, 보존 대상 및 판단 근거를 사용자에게 제시하고 승인을 받는다.

사용자 승인 이후 다음 작업을 수행한다.

- 미커밋 변경사항을 확인하고 병합 대상 브랜치로 전환한다.
- 병합 대상 브랜치를 최신 상태로 동기화한다.
- 승인된 로컬 및 원격 작업 브랜치를 삭제한다.
- `git fetch --prune`을 실행하여 불필요한 원격 추적 참조를 정리한다.
- 강제 삭제가 필요한 경우 사유를 설명하고 별도의 승인을 받는다.
- 정리 결과와 남은 브랜치를 사용자에게 보고한다.

관련 문서:
[검증 가이드](validation/validation-guide.md),
[AGENTS.md](../AGENTS.md).
