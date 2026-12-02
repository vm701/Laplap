package dev.laplap.common.web;

/** Helpers for {@code LIKE ... ESCAPE '!'} searches (SEC-07: the value is still bound with {@code #{}}). */
public final class SqlLike {

	private SqlLike() {
	}

	/** Escapes {@code !}, {@code %} and {@code _} so user text only ever matches literally. */
	public static String escape(String text) {
		return text.replace("!", "!!").replace("%", "!%").replace("_", "!_");
	}

	/** Stripped and escaped text, or {@code null} when the filter is blank (no filter). */
	public static String containsOrNull(String text) {
		return text == null || text.isBlank() ? null : escape(text.strip());
	}

}
