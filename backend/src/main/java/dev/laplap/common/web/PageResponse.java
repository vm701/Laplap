package dev.laplap.common.web;

import java.util.List;
import java.util.function.Function;

/** One page of a cursor-based list (COM-08): {@code nextCursor} is {@code null} on the last page. */
public record PageResponse<T>(List<T> items, String nextCursor) {

	/** Default and maximum page sizes for list endpoints. */
	public static final int DEFAULT_SIZE = 20;

	public static final int MAX_SIZE = 50;

	public static int clampSize(Integer size) {
		if (size == null) {
			return DEFAULT_SIZE;
		}
		return Math.clamp(size, 1, MAX_SIZE);
	}

	/**
	 * Builds a page from {@code size + 1} fetched rows: the extra row only tells that another page exists.
	 */
	public static <R, T> PageResponse<T> of(List<R> rows, int size, Function<R, Cursor> cursorOf,
			Function<R, T> view) {
		boolean more = rows.size() > size;
		List<R> page = more ? rows.subList(0, size) : rows;
		String next = more ? cursorOf.apply(page.getLast()).encode() : null;
		return new PageResponse<>(page.stream().map(view).toList(), next);
	}

}
