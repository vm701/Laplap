package dev.laplap.lap;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.error.ErrorResponse.FieldError;
import dev.laplap.lap.LapDtos.ItemInput;

/**
 * Server-side checks of a lap before it is stored (5.5, M0005-12, M0005-13). The editor enforces the same
 * rules, but the server never trusts it (4장 규칙 6).
 */
final class LapRules {

	static final String DEFAULT_TITLE = "New Lap";

	static final int MAX_TITLE = 100;

	static final int MAX_CONTENT = 500;

	static final int MAX_ITEMS = 100;

	/** 99:59:59. */
	static final int MAX_DURATION_SEC = 99 * 3600 + 59 * 60 + 59;

	private static final Pattern UUID = Pattern
			.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

	private static final Pattern COLOR = Pattern.compile("^#[0-9A-F]{6}$");

	private LapRules() {
	}

	record Normalized(String title, List<LapItemRow> items) {
	}

	/** Empty or blank → {@code New Lap} (M0005-03, D-03). */
	static String title(String raw, List<FieldError> errors) {
		String title = raw == null ? "" : raw.strip();
		if (title.isEmpty()) {
			return DEFAULT_TITLE;
		}
		if (title.codePointCount(0, title.length()) > MAX_TITLE) {
			errors.add(new FieldError("title", "must be at most " + MAX_TITLE + " characters"));
		}
		return title;
	}

	/**
	 * Validates the pre-ordered item list and turns it into rows with order and depth.
	 * A sub-item must directly follow its parent or a sibling (depth ≤ 2, never deeper).
	 */
	static Normalized normalize(String rawTitle, List<ItemInput> rawItems, long lapId) {
		List<FieldError> errors = new ArrayList<>();
		String title = title(rawTitle, errors);
		List<ItemInput> inputs = rawItems == null ? List.of() : rawItems;
		if (inputs.size() > MAX_ITEMS) {
			throw new ApiException(ErrorCode.LAP_TOO_MANY_ITEMS);
		}

		List<LapItemRow> rows = new ArrayList<>(inputs.size());
		Set<String> keys = new HashSet<>();
		String currentTopKey = null;
		for (int i = 0; i < inputs.size(); i++) {
			ItemInput in = inputs.get(i);
			String at = "items[" + i + "]";
			if (in == null) {
				errors.add(new FieldError(at, "must not be null"));
				continue;
			}
			String key = lower(in.key());
			if (key == null || !UUID.matcher(key).matches()) {
				errors.add(new FieldError(at + ".key", "must be a UUID"));
			}
			else if (!keys.add(key)) {
				errors.add(new FieldError(at + ".key", "must be unique"));
			}

			String parentKey = lower(in.parentKey());
			int depth;
			if (parentKey == null) {
				depth = 1;
				currentTopKey = key;
			}
			else {
				depth = 2;
				if (currentTopKey == null || !parentKey.equals(currentTopKey)) {
					errors.add(new FieldError(at + ".parentKey",
							"must be the key of the top-level item right above it (depth is at most 2)"));
				}
			}

			String content = in.content() == null ? "" : in.content();
			if (content.codePointCount(0, content.length()) > MAX_CONTENT) {
				errors.add(new FieldError(at + ".content", "must be at most " + MAX_CONTENT + " characters"));
			}
			Integer duration = in.durationSec();
			if (duration == null || duration < 0 || duration > MAX_DURATION_SEC) {
				errors.add(new FieldError(at + ".durationSec", "must be between 00:00:00 and 99:59:59"));
			}
			String bg = color(in.bgColor(), at + ".bgColor", errors);
			String text = color(in.textColor(), at + ".textColor", errors);

			rows.add(new LapItemRow(null, lapId, key, parentKey, i, depth, content, duration == null ? 0 : duration,
					bg, text));
		}
		if (!errors.isEmpty()) {
			throw ApiException.validation(errors);
		}
		return new Normalized(title, rows);
	}

	private static String lower(String s) {
		return s == null || s.isBlank() ? null : s.strip().toLowerCase(Locale.ROOT);
	}

	/** {@code #RRGGBB} (case-insensitive, stored upper-case) or null for the default color. */
	private static String color(String raw, String field, List<FieldError> errors) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String c = raw.strip().toUpperCase(Locale.ROOT);
		if (!COLOR.matcher(c).matches()) {
			errors.add(new FieldError(field, "must be a color like #RRGGBB"));
			return null;
		}
		return c;
	}

}
