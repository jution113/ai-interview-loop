package io.github.jution113.ai_interview_loop.documents;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {

	private final DocumentCheckService documentCheckService;

	public DocumentController(DocumentCheckService documentCheckService) {
		this.documentCheckService = documentCheckService;
	}

	@GetMapping("/template")
	ResponseEntity<String> template() {
		ContentDisposition disposition = ContentDisposition.attachment()
				.filename(CompanyRoleTemplate.FILENAME, StandardCharsets.UTF_8)
				.build();
		return ResponseEntity.ok()
				.contentType(MediaType.valueOf("text/markdown;charset=UTF-8"))
				.header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
				.body(CompanyRoleTemplate.CONTENT);
	}

	@PostMapping(value = "/check", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	CheckResponse check(
			@RequestParam(value = "application", required = false) MultipartFile application,
			@RequestParam(value = "companyRole", required = false) MultipartFile companyRole,
			@RequestParam(value = "portfolio", required = false) MultipartFile portfolio) {
		return CheckResponse.from(documentCheckService.check(application, companyRole, portfolio));
	}

	@ExceptionHandler(MaxUploadSizeExceededException.class)
	CheckResponse tooLarge() {
		return new CheckResponse(UUID.randomUUID(), false, null, null,
				Map.of("general", List.of("첨부한 파일이 너무 큽니다. 10MiB 이하로 다시 첨부하세요.")));
	}

	record CheckResponse(UUID checkId, boolean valid, String companyName, String roleName,
			Map<String, List<String>> errors) {
		static CheckResponse from(DocumentCheckResult result) {
			return new CheckResponse(result.checkId(), result.valid(), result.companyName(), result.roleName(),
					result.errors());
		}
	}
}
