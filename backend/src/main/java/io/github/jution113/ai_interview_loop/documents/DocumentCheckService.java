package io.github.jution113.ai_interview_loop.documents;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * 지원 자료 자동 검사와 최신 검사 결과 한 건의 서버 메모리 보관을 담당한다.
 * 새 검사는 이전 결과를 교체하고, 면접 시작은 유효한 최신 결과에서만 한 번만 처리한다.
 */
@Service
public class DocumentCheckService {

	private Slot slot;

	public synchronized DocumentCheckResult check(MultipartFile application, MultipartFile companyRole, MultipartFile portfolio) {
		Map<String, List<String>> errors = new LinkedHashMap<>();
		String applicationText = extractRequired(application, "application", "자기소개서", errors);
		String companyRoleText = extractRequired(companyRole, "companyRole", "기업·직무 통합 자료", errors);
		String portfolioText = extractOptional(portfolio, "portfolio", errors);

		String companyName = null;
		String roleName = null;
		if (companyRoleText != null) {
			CompanyRoleExtractor.Result parsed = CompanyRoleExtractor.extract(companyRoleText);
			companyName = parsed.companyName();
			roleName = parsed.roleName();
			if (!parsed.errors().isEmpty()) {
				errors.computeIfAbsent("companyRole", key -> new ArrayList<>()).addAll(parsed.errors());
			}
		}

		long totalChars = 0;
		for (String text : new String[]{applicationText, companyRoleText, portfolioText}) {
			if (text != null) totalChars += text.length();
		}
		if (totalChars > DocumentLimits.MAX_TOTAL_EXTRACTED_CHARS) {
			errors.computeIfAbsent("general", key -> new ArrayList<>())
					.add("추출한 텍스트 전체 길이가 %,d자를 초과했습니다. 자료를 줄여 다시 첨부하세요."
							.formatted(DocumentLimits.MAX_TOTAL_EXTRACTED_CHARS));
		}

		DocumentCheckResult result = new DocumentCheckResult(UUID.randomUUID(), errors.isEmpty(),
				companyName, roleName, errors, applicationText, companyRoleText, portfolioText);
		this.slot = new Slot(result, null);
		return result;
	}

	public synchronized Optional<DocumentCheckResult> find(UUID checkId) {
		return currentIfMatches(checkId).map(Slot::result);
	}

	/**
	 * 최신 검사 결과가 유효하고 checkId가 일치할 때만 interviewFactory를 한 번 호출해 면접을 시작한다.
	 * 같은 checkId로 다시 호출하면 새 면접을 만들지 않고 이미 시작된 면접 id를 반환한다.
	 */
	public synchronized StartAttempt tryStart(UUID checkId, Function<DocumentCheckResult, UUID> interviewFactory) {
		Slot current = currentIfMatches(checkId).orElse(null);
		if (current == null || !current.result().valid()) {
			return StartAttempt.rejected();
		}
		if (current.startedInterviewId() != null) {
			return StartAttempt.accepted(current.startedInterviewId());
		}
		UUID interviewId = interviewFactory.apply(current.result());
		this.slot = new Slot(current.result(), interviewId);
		return StartAttempt.accepted(interviewId);
	}

	private Optional<Slot> currentIfMatches(UUID checkId) {
		Slot current = this.slot;
		if (current == null || !current.result().checkId().equals(checkId)) return Optional.empty();
		return Optional.of(current);
	}

	private String extractRequired(MultipartFile file, String field, String label, Map<String, List<String>> errors) {
		if (file == null || file.isEmpty()) {
			errors.computeIfAbsent(field, key -> new ArrayList<>()).add(label + "를 첨부하세요.");
			return null;
		}
		return extract(file, field, errors);
	}

	private String extractOptional(MultipartFile file, String field, Map<String, List<String>> errors) {
		if (file == null || file.isEmpty()) return null;
		return extract(file, field, errors);
	}

	private String extract(MultipartFile file, String field, Map<String, List<String>> errors) {
		if (file.getSize() > DocumentLimits.MAX_FILE_BYTES) {
			errors.computeIfAbsent(field, key -> new ArrayList<>())
					.add("파일 크기가 10MiB를 초과합니다. 더 작은 파일로 다시 첨부하세요.");
			return null;
		}
		byte[] content;
		try {
			content = file.getBytes();
		} catch (IOException e) {
			errors.computeIfAbsent(field, key -> new ArrayList<>()).add("파일을 읽을 수 없습니다. 다시 첨부하세요.");
			return null;
		}
		TextExtractor.Result result = TextExtractor.extract(file.getOriginalFilename(), content);
		if (result instanceof TextExtractor.Failure failure) {
			errors.computeIfAbsent(field, key -> new ArrayList<>()).add(failure.reason());
			return null;
		}
		return ((TextExtractor.Success) result).text();
	}

	public record StartAttempt(boolean accepted, UUID interviewId) {
		static StartAttempt rejected() {
			return new StartAttempt(false, null);
		}

		static StartAttempt accepted(UUID interviewId) {
			return new StartAttempt(true, interviewId);
		}
	}

	private record Slot(DocumentCheckResult result, UUID startedInterviewId) {}
}
