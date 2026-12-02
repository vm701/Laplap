package dev.laplap.common.error;

import java.util.List;

/**
 * Throw from business code to return the common error body with a specific code and status.
 */
public class ApiException extends RuntimeException {

	private final ErrorCode errorCode;

	/** Seconds for the {@code Retry-After} header (429 responses), or {@code null}. */
	private final Long retryAfterSeconds;

	/** Field errors for {@link ErrorCode#VALIDATION_FAILED} raised by business rules; empty otherwise. */
	private final List<ErrorResponse.FieldError> fieldErrors;

	public ApiException(ErrorCode errorCode) {
		this(errorCode, errorCode.defaultMessage());
	}

	public ApiException(ErrorCode errorCode, String message) {
		this(errorCode, message, null);
	}

	public ApiException(ErrorCode errorCode, String message, Long retryAfterSeconds) {
		this(errorCode, message, retryAfterSeconds, List.of());
	}

	private ApiException(ErrorCode errorCode, String message, Long retryAfterSeconds,
			List<ErrorResponse.FieldError> fieldErrors) {
		super(message);
		this.errorCode = errorCode;
		this.retryAfterSeconds = retryAfterSeconds;
		this.fieldErrors = List.copyOf(fieldErrors);
	}

	/** {@code 400 VALIDATION_FAILED} with the failing fields, like a bean validation failure. */
	public static ApiException validation(List<ErrorResponse.FieldError> fieldErrors) {
		ErrorCode code = ErrorCode.VALIDATION_FAILED;
		return new ApiException(code, code.defaultMessage(), null, fieldErrors);
	}

	public ErrorCode errorCode() {
		return errorCode;
	}

	public Long retryAfterSeconds() {
		return retryAfterSeconds;
	}

	public List<ErrorResponse.FieldError> fieldErrors() {
		return fieldErrors;
	}

	public static ApiException notFound() {
		return new ApiException(ErrorCode.NOT_FOUND);
	}

}
