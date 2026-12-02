package dev.laplap.user;

import java.io.IOException;
import java.time.Duration;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import dev.laplap.auth.AuthDtos.UserView;
import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.ratelimit.RateLimiter;
import dev.laplap.common.web.PageResponse;
import dev.laplap.community.CommunityDtos.CommunityLap;
import dev.laplap.community.CommunityService;
import dev.laplap.community.CommunitySort;
import dev.laplap.follow.FollowMapper;
import dev.laplap.storage.FileKeys;
import dev.laplap.storage.FileStorage;
import dev.laplap.user.ProfileDtos.ProfileView;

/** Profiles: header (C0003-01, T-01), published laps (C0003-03) and the profile image (T-02). */
@Service
public class ProfileService {

	/** T-02: generous for people trying a few crops, tight enough to stop abuse of storage. */
	static final int IMAGE_CHANGES_PER_HOUR = 30;

	/** T-02, 5.5: the server keeps at most 1 MB (the multipart limit says the same, this also covers tests). */
	static final long MAX_IMAGE_BYTES = 1024 * 1024;

	private final UserMapper users;

	private final FollowMapper follows;

	private final CommunityService community;

	private final FileStorage storage;

	private final RateLimiter rateLimiter;

	ProfileService(UserMapper users, FollowMapper follows, CommunityService community, FileStorage storage,
			RateLimiter rateLimiter) {
		this.users = users;
		this.follows = follows;
		this.community = community;
		this.storage = storage;
		this.rateLimiter = rateLimiter;
	}

	@Transactional(readOnly = true)
	public ProfileView profile(long viewerId, String username) {
		User user = users.findByUsername(username).orElseThrow(ApiException::notFound);
		boolean me = user.id() == viewerId;
		return new ProfileView(user.username(), user.profileImageUrl(), follows.countFollowing(user.id()),
				follows.countFollowers(user.id()), !me && follows.isFollowing(viewerId, user.id()), me);
	}

	/** C0003-03, D-01: only published laps, newest published first. */
	@Transactional(readOnly = true)
	public PageResponse<CommunityLap> laps(String username, String cursor, Integer size) {
		User user = users.findByUsername(username).orElseThrow(ApiException::notFound);
		return community.search(null, user.username(), null, null, CommunitySort.LATEST, cursor, size);
	}

	/**
	 * T-02: stores a re-encoded copy under a new random key (INF-08). The previous file is removed once the new
	 * key is committed; if the transaction fails, the new file is removed instead.
	 */
	@Transactional
	public UserView changeImage(long userId, MultipartFile file) {
		rateLimiter.hit("profile-image:" + userId, IMAGE_CHANGES_PER_HOUR, Duration.ofHours(1),
				"Too many image changes. Please try again later.");
		if (file == null || file.isEmpty()) {
			throw new ApiException(ErrorCode.BAD_REQUEST, "Please choose an image.");
		}
		if (file.getSize() > MAX_IMAGE_BYTES) {
			throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE, "The image must be 1 MB or smaller.");
		}
		byte[] jpeg;
		try {
			jpeg = ProfileImages.reencode(file.getBytes());
		}
		catch (IOException ex) {
			throw new ApiException(ErrorCode.BAD_REQUEST, "The upload could not be read.");
		}
		User user = users.findById(userId).orElseThrow(ApiException::notFound);
		String key = FileKeys.random("profile-images", "jpg");
		storage.put(key, jpeg, "image/jpeg");
		String previous = user.profileImageKey();
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCompletion(int status) {
				if (status == STATUS_COMMITTED) {
					if (previous != null) {
						storage.delete(previous);
					}
				}
				else {
					storage.delete(key);
				}
			}
		});
		users.updateProfileImageKey(userId, key);
		return UserView.of(new User(user.id(), user.username(), user.passwordHash(), user.securityCodeHash(), key));
	}

}
