package io.github.jution113.ai_interview_loop.documents;

final class CompanyRoleTemplate {

	private CompanyRoleTemplate() {}

	static final String FILENAME = "기업-직무-통합자료-양식.md";

	// 기업명·직무명은 CompanyRoleExtractor가 "라벨: 값" 한 줄 형식으로만 인식한다.
	static final String CONTENT = """
			# 기업·직무 통합 자료

			이 양식으로 작성한 뒤 PDF, Markdown(.md) 또는 TXT로 첨부하세요.
			기업명과 직무명은 아래 형식을 지켜 한 줄로 작성해야 자동으로 인식됩니다.

			기업명: (예: 아이오 소프트)
			직무명: (예: 백엔드 개발자)

			## 기업 분석

			(기업의 비전, 사업 영역, 최근 이슈 등 조사한 내용을 입력하세요.)

			## 직무 분석

			(직무에 필요한 역량, 채용공고의 핵심 내용 등 조사한 내용을 입력하세요.)
			""";
}
