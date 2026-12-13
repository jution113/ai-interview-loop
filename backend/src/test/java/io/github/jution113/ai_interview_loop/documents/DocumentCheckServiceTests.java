package io.github.jution113.ai_interview_loop.documents;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("TC-03·TC-04·TC-06: 자료 검사의 단일 슬롯 보관과 면접 시작 1회 처리")
class DocumentCheckServiceTests {

	private final DocumentCheckService service = new DocumentCheckService();

	private MockMultipartFile txt(String field, String content) {
		return new MockMultipartFile(field, field + ".txt", "text/plain", content.getBytes(StandardCharsets.UTF_8));
	}

	private DocumentCheckResult validCheck() {
		return service.check(
				txt("application", "자기소개서 본문입니다."),
				txt("companyRole", "기업명: 아이오 소프트\n직무명: 백엔드 개발자\n"),
				null);
	}

	@Test
	@DisplayName("TC-02: 필수 두 파일만으로 유효한 결과와 기업·직무를 반환한다")
	void validatesWithRequiredFilesOnly() {
		DocumentCheckResult result = validCheck();
		assertTrue(result.valid());
		assertEquals("아이오 소프트", result.companyName());
		assertEquals("백엔드 개발자", result.roleName());
		assertTrue(result.errors().isEmpty());
	}

	@Test
	@DisplayName("TC-03: 필수 자료가 없으면 무효 결과와 필드별 오류를 반환한다")
	void reportsMissingRequiredFiles() {
		DocumentCheckResult result = service.check(null, null, null);
		assertFalse(result.valid());
		assertTrue(result.errors().containsKey("application"));
		assertTrue(result.errors().containsKey("companyRole"));
	}

	@Test
	@DisplayName("TC-03: 선택 포트폴리오만 실패해도 전체 결과가 무효화된다")
	void portfolioFailureInvalidatesTheWholeCheck() {
		MockMultipartFile portfolio = new MockMultipartFile("portfolio", "p.docx", "application/octet-stream",
				"본문".getBytes(StandardCharsets.UTF_8));
		DocumentCheckResult result = service.check(
				txt("application", "자기소개서"),
				txt("companyRole", "기업명: 회사\n직무명: 직무\n"),
				portfolio);
		assertFalse(result.valid());
		assertTrue(result.errors().containsKey("portfolio"));
		assertFalse(result.errors().containsKey("application"));
		assertFalse(result.errors().containsKey("companyRole"));
	}

	@Test
	@DisplayName("TC-04: 파일 크기가 10MiB를 넘으면 무효 처리한다")
	void rejectsFileOverSizeLimit() {
		MockMultipartFile oversized = new MockMultipartFile("application", "application.txt", "text/plain",
				new byte[(int) DocumentLimits.MAX_FILE_BYTES + 1]);
		DocumentCheckResult result = service.check(oversized, txt("companyRole", "기업명: 회사\n직무명: 직무\n"), null);
		assertFalse(result.valid());
		assertTrue(result.errors().get("application").getFirst().contains("10MiB"));
	}

	@Test
	@DisplayName("TC-04: 추출 텍스트 합계가 한도를 넘으면 일반 오류로 무효 처리한다")
	void rejectsWhenTotalExtractedTextExceedsLimit() {
		String huge = "글".repeat(DocumentLimits.MAX_TOTAL_EXTRACTED_CHARS);
		DocumentCheckResult result = service.check(
				txt("application", huge),
				txt("companyRole", "기업명: 회사\n직무명: 직무\n"),
				null);
		assertFalse(result.valid());
		assertTrue(result.errors().containsKey("general"));
	}

	@Test
	@DisplayName("TC-06: 체크 없이 또는 잘못된 checkId로 시작을 시도하면 거절된다")
	void rejectsStartWithoutValidCheck() {
		DocumentCheckService.StartAttempt attempt = service.tryStart(UUID.randomUUID(), r -> UUID.randomUUID());
		assertFalse(attempt.accepted());
	}

	@Test
	@DisplayName("TC-06: 유효하지 않은 검사 결과로는 시작할 수 없다")
	void rejectsStartWithInvalidCheck() {
		DocumentCheckResult invalid = service.check(null, null, null);
		DocumentCheckService.StartAttempt attempt = service.tryStart(invalid.checkId(), r -> UUID.randomUUID());
		assertFalse(attempt.accepted());
	}

	@Test
	@DisplayName("TC-06: 같은 checkId로 중복 시작해도 면접은 한 번만 생성된다")
	void startsExactlyOnceForDuplicateRequests() {
		DocumentCheckResult result = validCheck();
		AtomicInteger created = new AtomicInteger();
		DocumentCheckService.StartAttempt first = service.tryStart(result.checkId(), r -> {
			created.incrementAndGet();
			return UUID.randomUUID();
		});
		DocumentCheckService.StartAttempt second = service.tryStart(result.checkId(), r -> {
			created.incrementAndGet();
			return UUID.randomUUID();
		});
		assertTrue(first.accepted());
		assertTrue(second.accepted());
		assertEquals(first.interviewId(), second.interviewId());
		assertEquals(1, created.get());
	}

	@Test
	@DisplayName("TC-07: 새 검사가 이전 checkId를 무효화한다")
	void newCheckInvalidatesThePreviousCheckId() {
		DocumentCheckResult first = validCheck();
		DocumentCheckResult second = validCheck();
		assertTrue(service.find(second.checkId()).isPresent());
		assertFalse(service.find(first.checkId()).isPresent());
	}
}
