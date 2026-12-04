package dev.laplap.common.error;

import org.springframework.http.HttpStatus;

/**
 * Machine-readable error codes returned in the common error body {@code {"code", "message"}} (11장).
 * Messages are English because all UI copy is English (COM-04).
 */
public enum ErrorCode {

	BAD_REQUEST(HttpStatus.BAD_REQUEST, "The request is invalid."),
	VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "Some fields are invalid."),
	UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "Please sign in."),
	FORBIDDEN(HttpStatus.FORBIDDEN, "You don't have permission to do this."),
	NOT_FOUND(HttpStatus.NOT_FOUND, "The resource was not found."),
	METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "This method is not allowed."),
	CONFLICT(HttpStatus.CONFLICT, "The request conflicts with the current state."),
	PAYLOAD_TOO_LARGE(HttpStatus.CONTENT_TOO_LARGE, "The uploaded file is too large."),
	UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "This content type is not supported."),
	TOO_MANY_REQUESTS(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Please try again in a minute."),
	INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong. Please try again."),

	// --- M2 accounts ---
	/** SEC-03: missing or wrong CSRF token. The client refreshes the token and retries once. */
	CSRF_INVALID(HttpStatus.FORBIDDEN, "Your session has expired. Please try again."),
	/** SEC-05: never reveals which of username or password was wrong. */
	INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "Invalid username or password."),
	USERNAME_TAKEN(HttpStatus.CONFLICT, "This username is already taken."),
	/** M0003-04: the sign-up security code is kept in the session only; it is gone if the session expired. */
	SECURITY_CODE_EXPIRED(HttpStatus.BAD_REQUEST,
			"Your security code has expired. Reload the page to get a new one."),
	/** SEC-05: never reveals whether the username or the security code was wrong. */
	INVALID_RESET(HttpStatus.BAD_REQUEST, "Invalid username or security code."),
	/** SEC-04: 5 wrong security codes for one username block password reset (only) for 15 minutes. */
	RESET_LOCKED(HttpStatus.TOO_MANY_REQUESTS,
			"Too many failed attempts. Please try again in 15 minutes."),

	// --- M3 lap editor ---
	/** DB-05: optimistic lock on lap save; the editor offers to reload. */
	LAP_VERSION_CONFLICT(HttpStatus.CONFLICT, "This lap was changed elsewhere. Reload?"),
	LAP_NOT_PUBLISHED(HttpStatus.CONFLICT, "This lap is not published."),
	/** 5.5: at most 100 items per lap, sub-items included. */
	LAP_TOO_MANY_ITEMS(HttpStatus.BAD_REQUEST, "A lap can have up to 100 items."),

	// --- M5 community ---
	/** C0002-02: the owner cannot like or download their own lap. */
	OWN_LAP(HttpStatus.FORBIDDEN, "You can't do this with your own lap."),
	/** C0002-05: a live copy exists and the original has not changed since. */
	ALREADY_DOWNLOADED(HttpStatus.CONFLICT, "You already have the latest version of this lap."),

	// --- M6 social ---
	/** DEL-03: the lap is fine but the comment (or the comment being answered) is gone or not yours. */
	COMMENT_NOT_FOUND(HttpStatus.NOT_FOUND, "This comment has been deleted."),
	/** C0003-02: nobody can follow themselves. */
	CANNOT_FOLLOW_SELF(HttpStatus.BAD_REQUEST, "You can't follow yourself.");

	private final HttpStatus status;
	private final String defaultMessage;

	ErrorCode(HttpStatus status, String defaultMessage) {
		this.status = status;
		this.defaultMessage = defaultMessage;
	}

	public HttpStatus status() {
		return status;
	}

	public String defaultMessage() {
		return defaultMessage;
	}

	/** Best matching code for a raw HTTP status, used for framework-raised exceptions. */
	public static ErrorCode fromStatus(int status) {
		return switch (status) {
			case 400 -> BAD_REQUEST;
			case 401 -> UNAUTHORIZED;
			case 403 -> FORBIDDEN;
			case 404 -> NOT_FOUND;
			case 405 -> METHOD_NOT_ALLOWED;
			case 409 -> CONFLICT;
			case 413 -> PAYLOAD_TOO_LARGE;
			case 415 -> UNSUPPORTED_MEDIA_TYPE;
			case 429 -> TOO_MANY_REQUESTS;
			default -> status >= 500 ? INTERNAL_ERROR : BAD_REQUEST;
		};
	}

}
