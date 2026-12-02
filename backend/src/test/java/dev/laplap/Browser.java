package dev.laplap;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

import jakarta.servlet.http.Cookie;

import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/**
 * A test "browser": keeps cookies between requests and sends the {@code XSRF-TOKEN} cookie back as
 * {@code X-XSRF-TOKEN}, exactly like {@code frontend/src/utils/api.ts}. Each browser has its own client
 * IP, so per-IP rate limits (SEC-04) of one test never affect another.
 */
public final class Browser {

	public static final String SESSION_COOKIE = "LAPLAP_SESSION";

	private final MockMvc mvc;

	private final Map<String, String> cookies = new LinkedHashMap<>();

	private final String ip;

	private boolean sendCsrfHeader = true;

	public Browser(MockMvc mvc) {
		this.mvc = mvc;
		ThreadLocalRandom r = ThreadLocalRandom.current();
		this.ip = "10." + r.nextInt(256) + "." + r.nextInt(256) + "." + r.nextInt(1, 255);
	}

	/** Like a tampered client: stop sending the CSRF header. */
	public Browser withoutCsrfHeader() {
		sendCsrfHeader = false;
		return this;
	}

	public String cookie(String name) {
		return cookies.get(name);
	}

	public String ip() {
		return ip;
	}

	public ResultActions get(String url, Object... vars) throws Exception {
		return perform(MockMvcRequestBuilders.get(url, vars));
	}

	public ResultActions postJson(String url, String json) throws Exception {
		return perform(post(url).contentType(MediaType.APPLICATION_JSON).content(json));
	}

	public ResultActions perform(AbstractMockHttpServletRequestBuilder<?> request) throws Exception {
		if (sendCsrfHeader && !cookies.containsKey("XSRF-TOKEN")) {
			// The SPA's first call is GET /api/auth/me, which hands out the token cookie.
			send(MockMvcRequestBuilders.get("/api/auth/me"));
		}
		return send(request);
	}

	private ResultActions send(AbstractMockHttpServletRequestBuilder<?> request) throws Exception {
		cookies.forEach((name, value) -> request.cookie(new Cookie(name, value)));
		if (sendCsrfHeader && cookies.containsKey("XSRF-TOKEN")) {
			request.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN"));
		}
		request.with(r -> {
			r.setRemoteAddr(ip);
			return r;
		});
		ResultActions result = mvc.perform(request);
		for (String header : result.andReturn().getResponse().getHeaders("Set-Cookie")) {
			String pair = header.split(";", 2)[0];
			int eq = pair.indexOf('=');
			String name = pair.substring(0, eq).trim();
			String value = pair.substring(eq + 1).trim();
			if (value.isEmpty() || header.contains("Max-Age=0")) {
				cookies.remove(name);
			}
			else {
				cookies.put(name, value);
			}
		}
		return result;
	}

}
