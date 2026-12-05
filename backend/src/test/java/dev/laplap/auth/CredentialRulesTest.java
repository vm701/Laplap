package dev.laplap.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** 5.5 input rules (M0003-02, M0003-03). */
class CredentialRulesTest {

	@ParameterizedTest
	@ValueSource(strings = { "abcd", "user_01", "a_b_c_d_e_f_g_h_i_j_" })
	void validUsernames(String username) {
		assertThat(CredentialRules.isValidUsername(username)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "abc", "a_b_c_d_e_f_g_h_i_j_k", "User", "user-1", "user 1", "유저이름", "" })
	void invalidUsernames(String username) {
		assertThat(CredentialRules.isValidUsername(username)).isFalse();
	}

	@ParameterizedTest
	@ValueSource(strings = { "abcd", "user_01", "a_b_c_d_e_f_" })
	void validNewUsernames_FIX2_04(String username) {
		assertThat(CredentialRules.isValidNewUsername(username)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "abc", "a_b_c_d_e_f_g", "a_b_c_d_e_f_g_h_i_j_", "User", "" })
	void invalidNewUsernames_FIX2_04(String username) {
		assertThat(CredentialRules.isValidNewUsername(username)).isFalse();
	}

	@ParameterizedTest
	@ValueSource(strings = { "Passw0rd!", "aB3$aB3$", "Aa1~xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" })
	void validPasswords(String password) {
		assertThat(CredentialRules.isValidPassword(password)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "Pa0!", "password1!", "PASSWORD1!", "Password!!", "Password12", "Pass word1!",
			"Pässw0rd!", "Aa1~xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" })
	void invalidPasswords(String password) {
		assertThat(CredentialRules.isValidPassword(password)).isFalse();
	}

}
