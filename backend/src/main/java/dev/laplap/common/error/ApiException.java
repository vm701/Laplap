package dev.laplap.common.error;

/**
 * Throw from business code to return the common error body with a specific code and status.
 */
public class ApiException extends RuntimeException {

	private final ErrorCode errorCode;

	/** Seconds for the {@code Retry-After} header (429 responses), or {@code null}. */
	private final Long retryAfterSeconds;

	public ApiException(ErrorCode errorCode) {
		this(errorCode, errorCode.defaultMessage());
	}

	public ApiException(ErrorCode errorCode, String message) {
		this(errorCode, message, null);
	}

	public ApiException(ErrorCode errorCode, String message, Long retryAfterSeconds) {
		super(message);
		this.errorCode = errorCode;
		this.retryAfterSeconds = retryAfterSeconds;
	}

	public ErrorCode errorCode() {
		return errorCode;
	}

	public Long retryAfterSeconds() {
		return retryAfterSeconds;
	}

	public static ApiException notFound() {
		return new ApiException(ErrorCode.NOT_FOUND);
	}

}
