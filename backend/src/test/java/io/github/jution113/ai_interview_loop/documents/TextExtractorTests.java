package io.github.jution113.ai_interview_loop.documents;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("TC-01·TC-03·TC-04: TXT·Markdown·PDF 텍스트 추출")
class TextExtractorTests {

	@Test
	@DisplayName("TC-01: UTF-8(BOM 포함)과 CP949 TXT에서 한국어를 추출한다")
	void extractsTxtInSupportedEncodings() {
		String text = "자기소개서 본문: 한국어 지원 자료입니다.";
		byte[] bom = concat(new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF}, text.getBytes(StandardCharsets.UTF_8));
		assertSuccess(TextExtractor.extract("a.txt", bom), text);

		byte[] cp949 = text.getBytes(java.nio.charset.Charset.forName("x-windows-949"));
		assertSuccess(TextExtractor.extract("a.txt", cp949), text);
	}

	@Test
	@DisplayName("TC-01: Markdown은 UTF-8로 추출한다")
	void extractsMarkdown() {
		String text = "# 기업·직무 통합 자료\n기업명: 한글소프트\n";
		assertSuccess(TextExtractor.extract("a.md", text.getBytes(StandardCharsets.UTF_8)), text);
	}

	@Test
	@DisplayName("TC-01·TC-04: PDF는 페이지 한도 안에서 텍스트를 추출한다")
	void extractsPdfWithinPageLimit() throws IOException {
		// Standard14Fonts는 한글 글리프가 없어 테스트 PDF 생성에는 ASCII 본문을 쓴다.
		// 추출 로직 자체는 언어와 무관하며, 한국어 PDF 추출은 실제 Hangul 글꼴이 임베드된 파일로 수동 검증한다.
		byte[] pdf = pdfWithPages(1, "Fictional test content");
		TextExtractor.Result result = TextExtractor.extract("a.pdf", pdf);
		assertInstanceOf(TextExtractor.Success.class, result);
		assertTrue(((TextExtractor.Success) result).text().contains("Fictional test content"));
	}

	@Test
	@DisplayName("TC-04: PDF 페이지 수가 한도를 초과하면 실패한다")
	void rejectsPdfOverPageLimit() throws IOException {
		byte[] pdf = pdfWithPages(DocumentLimits.MAX_PDF_PAGES + 1, "content");
		TextExtractor.Result result = TextExtractor.extract("a.pdf", pdf);
		assertInstanceOf(TextExtractor.Failure.class, result);
	}

	@Test
	@DisplayName("TC-03: 빈 파일, 암호화·손상 PDF, 미지원 형식, 읽을 수 없는 TXT는 실패를 반환한다")
	void rejectsUnreadableOrUnsupportedInputs() throws IOException {
		assertInstanceOf(TextExtractor.Failure.class, TextExtractor.extract("a.txt", new byte[0]));
		assertInstanceOf(TextExtractor.Failure.class, TextExtractor.extract("a.docx", "본문".getBytes(StandardCharsets.UTF_8)));
		assertInstanceOf(TextExtractor.Failure.class, TextExtractor.extract("a.pdf", new byte[]{1, 2, 3, 4}));
		assertInstanceOf(TextExtractor.Failure.class, TextExtractor.extract("a.pdf", encryptedPdf()));

		// 0x80은 UTF-8과 CP949(x-windows-949) 모두에서 단독으로 올 수 없는 바이트다.
		assertInstanceOf(TextExtractor.Failure.class, TextExtractor.extract("a.txt", new byte[]{(byte) 0x80}));
	}

	@Test
	@DisplayName("TC-03: 스캔 이미지로 만든 것처럼 텍스트가 없는 PDF는 추출 실패로 처리한다")
	void rejectsPdfWithoutExtractableText() throws IOException {
		try (PDDocument document = new PDDocument()) {
			document.addPage(new PDPage());
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			document.save(out);
			assertInstanceOf(TextExtractor.Failure.class, TextExtractor.extract("scan.pdf", out.toByteArray()));
		}
	}

	private byte[] pdfWithPages(int pages, String content) throws IOException {
		try (PDDocument document = new PDDocument()) {
			for (int i = 0; i < pages; i++) {
				PDPage page = new PDPage();
				document.addPage(page);
				try (PDPageContentStream stream = new PDPageContentStream(document, page)) {
					stream.beginText();
					stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
					stream.newLineAtOffset(50, 700);
					stream.showText(content);
					stream.endText();
				}
			}
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			document.save(out);
			return out.toByteArray();
		}
	}

	private byte[] encryptedPdf() throws IOException {
		try (PDDocument document = new PDDocument()) {
			document.addPage(new PDPage());
			StandardProtectionPolicy policy = new StandardProtectionPolicy("owner-secret", "user-secret", new AccessPermission());
			policy.setEncryptionKeyLength(128);
			document.protect(policy);
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			document.save(out);
			return out.toByteArray();
		}
	}

	private static byte[] concat(byte[] a, byte[] b) {
		byte[] result = new byte[a.length + b.length];
		System.arraycopy(a, 0, result, 0, a.length);
		System.arraycopy(b, 0, result, a.length, b.length);
		return result;
	}

	private void assertSuccess(TextExtractor.Result result, String expected) {
		assertInstanceOf(TextExtractor.Success.class, result);
		assertEquals(expected, ((TextExtractor.Success) result).text());
	}
}
