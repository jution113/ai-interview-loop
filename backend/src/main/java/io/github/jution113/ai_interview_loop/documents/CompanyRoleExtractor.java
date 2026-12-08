package io.github.jution113.ai_interview_loop.documents;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 기업·직무 통합 자료에서 "기업명:"·"직무명:" 한 줄 항목만 명시적으로 읽는다. */
final class CompanyRoleExtractor {

	private static final Pattern COMPANY_NAME = fieldPattern("기업명");
	private static final Pattern ROLE_NAME = fieldPattern("직무명");

	private CompanyRoleExtractor() {}

	record Result(String companyName, String roleName, List<String> errors) {}

	static Result extract(String text) {
		List<String> errors = new ArrayList<>();
		String companyName = field(text, COMPANY_NAME, "기업명", errors);
		String roleName = field(text, ROLE_NAME, "직무명", errors);
		return new Result(companyName, roleName, errors);
	}

	private static Pattern fieldPattern(String label) {
		return Pattern.compile("(?m)^[ \\t]*" + label + "[ \\t]*[:：][ \\t]*(.+?)[ \\t]*$");
	}

	private static String field(String text, Pattern pattern, String label, List<String> errors) {
		Matcher matcher = pattern.matcher(text);
		LinkedHashSet<String> values = new LinkedHashSet<>();
		while (matcher.find()) {
			String value = matcher.group(1).trim();
			if (!value.isEmpty()) values.add(value);
		}
		if (values.isEmpty()) {
			errors.add(label + " 항목을 찾을 수 없습니다. 양식의 \"" + label + ": 값\" 형식을 지켜 작성한 뒤 다시 첨부하세요.");
			return null;
		}
		if (values.size() > 1) {
			errors.add(label + "이 서로 다른 값으로 여러 번 적혀 있습니다. 하나의 값으로 통일한 뒤 다시 첨부하세요.");
			return null;
		}
		return values.iterator().next();
	}
}
