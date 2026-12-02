package dev.laplap.follow;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.web.Cursor;
import dev.laplap.common.web.PageResponse;
import dev.laplap.follow.FollowDtos.FollowState;
import dev.laplap.follow.FollowDtos.FollowView;
import dev.laplap.notification.NotificationService;
import dev.laplap.user.User;
import dev.laplap.user.UserMapper;

/**
 * Follows (C0003-02, T0002, T0003). A follow is one row per pair that is reactivated, never duplicated (DB-04).
 * Writes lock the followed user's row first, so concurrent requests for the same user run one after another.
 * Numbers are counted from the rows, so they cannot drift.
 */
@Service
public class FollowService {

	private final FollowMapper follows;

	private final UserMapper users;

	private final NotificationService notifications;

	FollowService(FollowMapper follows, UserMapper users, NotificationService notifications) {
		this.follows = follows;
		this.users = users;
		this.notifications = notifications;
	}

	/** Idempotent; NEW_FOLLOWER only when the follow really started (and once per pair, T0004-03). */
	@Transactional
	public FollowState follow(long userId, String username) {
		User target = other(userId, username);
		users.lockById(target.id());
		int changed = follows.reactivate(userId, target.id());
		if (changed == 0) {
			changed = follows.insert(userId, target.id());
		}
		if (changed > 0) {
			notifications.newFollower(target.id(), userId);
		}
		return state(userId, target.id());
	}

	@Transactional
	public FollowState unfollow(long userId, String username) {
		User target = other(userId, username);
		users.lockById(target.id());
		follows.softDelete(userId, target.id());
		return state(userId, target.id());
	}

	@Transactional(readOnly = true)
	public PageResponse<FollowView> following(long userId, String cursorText, Integer size) {
		int limit = PageResponse.clampSize(size);
		Cursor cursor = Cursor.decode(cursorText);
		return PageResponse.of(follows.findFollowing(userId, cursor == null ? null : cursor.at(),
				cursor == null ? null : cursor.id(), limit + 1), limit, r -> new Cursor(r.followedAt(), r.id()),
				FollowView::of);
	}

	@Transactional(readOnly = true)
	public PageResponse<FollowView> followers(long userId, String cursorText, Integer size) {
		int limit = PageResponse.clampSize(size);
		Cursor cursor = Cursor.decode(cursorText);
		return PageResponse.of(follows.findFollowers(userId, cursor == null ? null : cursor.at(),
				cursor == null ? null : cursor.id(), limit + 1), limit, r -> new Cursor(r.followedAt(), r.id()),
				FollowView::of);
	}

	private User other(long userId, String username) {
		User target = users.findByUsername(username).orElseThrow(ApiException::notFound);
		if (target.id() == userId) {
			throw new ApiException(ErrorCode.CANNOT_FOLLOW_SELF);
		}
		return target;
	}

	private FollowState state(long userId, long targetId) {
		return new FollowState(follows.isFollowing(userId, targetId), follows.countFollowers(targetId),
				follows.countFollowing(targetId));
	}

}
