# InterviewLoop

InterviewLoop는 데스크톱 브라우저에서 한국어 음성 면접을 연습하는 로컬 웹 앱입니다. 현재 M1에서는 모의 질문, 준비·답변 타이머, 마이크 권한 확인, 답변 녹음, 실시간 음량·저음량 안내, 모의 음성 변환(STT)을 체험할 수 있습니다.

## 로컬에서 실행하기

JDK 21, 데스크톱 Chrome, 마이크가 필요합니다. 저장소 루트에서 실행합니다.

```sh
backend/gradlew -p backend bootRun --args='--server.address=127.0.0.1'
```

Chrome에서 [http://localhost:8080](http://localhost:8080)에 접속합니다. Spring Boot가 API와 화면을 함께 제공합니다.

1. 가상의 자기소개서와 기업·직무 조사 자료를 각각 TXT 파일로 만들어 첨부합니다. 포트폴리오와 API 키 입력은 생략할 수 있습니다.
2. **마이크 점검**에서 **테스트 시작**을 누르고, Chrome이 권한을 요청하면 허용합니다. 말할 때 음량 표시가 반응하는지 확인합니다. 답변 제한 시간은 기본 60초이며 90초 또는 120초로 바꿀 수 있습니다.
3. **면접 시작**을 누르면 모의 질문과 10초 준비 타이머가 표시됩니다. 준비 시간이 끝나거나 **바로 답변**을 누르면 답변 타이머와 녹음이 시작됩니다.
4. **답변 완료**를 누르거나 시간이 끝나면 녹음을 마치고, 모의 STT를 거쳐 다음 질문이나 면접 종료 흐름으로 이어집니다.

실제 문서 텍스트 추출과 AI 질문 생성은 M2, 실제 STT는 M3에서 다룹니다.

## 개발 검증

백엔드 빌드 및 테스트는 저장소 루트에서 실행합니다.

```sh
backend/gradlew -p backend build
```

브라우저 테스트에는 JDK 21과 Node.js 22가 필요합니다. 저장소 루트에서 아래 명령을 실행합니다. Playwright가 테스트용 서버를 기동하고 모의 마이크로 실행합니다.

```sh
cd frontend
npm ci
npx playwright install chromium
npm test
```

## 프로젝트 문서

- [MVP 기획서](docs/mvp-spec.md)
- [아키텍처](docs/architecture.md)
- [로드맵](docs/roadmap.md)
- [개발 및 검증 절차](AGENTS.md)
