package dev.laplap.common.security;

import jakarta.servlet.DispatcherType;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

import tools.jackson.databind.json.JsonMapper;

/**
 * Session-based security for the same-origin SPA (SEC-02, SEC-03, SEC-09).
 * Sign-in, sign-up and sign-out are plain JSON endpoints in {@code AuthController}; there is no form
 * login, HTTP basic or remember-me. Permission checks for resources live in the services (4장 규칙 6).
 */
@Configuration(proxyBeanMethods = false)
public class SecurityConfig {

	/**
	 * CSP for anything the API returns. The SPA itself only needs same-origin scripts and styles;
	 * inline styles are allowed because Vue transitions set style attributes.
	 */
	static final String CONTENT_SECURITY_POLICY = String.join("; ",
			"default-src 'self'",
			"script-src 'self'",
			"style-src 'self' 'unsafe-inline'",
			"img-src 'self' data: blob:",
			"font-src 'self'",
			"connect-src 'self'",
			"object-src 'none'",
			"base-uri 'self'",
			"form-action 'self'",
			"frame-ancestors 'none'");

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, JsonMapper jsonMapper,
			CookieCsrfTokenRepository csrfTokenRepository, SecurityContextRepository securityContextRepository,
			SessionProperties sessionProperties) throws Exception {
		SecurityErrorWriter errors = new SecurityErrorWriter(jsonMapper);
		http
				.authorizeHttpRequests(auth -> auth
						// SSE (12장): the async and error dispatches of an already authorized request.
						.dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
						.requestMatchers("/api/auth/**", "/api/meta").permitAll()
						.requestMatchers(HttpMethod.GET, "/api/files/**").permitAll()
						.requestMatchers("/api/**").authenticated()
						// /actuator/health, /error and anything that is not the API.
						.anyRequest().permitAll())
				// SEC-03: cookie-based token for the SPA (XSRF-TOKEN cookie → X-XSRF-TOKEN header).
				.csrf(csrf -> csrf.spa().csrfTokenRepository(csrfTokenRepository))
				.addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
				// FIX-COM-02: an expired sign-in is dropped before the security context is read from the session.
				.addFilterBefore(new SessionExpiryFilter(sessionProperties), SecurityContextHolderFilter.class)
				.securityContext(ctx -> ctx.securityContextRepository(securityContextRepository))
				.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
				.exceptionHandling(ex -> ex
						.authenticationEntryPoint(errors.entryPoint())
						.accessDeniedHandler(errors.accessDeniedHandler()))
				// SEC-09. HSTS is written by default, but only on HTTPS requests (prod behind Traefik).
				.headers(headers -> headers
						.contentSecurityPolicy(csp -> csp.policyDirectives(CONTENT_SECURITY_POLICY))
						.referrerPolicy(ref -> ref.policy(ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
						.frameOptions(frame -> frame.deny()))
				.formLogin(AbstractHttpConfigurer::disable)
				.httpBasic(AbstractHttpConfigurer::disable)
				.logout(AbstractHttpConfigurer::disable)
				.requestCache(cache -> cache.disable());
		return http.build();
	}

	@Bean
	CookieCsrfTokenRepository csrfTokenRepository() {
		CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
		repository.setCookieCustomizer(cookie -> cookie.sameSite("Lax"));
		return repository;
	}

	/** Rotates the CSRF token whenever the signed-in user changes (sign-in, sign-up, sign-out). */
	@Bean
	CsrfAuthenticationStrategy csrfAuthenticationStrategy(CookieCsrfTokenRepository csrfTokenRepository) {
		return new CsrfAuthenticationStrategy(csrfTokenRepository);
	}

	@Bean
	SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

	/** SEC-01: BCrypt for passwords and security codes. */
	@Bean
	PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	/**
	 * Username + password check. {@link DaoAuthenticationProvider} also hashes a dummy password for
	 * unknown usernames, so response time does not reveal whether a username exists (SEC-05).
	 */
	@Bean
	AuthenticationManager authenticationManager(UserDetailsService userDetailsService,
			PasswordEncoder passwordEncoder) {
		DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
		provider.setPasswordEncoder(passwordEncoder);
		return new ProviderManager(provider);
	}

}
