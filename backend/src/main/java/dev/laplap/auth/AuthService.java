package dev.laplap.auth;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.laplap.auth.AuthDtos.PasswordResetRequest;
import dev.laplap.auth.AuthDtos.SignInRequest;
import dev.laplap.auth.AuthDtos.SignUpRequest;
import dev.laplap.auth.AuthDtos.UserView;
import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.error.ErrorResponse;
import dev.laplap.common.ratelimit.RateLimiter;
import dev.laplap.common.security.AuthUser;
import dev.laplap.user.NewUser;
import dev.laplap.user.User;
import dev.laplap.user.UserMapper;

/** Accounts: sign-up, sign-in, sign-out and password reset (M0002–M0004, SEC-01–SEC-05). */
@Service
public class AuthService {

	/** Session attribute holding the sign-up security code until sign-up succeeds (M0003-04). */
	static final String SIGNUP_CODE_ATTRIBUTE = "laplap.signup.securityCode";

	// SEC-04 limits, per client IP unless noted. Generous enough that normal use never hits them.
	static final int SIGNIN_LIMIT = 10;
	static final Duration SIGNIN_WINDOW = Duration.ofMinutes(1);
	static final int AVAILABILITY_LIMIT = 30;
	static final Duration AVAILABILITY_WINDOW = Duration.ofMinutes(1);
	static final int SIGNUP_LIMIT = 10;
	static final Duration SIGNUP_WINDOW = Duration.ofHours(1);
	static final int SECURITY_CODE_LIMIT = 30;
	static final Duration SECURITY_CODE_WINDOW = Duration.ofMinutes(1);
	static final int RESET_LIMIT = 20;
	static final Duration RESET_WINDOW = Duration.ofHours(1);
	/** Per username: this many wrong security codes block password reset (not sign-in) for RESET_LOCK. */
	static final int RESET_FAILURES = 5;
	static final Duration RESET_LOCK = Duration.ofMinutes(15);

	private static final String TRY_AGAIN_LATER = "Too many attempts. Please try again later.";

	/** BCrypt only reads the first 72 bytes; longer input is rejected instead of silently truncated. */
	private static final int BCRYPT_MAX_BYTES = 72;

	private final UserMapper users;
	private final SecurityCodes securityCodes;
	private final PasswordEncoder passwordEncoder;
	private final AuthenticationManager authenticationManager;
	private final SecurityContextRepository securityContextRepository;
	private final CsrfAuthenticationStrategy csrfAuthenticationStrategy;
	private final FindByIndexNameSessionRepository<? extends Session> sessions;
	private final RateLimiter rateLimiter;
	private final SecurityContextHolderStrategy contextHolder = SecurityContextHolder.getContextHolderStrategy();

	/** Compared against when the username does not exist, so timing does not reveal it (SEC-05). */
	private final String dummySecurityCodeHash;

	AuthService(UserMapper users, SecurityCodes securityCodes, PasswordEncoder passwordEncoder,
			AuthenticationManager authenticationManager, SecurityContextRepository securityContextRepository,
			CsrfAuthenticationStrategy csrfAuthenticationStrategy,
			FindByIndexNameSessionRepository<? extends Session> sessions, RateLimiter rateLimiter) {
		this.users = users;
		this.securityCodes = securityCodes;
		this.passwordEncoder = passwordEncoder;
		this.authenticationManager = authenticationManager;
		this.securityContextRepository = securityContextRepository;
		this.csrfAuthenticationStrategy = csrfAuthenticationStrategy;
		this.sessions = sessions;
		this.rateLimiter = rateLimiter;
		this.dummySecurityCodeHash = passwordEncoder.encode(securityCodes.generate());
	}

	/**
	 * M0003-04: the code lives in the session until sign-up. Reloading the page shows the same code,
	 * so a code the user already saved stays valid.
	 */
	public String securityCode(HttpServletRequest request) {
		HttpSession session = request.getSession();
		if (session.getAttribute(SIGNUP_CODE_ATTRIBUTE) instanceof String code) {
			return code;
		}
		rateLimiter.hit("security-code:" + request.getRemoteAddr(), SECURITY_CODE_LIMIT, SECURITY_CODE_WINDOW,
				TRY_AGAIN_LATER);
		String code = securityCodes.generate();
		session.setAttribute(SIGNUP_CODE_ATTRIBUTE, code);
		return code;
	}

	/** M0003-02. */
	public boolean isUsernameAvailable(String username, HttpServletRequest request) {
		rateLimiter.hit("availability:" + request.getRemoteAddr(), AVAILABILITY_LIMIT, AVAILABILITY_WINDOW,
				ErrorCode.TOO_MANY_REQUESTS.defaultMessage());
		requireValidUsername(username);
		return !users.existsByUsername(username);
	}

	/** M0003: creates the account and signs in (M0003-05). The DB unique key is the final guard. */
	@Transactional
	public UserView signUp(SignUpRequest body, HttpServletRequest request, HttpServletResponse response) {
		rateLimiter.hit("signup:" + request.getRemoteAddr(), SIGNUP_LIMIT, SIGNUP_WINDOW, TRY_AGAIN_LATER);
		requireValidUsername(body.username());
		requireValidPassword(body.password());
		HttpSession session = request.getSession(false);
		if (session == null || !(session.getAttribute(SIGNUP_CODE_ATTRIBUTE) instanceof String code)) {
			throw new ApiException(ErrorCode.SECURITY_CODE_EXPIRED);
		}

		NewUser newUser = new NewUser(body.username(), passwordEncoder.encode(body.password()),
				passwordEncoder.encode(code));
		try {
			users.insert(newUser);
		}
		catch (DuplicateKeyException ex) {
			throw new ApiException(ErrorCode.USERNAME_TAKEN);
		}
		session.removeAttribute(SIGNUP_CODE_ATTRIBUTE);
		AuthUser principal = new AuthUser(newUser.getId(), body.username(), null);
		startSession(UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities()),
				request, response);
		return new UserView(newUser.getId(), body.username(), null);
	}

	/** M0002, SEC-05: one message for every failure. */
	public UserView signIn(SignInRequest body, HttpServletRequest request, HttpServletResponse response) {
		rateLimiter.hit("signin:" + request.getRemoteAddr(), SIGNIN_LIMIT, SIGNIN_WINDOW,
				ErrorCode.TOO_MANY_REQUESTS.defaultMessage());
		String username = body.username() == null ? "" : body.username().trim();
		String password = body.password() == null ? "" : body.password();
		if (username.isEmpty() || username.length() > 64 || password.isEmpty() || tooLongForBcrypt(password)) {
			throw new ApiException(ErrorCode.INVALID_CREDENTIALS);
		}
		Authentication authentication;
		try {
			authentication = authenticationManager
					.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(username, password));
		}
		catch (AuthenticationException ex) {
			throw new ApiException(ErrorCode.INVALID_CREDENTIALS);
		}
		startSession(authentication, request, response);
		AuthUser principal = (AuthUser) authentication.getPrincipal();
		return users.findById(principal.id()).map(UserView::of)
				.orElseThrow(() -> new ApiException(ErrorCode.INVALID_CREDENTIALS));
	}

	public void signOut(HttpServletRequest request, HttpServletResponse response) {
		HttpSession session = request.getSession(false);
		if (session != null) {
			session.invalidate();
		}
		contextHolder.clearContext();
		rotateCsrfToken(null, request, response);
	}

	/** The signed-in user, or empty. A user deleted meanwhile is signed out. */
	public Optional<UserView> currentUser(HttpServletRequest request, HttpServletResponse response) {
		Authentication authentication = contextHolder.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof AuthUser principal)) {
			return Optional.empty();
		}
		Optional<User> user = users.findById(principal.id());
		if (user.isEmpty()) {
			signOut(request, response);
		}
		return user.map(UserView::of);
	}

	/**
	 * M0004: new password when username + security code match. Afterwards every session of the user is
	 * removed (M0004-02). The security code itself does not change (M0004-05).
	 */
	@Transactional
	public void resetPassword(PasswordResetRequest body, HttpServletRequest request) {
		rateLimiter.hit("reset:" + request.getRemoteAddr(), RESET_LIMIT, RESET_WINDOW, TRY_AGAIN_LATER);
		requireValidPassword(body.newPassword());
		// FIX-M0004-01: the format is public, so a malformed code is a plain validation error (not a failed try).
		if (!SecurityCodes.isWellFormed(body.securityCode())) {
			throw ApiException.validation(List.of(new ErrorResponse.FieldError("securityCode",
					"Use the format XXX-XXXX-XXXXX-XXXXX.")));
		}

		String username = body.username() == null ? "" : body.username().trim().toLowerCase(Locale.ROOT);
		boolean plausibleUsername = CredentialRules.isValidUsername(username);
		String failureKey = "reset-fail:" + (plausibleUsername ? username : "_invalid");
		long lockedFor = rateLimiter.lockedFor(failureKey, RESET_FAILURES);
		if (lockedFor > 0) {
			throw new ApiException(ErrorCode.RESET_LOCKED, ErrorCode.RESET_LOCKED.defaultMessage(), lockedFor);
		}

		Optional<User> user = plausibleUsername ? users.findByUsername(username) : Optional.empty();
		Optional<String> code = SecurityCodes.normalize(body.securityCode());
		boolean matches = passwordEncoder.matches(code.orElse(""),
				user.map(User::securityCodeHash).orElse(dummySecurityCodeHash)) && user.isPresent()
				&& code.isPresent();
		if (!matches) {
			long failures = rateLimiter.recordFailure(failureKey, RESET_FAILURES, RESET_LOCK);
			if (failures >= RESET_FAILURES) {
				throw new ApiException(ErrorCode.RESET_LOCKED, ErrorCode.RESET_LOCKED.defaultMessage(),
						RESET_LOCK.toSeconds());
			}
			throw new ApiException(ErrorCode.INVALID_RESET);
		}

		rateLimiter.reset(failureKey);
		users.updatePasswordHash(user.get().id(), passwordEncoder.encode(body.newPassword()));
		sessions.findByPrincipalName(user.get().username()).keySet().forEach(sessions::deleteById);
	}

	private void startSession(Authentication authentication, HttpServletRequest request,
			HttpServletResponse response) {
		// Session fixation: the session id always changes when the signed-in user changes.
		if (request.getSession(false) != null) {
			request.changeSessionId();
		}
		SecurityContext context = contextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		contextHolder.setContext(context);
		securityContextRepository.saveContext(context, request, response);
		rotateCsrfToken(authentication, request, response);
	}

	/** New CSRF token, written to the cookie right away so the SPA can use it immediately. */
	private void rotateCsrfToken(Authentication authentication, HttpServletRequest request,
			HttpServletResponse response) {
		csrfAuthenticationStrategy.onAuthentication(authentication, request, response);
		if (request.getAttribute(CsrfToken.class.getName()) instanceof CsrfToken token) {
			token.getToken();
		}
	}

	/** FIX2-04: a username being chosen (sign-up, availability) follows the rules for new names. */
	private static void requireValidUsername(String username) {
		if (!CredentialRules.isValidNewUsername(username)) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED,
					"Username must be 4–12 characters: lowercase letters, numbers or underscores.");
		}
	}

	private static void requireValidPassword(String password) {
		if (!CredentialRules.isValidPassword(password)) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED,
					"Password must be 8–64 characters with an uppercase letter, a lowercase letter, a number and a symbol.");
		}
	}

	private static boolean tooLongForBcrypt(String password) {
		return password.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_BYTES;
	}

}
