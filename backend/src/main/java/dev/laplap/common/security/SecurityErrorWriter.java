package dev.laplap.common.security;

import java.io.IOException;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.MediaType;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;

import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.error.ErrorResponse;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writes security failures in the common error body (11장) instead of Spring's default pages:
 * not signed in → 401 {@code UNAUTHORIZED}, bad CSRF token → 403 {@code CSRF_INVALID},
 * anything else denied → 403 {@code FORBIDDEN}.
 */
final class SecurityErrorWriter {

	private final JsonMapper jsonMapper;

	SecurityErrorWriter(JsonMapper jsonMapper) {
		this.jsonMapper = jsonMapper;
	}

	AuthenticationEntryPoint entryPoint() {
		return (request, response, ex) -> write(response, ErrorCode.UNAUTHORIZED);
	}

	AccessDeniedHandler accessDeniedHandler() {
		return (request, response, ex) -> write(response,
				ex instanceof CsrfException ? ErrorCode.CSRF_INVALID : ErrorCode.FORBIDDEN);
	}

	private void write(HttpServletResponse response, ErrorCode code) throws IOException {
		response.setStatus(code.status().value());
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.setCharacterEncoding("UTF-8");
		jsonMapper.writeValue(response.getOutputStream(), ErrorResponse.of(code));
	}

}
