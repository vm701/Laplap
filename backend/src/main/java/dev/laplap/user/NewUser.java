package dev.laplap.user;

/** Insert parameter for {@link UserMapper#insert}; MyBatis writes the generated id back. */
public class NewUser {

	private Long id;

	private final String username;

	private final String passwordHash;

	private final String securityCodeHash;

	public NewUser(String username, String passwordHash, String securityCodeHash) {
		this.username = username;
		this.passwordHash = passwordHash;
		this.securityCodeHash = securityCodeHash;
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public String getUsername() {
		return username;
	}

	public String getPasswordHash() {
		return passwordHash;
	}

	public String getSecurityCodeHash() {
		return securityCodeHash;
	}

}
