package io.github.jution113.ai_interview_loop.documents;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("TC-02·TC-05: 기업·직무 통합 자료의 명시적 항목 추출")
class CompanyRoleExtractorTests {

	@Test
	@DisplayName("TC-02: '기업명:'·'직무명:' 한 줄 항목에서 값을 추출한다")
	void extractsExplicitFields() {
		String text = """
				# 기업·직무 통합 자료
				기업명: 아이오 소프트
				직무명:   백엔드 개발자

				## 기업 분석
				본문
				""";
		CompanyRoleExtractor.Result result = CompanyRoleExtractor.extract(text);
		assertEquals("아이오 소프트", result.companyName());
		assertEquals("백엔드 개발자", result.roleName());
		assertTrue(result.errors().isEmpty());
	}

	@Test
	@DisplayName("TC-05: 항목이 없으면 오류를 보고하고 값은 null이다")
	void reportsMissingFields() {
		CompanyRoleExtractor.Result result = CompanyRoleExtractor.extract("기업·직무 통합 자료에 항목이 없습니다.");
		assertNull(result.companyName());
		assertNull(result.roleName());
		assertEquals(2, result.errors().size());
	}

	@Test
	@DisplayName("TC-05: 값이 빈 항목은 누락으로 처리한다")
	void treatsEmptyValueAsMissing() {
		CompanyRoleExtractor.Result result = CompanyRoleExtractor.extract("기업명: \n직무명: 개발자\n");
		assertNull(result.companyName());
		assertEquals("개발자", result.roleName());
		assertEquals(1, result.errors().size());
	}

	@Test
	@DisplayName("TC-05: 같은 항목이 서로 다른 값으로 중복되면 불일치 오류를 보고한다")
	void reportsConflictingDuplicateValues() {
		String text = "기업명: 아이오 소프트\n직무명: 개발자\n기업명: 다른회사\n";
		CompanyRoleExtractor.Result result = CompanyRoleExtractor.extract(text);
		assertNull(result.companyName());
		assertEquals("개발자", result.roleName());
		assertEquals(1, result.errors().size());
	}

	@Test
	@DisplayName("같은 값으로 중복되면 오류 없이 그 값을 사용한다")
	void allowsRepeatedIdenticalValues() {
		String text = "기업명: 아이오 소프트\n기업명: 아이오 소프트\n직무명: 개발자\n";
		CompanyRoleExtractor.Result result = CompanyRoleExtractor.extract(text);
		assertEquals("아이오 소프트", result.companyName());
		assertTrue(result.errors().isEmpty());
	}
}
