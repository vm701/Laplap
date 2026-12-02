package dev.laplap.comment;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.laplap.comment.CommentDtos.CommentView;
import dev.laplap.comment.CommentDtos.CommentWriteRequest;
import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.error.ErrorResponse.FieldError;
import dev.laplap.common.web.Cursor;
import dev.laplap.common.web.PageResponse;
import dev.laplap.community.CommunityMapper;
import dev.laplap.lap.LapRow;
import dev.laplap.lap.Visibility;
import dev.laplap.notification.NotificationService;

/**
 * Comments of a published lap (C0002-06, D-12): two levels, roots newest first (10 per page), replies oldest
 * first. Writes lock the lap row first (same lock order as reactions and the delete cascade) and move
 * {@code comment_count} in the same transaction (DB-05). The count includes replies.
 */
@Service
public class CommentService {

	static final int MAX_CONTENT = 1000;

	static final int ROOT_PAGE_SIZE = 10;

	/** Replies shown under each root before "View N more replies". */
	static final int REPLY_PREVIEW = 3;

	private final CommentMapper comments;

	private final CommunityMapper community;

	private final NotificationService notifications;

	CommentService(CommentMapper comments, CommunityMapper community, NotificationService notifications) {
		this.comments = comments;
		this.community = community;
		this.notifications = notifications;
	}

	@Transactional(readOnly = true)
	public PageResponse<CommentView> list(long viewerId, long lapId, String cursorText, Integer size) {
		requirePublished(community.findViewable(lapId, viewerId));
		int limit = size == null ? ROOT_PAGE_SIZE : PageResponse.clampSize(size);
		Cursor cursor = Cursor.decode(cursorText);
		List<CommentRow> roots = comments.findRoots(lapId, cursor == null ? null : cursor.id(), limit + 1);
		List<CommentRow> page = roots.size() > limit ? roots.subList(0, limit) : roots;

		Map<Long, List<CommentRow>> previews = new LinkedHashMap<>();
		if (!page.isEmpty()) {
			for (CommentRow r : comments.findReplyPreviews(page.stream().map(CommentRow::id).toList(),
					REPLY_PREVIEW)) {
				previews.computeIfAbsent(r.parentId(), k -> new ArrayList<>()).add(r);
			}
		}
		return PageResponse.of(roots, limit, r -> new Cursor(r.createdAt(), r.id()),
				r -> rootView(r, previews.getOrDefault(r.id(), List.of()), viewerId));
	}

	/** "View N more replies": the replies of one root after the cursor, oldest first. */
	@Transactional(readOnly = true)
	public PageResponse<CommentView> replies(long viewerId, long rootId, String cursorText, Integer size) {
		long lapId = comments.findLapIdAnyState(rootId).orElseThrow(CommentService::commentGone);
		requirePublished(community.findViewable(lapId, viewerId));
		comments.findById(rootId).filter(c -> c.parentId() == null).orElseThrow(CommentService::commentGone);
		int limit = PageResponse.clampSize(size);
		Cursor cursor = Cursor.decode(cursorText);
		return PageResponse.of(comments.findReplies(rootId, cursor == null ? null : cursor.id(), limit + 1), limit,
				r -> new Cursor(r.createdAt(), r.id()), r -> CommentView.reply(r, viewerId));
	}

	/**
	 * A reply to a reply is stored under the same root and mentions the author of the reply (C0002-06); the
	 * mention is left out when people answer themselves.
	 */
	@Transactional
	public CommentView create(long userId, long lapId, CommentWriteRequest body) {
		String content = content(body.content());
		LapRow lap = requirePublished(community.findForUpdate(lapId));
		Long rootId = null;
		Long rootAuthorId = null;
		Long mentionedUserId = null;
		if (body.parentId() != null) {
			CommentRow parent = comments.findById(body.parentId()).filter(c -> c.lapId() == lapId)
					.orElseThrow(CommentService::commentGone);
			if (parent.parentId() == null) {
				rootId = parent.id();
				rootAuthorId = parent.userId();
			}
			else {
				rootId = parent.parentId();
				rootAuthorId = comments.findById(rootId).map(CommentRow::userId).orElse(null);
				mentionedUserId = parent.userId() == userId ? null : parent.userId();
			}
		}
		NewComment row = new NewComment(lapId, userId, rootId, mentionedUserId, content);
		comments.insert(row);
		comments.addCommentCount(lapId, 1);
		// T0004-02: LAP_COMMENTED for the owner, COMMENT_REPLIED for the root's author and the mentioned user.
		notifications.commented(userId, lapId, lap.userId(), row.getId(), rootAuthorId, mentionedUserId);
		CommentRow saved = comments.findById(row.getId()).orElseThrow(ApiException::notFound);
		return rootId == null ? rootView(saved, List.of(), userId) : CommentView.reply(saved, userId);
	}

	/** Only the author may edit (others get 404, SEC-10); {@code edited_at} marks it as edited. */
	@Transactional
	public CommentView update(long userId, long id, CommentWriteRequest body) {
		String content = content(body.content());
		CommentRow comment = lockLapThenOwn(userId, id);
		comments.updateContent(comment.id(), content);
		CommentRow saved = comments.findById(id).orElseThrow(ApiException::notFound);
		return CommentView.reply(saved, userId);
	}

	/** Only the author may delete; a root takes its replies with it (DB-02). */
	@Transactional
	public void delete(long userId, long id) {
		CommentRow comment = lockLapThenOwn(userId, id);
		int removed = comments.softDelete(id);
		if (removed == 0) {
			return;
		}
		if (comment.parentId() == null) {
			removed += comments.softDeleteReplies(id);
		}
		comments.addCommentCount(comment.lapId(), -removed);
	}

	/**
	 * DEL-03: the lap is checked (and locked, same lock order as every other write) before the comment, so a
	 * comment that went with its lap is a plain 404 for the lap; a lap that is still there but a comment that
	 * is gone or someone else's is {@code COMMENT_NOT_FOUND}.
	 */
	private CommentRow lockLapThenOwn(long userId, long id) {
		long lapId = comments.findLapIdAnyState(id).orElseThrow(CommentService::commentGone);
		requirePublished(community.findForUpdate(lapId));
		return comments.findById(id).filter(c -> c.userId() == userId).orElseThrow(CommentService::commentGone);
	}

	private static ApiException commentGone() {
		return new ApiException(ErrorCode.COMMENT_NOT_FOUND);
	}

	/** Comments exist only on published laps; anything else is 404 like a missing lap (SEC-10, DEL-01). */
	private static LapRow requirePublished(java.util.Optional<LapRow> lap) {
		return lap.filter(l -> l.visibility() == Visibility.PUBLISHED).orElseThrow(ApiException::notFound);
	}

	/** 1–1000 characters (5.5) counted in code points, after trimming surrounding whitespace. */
	static String content(String raw) {
		String text = raw == null ? "" : raw.strip();
		int length = text.codePointCount(0, text.length());
		if (length == 0 || length > MAX_CONTENT) {
			throw ApiException.validation(
					List.of(new FieldError("content", "must be between 1 and " + MAX_CONTENT + " characters")));
		}
		return text;
	}

	private static CommentView rootView(CommentRow root, List<CommentRow> preview, long viewerId) {
		int replyCount = preview.isEmpty() ? 0 : preview.getFirst().siblingCount();
		String repliesCursor = replyCount > preview.size()
				? new Cursor(preview.getLast().createdAt(), preview.getLast().id()).encode()
				: null;
		return CommentView.root(root, viewerId, replyCount,
				preview.stream().map(r -> CommentView.reply(r, viewerId)).toList(), repliesCursor);
	}

}
