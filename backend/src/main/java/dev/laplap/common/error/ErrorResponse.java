package dev.laplap.common.error;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Common error body: {@code {"code": "LAP_VERSION_CONFLICT", "message": "..."}}.
 * {@code errors} is present only for field validation failures.
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record ErrorResponse(String code, String message, List<FieldError> errors) {

	public record FieldError(String field, String message) {
	}

	public static ErrorResponse of(ErrorCode code) {
		return new ErrorResponse(code.name(), code.defaultMessage(), List.of());
	}

	public static ErrorResponse of(ErrorCode code, String message) {
		return new ErrorResponse(code.name(), message, List.of());
	}

}
