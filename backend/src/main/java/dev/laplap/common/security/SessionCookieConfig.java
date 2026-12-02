package dev.laplap.common.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.session.autoconfigure.DefaultCookieSerializerCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * SEC-02: the Spring Session cookie is {@code HttpOnly}, {@code SameSite=Lax} and, on HTTPS (prod),
 * {@code Secure}. Set here rather than only through {@code server.servlet.session.cookie.*}, which
 * Spring Boot applies only with an embedded server — this way tests see the same cookie as production.
 */
@Configuration(proxyBeanMethods = false)
class SessionCookieConfig {

	static final String COOKIE_NAME = "LAPLAP_SESSION";

	@Bean
	DefaultCookieSerializerCustomizer laplapSessionCookie(
			@Value("${server.servlet.session.cookie.secure:false}") boolean secure) {
		return serializer -> {
			serializer.setCookieName(COOKIE_NAME);
			serializer.setUseHttpOnlyCookie(true);
			serializer.setSameSite("Lax");
			serializer.setUseSecureCookie(secure);
		};
	}

}
