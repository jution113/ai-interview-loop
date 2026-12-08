package io.github.jution113.ai_interview_loop.documents;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("TC-01·TC-02·TC-06: 지원 자료 검사 API")
@SuppressWarnings("unchecked")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		properties = "server.address=127.0.0.1")
class DocumentControllerTests {

	@LocalServerPort
	private int port;

	private RestClient client;

	@BeforeEach
	void connect() {
		client = RestClient.create("http://127.0.0.1:" + port + "/api/documents");
	}

	@Test
	@DisplayName("TC-02: 양식을 Markdown 첨부파일로 내려받을 수 있다")
	void downloadsTheTemplate() {
		String body = client.get().uri("/template")
				.retrieve()
				.toEntity(String.class)
				.getBody();
		assertTrue(body.contains("기업명:"));
		assertTrue(body.contains("직무명:"));
	}

	@Test
	@DisplayName("TC-02: 필수 자료만으로 검사하면 유효 결과와 기업·직무를 반환한다")
	void checkSucceedsWithRequiredFilesOnly() {
		Map<String, Object> response = check(
				part("application", "자기소개서 본문입니다."),
				part("companyRole", "기업명: 아이오 소프트\n직무명: 백엔드 개발자\n"),
				null);
		assertTrue((Boolean) response.get("valid"));
		assertEquals("아이오 소프트", response.get("companyName"));
		assertEquals("백엔드 개발자", response.get("roleName"));
		assertTrue(UUID.fromString((String) response.get("checkId")) != null);
	}

	@Test
	@DisplayName("TC-03: 필수 자료가 비어 있으면 무효 결과와 필드별 오류를 반환한다")
	void checkFailsWithoutRequiredFiles() {
		Map<String, Object> response = check(null, null, null);
		assertFalse((Boolean) response.get("valid"));
		Map<String, Object> errors = (Map<String, Object>) response.get("errors");
		assertTrue(errors.containsKey("application"));
		assertTrue(errors.containsKey("companyRole"));
	}

	@Test
	@DisplayName("TC-06: 유효한 검사 없이는 면접을 시작할 수 없다")
	void interviewCannotStartWithoutAValidCheck() {
		RestClient interviews = RestClient.create("http://127.0.0.1:" + port + "/api/interviews");
		try {
			interviews.post().body(Map.of("answerSeconds", 60, "checkId", UUID.randomUUID()))
					.retrieve().body(Map.class);
			throw new AssertionError("expected 409 Conflict");
		} catch (org.springframework.web.client.HttpClientErrorException e) {
			assertEquals(409, e.getStatusCode().value());
		}
	}

	@Test
	@DisplayName("TC-06: 같은 checkId로 중복 시작해도 같은 면접 id를 반환한다")
	void duplicateStartReturnsTheSameInterview() {
		Map<String, Object> checkResponse = check(
				part("application", "자기소개서 본문입니다."),
				part("companyRole", "기업명: 아이오 소프트\n직무명: 백엔드 개발자\n"),
				null);
		UUID checkId = UUID.fromString((String) checkResponse.get("checkId"));
		RestClient interviews = RestClient.create("http://127.0.0.1:" + port + "/api/interviews");
		Map<String, Object> first = interviews.post().body(Map.of("answerSeconds", 60, "checkId", checkId))
				.retrieve().body(Map.class);
		Map<String, Object> second = interviews.post().body(Map.of("answerSeconds", 60, "checkId", checkId))
				.retrieve().body(Map.class);
		assertEquals(first.get("id"), second.get("id"));
	}

	private Map.Entry<String, String> part(String field, String content) {
		return Map.entry(field, content);
	}

	private Map<String, Object> check(Map.Entry<String, String> application, Map.Entry<String, String> companyRole,
			Map.Entry<String, String> portfolio) {
		MultipartBodyBuilder builder = new MultipartBodyBuilder();
		@SuppressWarnings("unchecked")
		Map.Entry<String, String>[] parts = new Map.Entry[]{application, companyRole, portfolio};
		for (Map.Entry<String, String> entry : parts) {
			if (entry == null) continue;
			builder.part(entry.getKey(), entry.getValue().getBytes(StandardCharsets.UTF_8))
					.filename(entry.getKey() + ".txt").contentType(MediaType.TEXT_PLAIN);
		}
		return client.post().uri("/check")
				.contentType(MediaType.MULTIPART_FORM_DATA)
				.body(builder.build())
				.retrieve().body(Map.class);
	}
}
