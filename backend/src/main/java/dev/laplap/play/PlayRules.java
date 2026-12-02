package dev.laplap.play;

import java.util.ArrayList;
import java.util.List;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.error.ErrorResponse.FieldError;
import dev.laplap.play.PlayDtos.PlayItemInput;

/**
 * Server-side checks of a play snapshot (4장 규칙 6). The same limits as a lap (5.5): at most 100 items,
 * depth 1–2, content ≤ 500 characters, planned time 00:00:00–99:59:59.
 */
final class PlayRules {

	static final int MAX_ITEMS = 100;

	static final int MAX_CONTENT = 500;

	static final int MAX_PLANNED_SEC = 99 * 3600 + 59 * 60 + 59;

	/** A count-up item (00:00:00) has no limit; 31 days is far beyond any real play. */
	static final int MAX_ACTUAL_SEC = 31 * 24 * 3600;

	private PlayRules() {
	}

	/**
	 * Validates the items and turns them into rows with the number label ({@code 1}, {@code 3-1}) and order.
	 * The first item must be top-level, like in the editor (M0005-11, M0005-12).
	 */
	static List<PlayItemRow> items(List<PlayItemInput> inputs) {
		List<FieldError> errors = new ArrayList<>();
		if (inputs == null || inputs.isEmpty()) {
			throw ApiException.validation(List.of(new FieldError("items", "must contain at least one item")));
		}
		if (inputs.size() > MAX_ITEMS) {
			throw new ApiException(ErrorCode.LAP_TOO_MANY_ITEMS);
		}
		List<PlayItemRow> rows = new ArrayList<>(inputs.size());
		int top = 0;
		int sub = 0;
		for (int i = 0; i < inputs.size(); i++) {
			PlayItemInput in = inputs.get(i);
			String at = "items[" + i + "]";
			if (in == null) {
				errors.add(new FieldError(at, "must not be null"));
				continue;
			}
			Integer depth = in.depth();
			String label;
			if (depth == null || depth < 1 || depth > 2) {
				errors.add(new FieldError(at + ".depth", "must be 1 or 2"));
				label = "?";
			}
			else if (depth == 1) {
				top++;
				sub = 0;
				label = Integer.toString(top);
			}
			else if (top == 0) {
				errors.add(new FieldError(at + ".depth", "the first item must be top-level"));
				label = "?";
			}
			else {
				sub++;
				label = top + "-" + sub;
			}

			String content = in.content() == null ? "" : in.content();
			if (content.codePointCount(0, content.length()) > MAX_CONTENT) {
				errors.add(new FieldError(at + ".content", "must be at most " + MAX_CONTENT + " characters"));
			}
			Integer planned = in.plannedSec();
			if (planned == null || planned < 0 || planned > MAX_PLANNED_SEC) {
				errors.add(new FieldError(at + ".plannedSec", "must be between 00:00:00 and 99:59:59"));
			}
			Integer actual = in.actualSec();
			if (actual != null && (actual < 0 || actual > MAX_ACTUAL_SEC)) {
				errors.add(new FieldError(at + ".actualSec", "must be between 0 and " + MAX_ACTUAL_SEC));
			}
			boolean timedOut = Boolean.TRUE.equals(in.timedOut());
			if (timedOut && (planned == null || planned == 0 || actual == null)) {
				errors.add(new FieldError(at + ".timedOut", "only an item with a time limit that was played can time out"));
			}

			rows.add(new PlayItemRow(null, 0, label, depth == null ? 1 : depth, i, content,
					planned == null ? 0 : planned, actual, in.result(), timedOut));
		}
		if (!errors.isEmpty()) {
			throw ApiException.validation(errors);
		}
		return rows;
	}

}
