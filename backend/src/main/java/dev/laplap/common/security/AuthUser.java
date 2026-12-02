package dev.laplap.common.security;

import java.util.Collection;
import java.util.List;

import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/**
 * The signed-in user kept in the session (Spring Session + Redis, SEC-02).
 * {@link #getUsername()} is the principal name that Spring Session indexes, so all sessions of one
 * user can be found and removed after a password reset (M0004-02). Usernames never change (5.5).
 * The password hash is erased right after authentication and never stored in the session.
 */
public final class AuthUser implements UserDetails, CredentialsContainer {

	private static final long serialVersionUID = 1L;

	private static final List<GrantedAuthority> AUTHORITIES = List.of(new SimpleGrantedAuthority("ROLE_USER"));

	private final long id;

	private final String username;

	private String passwordHash;

	public AuthUser(long id, String username, String passwordHash) {
		this.id = id;
		this.username = username;
		this.passwordHash = passwordHash;
	}

	public long id() {
		return id;
	}

	@Override
	public String getUsername() {
		return username;
	}

	@Override
	public String getPassword() {
		return passwordHash;
	}

	@Override
	public Collection<? extends GrantedAuthority> getAuthorities() {
		return AUTHORITIES;
	}

	@Override
	public void eraseCredentials() {
		passwordHash = null;
	}

	@Override
	public String toString() {
		return "AuthUser[id=" + id + ", username=" + username + "]";
	}

}
