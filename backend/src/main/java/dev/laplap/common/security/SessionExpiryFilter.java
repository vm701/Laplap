package dev.laplap.common.security;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * FIX-COM-02: a sign-in ends by itself. The session of a signed-in user is invalidated when the user has sent no
 * request for {@code idleTimeout}, or {@code maxLifetime} after signing in. The request then goes on signed out,
 * so {@code /api/**} answers 401 and the web app sends the user to sign in (and back afterwards).
 *
 * Requests the browser makes without the user — the notification stream (SSE, which also reconnects by itself)
 * and the web app's periodic session check ({@value #PASSIVE_HEADER}) — do not count as activity.
 */
final class SessionExpiryFilter extends OncePerRequestFilter {

	static final String SIGNED_IN_AT = "laplap.auth.signedInAt";

	static final String LAST_ACTIVITY_AT = "laplap.auth.lastActivityAt";

	static final String PASSIVE_HEADER = "X-Session-Check";

	private static final String STREAM_PATH = "/api/notifications/stream";

	private final SessionProperties properties;

	SessionExpiryFilter(SessionProperties properties) {
		this.properties = properties;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		long now = System.currentTimeMillis();
		HttpSession session = request.getSession(false);
		if (session != null && signedIn(session)) {
			if (expired(session, now)) {
				session.invalidate();
			}
			else if (!passive(request)) {
				session.setAttribute(LAST_ACTIVITY_AT, now);
			}
		}
		chain.doFilter(request, response);
		// Just signed in (or signed up): the clocks start now.
		HttpSession after = request.getSession(false);
		if (after != null && signedIn(after) && after.getAttribute(SIGNED_IN_AT) == null) {
			after.setAttribute(SIGNED_IN_AT, now);
			after.setAttribute(LAST_ACTIVITY_AT, now);
		}
	}

	private boolean expired(HttpSession session, long now) {
		Long signedInAt = (Long) session.getAttribute(SIGNED_IN_AT);
		Long lastActivityAt = (Long) session.getAttribute(LAST_ACTIVITY_AT);
		if (signedInAt == null) {
			// A session from before this rule: start counting now.
			session.setAttribute(SIGNED_IN_AT, now);
			session.setAttribute(LAST_ACTIVITY_AT, now);
			return false;
		}
		long last = lastActivityAt == null ? signedInAt : lastActivityAt;
		return now - signedInAt >= properties.maxLifetime().toMillis()
				|| now - last >= properties.idleTimeout().toMillis();
	}

	private static boolean passive(HttpServletRequest request) {
		return STREAM_PATH.equals(request.getRequestURI()) || "passive".equals(request.getHeader(PASSIVE_HEADER));
	}

	private static boolean signedIn(HttpSession session) {
		try {
			Object context = session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY);
			return context instanceof SecurityContext c && c.getAuthentication() != null
					&& c.getAuthentication().isAuthenticated();
		}
		catch (IllegalStateException alreadyInvalidated) {
			return false;
		}
	}

}
