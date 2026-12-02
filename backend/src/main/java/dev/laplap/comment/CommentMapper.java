package dev.laplap.comment;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** {@code comments} (C0002-06): roots newest first, replies oldest first. Only live rows (DB-03). */
@Mapper
public interface CommentMapper {

	/** Root comments of a lap, newest first, before {@code beforeId} when given. */
	List<CommentRow> findRoots(@Param("lapId") long lapId, @Param("beforeId") Long beforeId,
			@Param("limit") int limit);

	/** The first {@code perRoot} replies (oldest first) of each root, with the total reply count of the root. */
	List<CommentRow> findReplyPreviews(@Param("rootIds") Collection<Long> rootIds, @Param("perRoot") int perRoot);

	/** Replies of one root, oldest first, after {@code afterId} when given. */
	List<CommentRow> findReplies(@Param("rootId") long rootId, @Param("afterId") Long afterId,
			@Param("limit") int limit);

	Optional<CommentRow> findById(@Param("id") long id);

	/** The lap of a comment, deleted or not: only to pick the right 404 (DEL-03). */
	Optional<Long> findLapIdAnyState(@Param("id") long id);

	void insert(NewComment comment);

	int updateContent(@Param("id") long id, @Param("content") String content);

	int softDelete(@Param("id") long id);

	/** DB-02: a root's replies go with it. Returns how many were deleted. */
	int softDeleteReplies(@Param("rootId") long rootId);

	/** DB-05: atomic, in the same transaction as the comment rows. */
	int addCommentCount(@Param("lapId") long lapId, @Param("delta") int delta);

}
