package dev.laplap.common.error;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Converts every exception into the common error body (11장).
 * Spring MVC exceptions (404, 405, unreadable body, upload too large, ...) go through
 * {@link #handleExceptionInternal} so that no framework-shaped error ever leaks out.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

	@ExceptionHandler(ApiException.class)
	ResponseEntity<ErrorResponse> handleApi(ApiException ex) {
		ErrorCode code = ex.errorCode();
		ResponseEntity.BodyBuilder response = ResponseEntity.status(code.status());
		if (ex.retryAfterSeconds() != null) {
			response.header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.retryAfterSeconds()));
		}
		return response.body(new ErrorResponse(code.name(), ex.getMessage(), ex.fieldErrors()));
	}

	/** DB-05: unique constraint violations become 409 CONFLICT. */
	@ExceptionHandler(DataIntegrityViolationException.class)
	ResponseEntity<ErrorResponse> handleIntegrity(DataIntegrityViolationException ex) {
		log.debug("Data integrity violation", ex);
		return ResponseEntity.status(ErrorCode.CONFLICT.status()).body(ErrorResponse.of(ErrorCode.CONFLICT));
	}

	@ExceptionHandler(Exception.class)
	ResponseEntity<ErrorResponse> handleUnexpected(Exception ex) {
		log.error("Unhandled exception", ex);
		return ResponseEntity.status(ErrorCode.INTERNAL_ERROR.status())
				.body(ErrorResponse.of(ErrorCode.INTERNAL_ERROR));
	}

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		List<ErrorResponse.FieldError> fields = ex.getBindingResult().getFieldErrors().stream()
				.map(fe -> new ErrorResponse.FieldError(fe.getField(), fe.getDefaultMessage()))
				.toList();
		ErrorCode code = ErrorCode.VALIDATION_FAILED;
		return ResponseEntity.status(code.status())
				.headers(headers)
				.body(new ErrorResponse(code.name(), code.defaultMessage(), fields));
	}

	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
			HttpStatusCode statusCode, WebRequest request) {
		ErrorCode code = ErrorCode.fromStatus(statusCode.value());
		if (code == ErrorCode.INTERNAL_ERROR) {
			log.error("Framework exception", ex);
		}
		return ResponseEntity.status(statusCode).headers(headers).body(ErrorResponse.of(code));
	}

}
