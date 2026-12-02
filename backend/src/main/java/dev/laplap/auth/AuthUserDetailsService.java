package dev.laplap.auth;

import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import dev.laplap.common.security.AuthUser;
import dev.laplap.user.UserMapper;

/** Loads live users for sign-in. Soft-deleted users cannot sign in (4장 규칙 3). */
@Service
class AuthUserDetailsService implements UserDetailsService {

	private final UserMapper users;

	AuthUserDetailsService(UserMapper users) {
		this.users = users;
	}

	@Override
	public UserDetails loadUserByUsername(String username) {
		return users.findByUsername(username)
				.map(u -> new AuthUser(u.id(), u.username(), u.passwordHash()))
				.orElseThrow(() -> new UsernameNotFoundException("not found"));
	}

}
