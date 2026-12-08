package io.github.jution113.ai_interview_loop.documents;

final class DocumentLimits {

	private DocumentLimits() {}

	static final long MAX_FILE_BYTES = 10L * 1024 * 1024;
	static final int MAX_PDF_PAGES = 100;
	static final int MAX_TOTAL_EXTRACTED_CHARS = 200_000;
}
