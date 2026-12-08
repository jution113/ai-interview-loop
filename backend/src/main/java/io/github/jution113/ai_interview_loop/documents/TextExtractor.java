package io.github.jution113.ai_interview_loop.documents;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;

/** TXT·Markdown·PDF에서 텍스트를 추출한다. 서명·암호·OCR 등 지원하지 않는 입력은 실패로 반환한다. */
final class TextExtractor {

	private static final Charset CP949 = Charset.forName("x-windows-949");

	private TextExtractor() {}

	sealed interface Result permits Success, Failure {}

	record Success(String text) implements Result {}

	record Failure(String reason) implements Result {}

	static Result extract(String filename, byte[] content) {
		if (content.length == 0) {
			return new Failure("파일 내용이 비어 있습니다.");
		}
		String lower = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
		if (lower.endsWith(".pdf")) {
			return extractPdf(content);
		}
		if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
			return decodeStrict(content, StandardCharsets.UTF_8)
					.<Result>map(Success::new)
					.orElseGet(() -> new Failure("Markdown 파일을 UTF-8로 읽을 수 없습니다."));
		}
		if (lower.endsWith(".txt")) {
			return decodeStrict(content, StandardCharsets.UTF_8)
					.or(() -> decodeStrict(content, CP949))
					.<Result>map(Success::new)
					.orElseGet(() -> new Failure("TXT 파일을 UTF-8 또는 CP949로 읽을 수 없습니다."));
		}
		return new Failure("지원하지 않는 파일 형식입니다. PDF, Markdown, TXT만 지원합니다.");
	}

	private static Optional<String> decodeStrict(byte[] content, Charset charset) {
		byte[] body = stripUtf8Bom(content, charset);
		try {
			CharBuffer decoded = charset.newDecoder()
					.onMalformedInput(CodingErrorAction.REPORT)
					.onUnmappableCharacter(CodingErrorAction.REPORT)
					.decode(ByteBuffer.wrap(body));
			return Optional.of(decoded.toString());
		} catch (CharacterCodingException e) {
			return Optional.empty();
		}
	}

	private static byte[] stripUtf8Bom(byte[] content, Charset charset) {
		boolean hasBom = charset.equals(StandardCharsets.UTF_8) && content.length >= 3
				&& (content[0] & 0xFF) == 0xEF && (content[1] & 0xFF) == 0xBB && (content[2] & 0xFF) == 0xBF;
		return hasBom ? Arrays.copyOfRange(content, 3, content.length) : content;
	}

	private static Result extractPdf(byte[] content) {
		try (PDDocument document = Loader.loadPDF(content)) {
			if (document.isEncrypted()) {
				return new Failure("암호가 설정된 PDF는 지원하지 않습니다.");
			}
			int pages = document.getNumberOfPages();
			if (pages == 0) {
				return new Failure("PDF에 페이지가 없습니다.");
			}
			if (pages > DocumentLimits.MAX_PDF_PAGES) {
				return new Failure("PDF 페이지 수가 %d페이지를 초과합니다.".formatted(DocumentLimits.MAX_PDF_PAGES));
			}
			String text = new PDFTextStripper().getText(document);
			if (text == null || text.isBlank()) {
				return new Failure("PDF에서 텍스트를 추출할 수 없습니다. 스캔 이미지로 만든 PDF는 지원하지 않습니다.");
			}
			return new Success(text);
		} catch (InvalidPasswordException e) {
			return new Failure("암호가 설정된 PDF는 지원하지 않습니다.");
		} catch (IOException e) {
			return new Failure("PDF 파일을 열 수 없습니다. 손상된 파일일 수 있습니다.");
		}
	}
}
