# 프로젝트 관리

## GitHub Projects와 Issue 관리

- 신규 Issue와 PR을 생성한 직후 [InterviewLoop Development](https://github.com/users/jution113/projects/6)에 각각 추가한다. GitHub의 각 Issue와 PR에 표시되는 `Projects`에서 보드 연결을 확인한다.
- 신규 Issue의 프로젝트 `Status`를 `Backlog`로 지정하고 확인한 뒤 개발자에게 검토를 요청한다. 기존 Issue를 재사용할 때는 연결을 확인하고 필요한 경우 추가한다. 기존 상태는 작업 단계에 따라 갱신한다.
- 작업 PR은 본문의 `Refs #번호`로 관련 Issue에 연결한다. 작업 진행 상태와 Milestone별 작업 수는 Issue 카드를 기준으로 관리한다.

## Milestone 관리

- [로드맵](roadmap.md)에 Milestone의 범위, 통합 검증 기준, 기존 Issue 배정 내역을 둔다. GitHub 저장소 Milestone은 Issue의 목표 단위를 표시하고, Projects의 Status는 개별 작업 진행을 표시한다.
- 계획 검토용 Issue를 등록할 때 로드맵 범위에 해당하는 저장소 Milestone을 지정한다. 등록 전 기존 Issue와 Milestone을 조회해 동일 항목을 재사용한다. 대상 Milestone이 없으면 사용자에게 확인한다. 기존 Issue와 PR의 상태 및 이력은 보존한다.
- 작업 PR에는 관련 Issue와 같은 저장소 Milestone을 지정한다. `dev → main` 릴리스 PR에는 통합 검증 대상 Milestone을 지정한다.
- 저장소 Milestone의 진행률에는 연결된 Issue와 PR의 상태가 반영된다. Projects에서 작업 수와 진행 상태를 확인할 때는 Issue만 조회한다. 모든 Issue가 종료되어도 범위 충족과 통합 검증은 별도로 확인한다.
- Milestone 자체의 생성·변경·종료, 기존 Issue의 일괄 재배정 및 Projects 뷰 설정 변경은 사용자 승인 후 적용한다. 목표일은 필요한 경우에만 설정한다.

### 기존 Projects 보드 활용

- [InterviewLoop Development의 View 1](https://github.com/users/jution113/projects/6/views/1)을 유지한다. Status 열을 유지하면서 기본 `Milestone` 필드를 카드에 표시하는 구성을 사용한다. 카드에 표시되지 않으면 승인 후 뷰의 표시 필드에서 해당 필드를 켠다.
- 같은 보드에서 `is:issue milestone:"M1. 면접 실행 기반 구축"`으로 해당 Milestone의 Issue를 조회할 수 있다. 필요할 때 다른 Milestone 제목으로 바꾸거나 필터를 해제해 전체 작업을 확인한다. [GitHub Projects 필터 문서](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects)
- 기존 PR 카드는 보존한다. Milestone별 진행을 집계할 때는 Issue 필터를 사용한다.

### 통합 검증과 Milestone 종료

1. 해당 범위의 작업 완료, 관련 Issue의 상태, 예외 및 미검증 항목을 확인한다.
2. 병합 후보 `dev` 커밋과 `main` 대비 변경 범위를 확인한 뒤 로드맵 기준으로 통합·회귀 검증을 수행한다. 다음 Milestone 작업이 포함되어 있으면 그 변경과 검증 범위를 사용자에게 알리고 병합 범위를 확인한다.
3. `dev → main` PR에 검증 기준 커밋, 범위, 실제 결과와 미해결 항목을 기록한다. 후보 커밋이 변경되면 변경의 영향에 따라 필요한 검증을 다시 수행한다.
4. Milestone의 모든 작업과 필수 통합 검증이 완료되면 사용자에게 릴리스(`main` 병합)와 Milestone 종료 승인을 요청한다. 병합 방식은 [Git 컨벤션](conventions.md)을 따른다.
5. `main` 병합을 확인하고 승인된 Milestone을 종료한다. 로드맵에 통합 검증 결과와 병합 PR을 연결한다.

## 상태 갱신과 완료 기준

| 상태 | 진입 조건 | 다음 행동 |
| --- | --- | --- |
| `Backlog` | 구현·검증 계획을 담은 Issue 등록 완료 | 개발자가 계획을 검토한다. |
| `Ready` | 개발자가 Issue 계획을 승인 | AI가 작업을 시작한다. |
| `In Progress` | 구현·테스트·자체 리뷰 착수 또는 PR 수정 요청 접수 | AI가 검증 후 PR을 생성하거나 기존 PR을 갱신한다. |
| `In Review` | PR 생성 및 리뷰 준비 완료 또는 수정 후 재검증 완료 | 개발자가 코드 리뷰와 필요한 수동 검증을 수행한다. |
| `Done` | 최종 승인 후 PR 병합 및 Issue 종료 확인 | 로드맵을 갱신한다. |

PR 검토에서 발견한 문제는 승인된 계획과 비교해 처리한다.

- 범위 안에서 해결할 수 있는 문제는 기존 Issue를 `In Progress`로 돌리고 같은 작업 브랜치와 PR에서 수정한다.
- 요구사항, 인수 기준 또는 주요 설계가 바뀌어야 하면 기존 Issue의 계획을 갱신하고 개발자의 재승인을 기다린다. 재승인 후 `In Progress`에서 해당 변경을 재개하고 같은 PR에 반영한다.
- 기존 작업 범위를 벗어난 개선 사항은 별도 Issue로 등록하고 `Backlog`에서 검토한다.

같은 PR에서 수정한 항목은 재검증 결과를 PR에 기록한 뒤 기존 Issue를 `In Review`로 되돌린다. 로드맵, Issue, PR 및 Projects 상태를 일관되게 유지한다.
