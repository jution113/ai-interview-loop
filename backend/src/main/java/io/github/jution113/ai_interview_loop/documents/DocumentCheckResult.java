package io.github.jution113.ai_interview_loop.documents;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** 최신 자료 검사 결과 한 건. 서버 메모리의 단일 슬롯에만 보관한다. */
public record DocumentCheckResult(
		UUID checkId,
		boolean valid,
		String companyName,
		String roleName,
		Map<String, List<String>> errors,
		String applicationText,
		String companyRoleText,
		String portfolioText) {
}
