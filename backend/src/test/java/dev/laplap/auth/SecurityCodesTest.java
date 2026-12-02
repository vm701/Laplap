package dev.laplap.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;

/** M0003-04: format, alphabet and input normalization of security codes. */
class SecurityCodesTest {

	private final SecurityCodes codes = new SecurityCodes();

	@Test
	void formatAndAlphabet() {
		Set<String> seen = new HashSet<>();
		for (int i = 0; i < 2_000; i++) {
			String code = codes.generate();
			assertThat(code).matches("^[A-Z2-9]{3}-[A-Z2-9]{4}-[A-Z2-9]{5}-[A-Z2-9]{5}$")
					.doesNotContain("0", "O", "1", "I");
			seen.add(code);
		}
		assertThat(seen).hasSize(2_000);
		assertThat(SecurityCodes.ALPHABET).hasSize(32);
	}

	@Test
	void normalizeAcceptsCaseSpacesAndMissingHyphens() {
		String code = codes.generate();
		assertThat(SecurityCodes.normalize(code)).contains(code);
		assertThat(SecurityCodes.normalize(code.toLowerCase())).contains(code);
		assertThat(SecurityCodes.normalize(code.replace("-", ""))).contains(code);
		assertThat(SecurityCodes.normalize(" " + code.replace("-", " ") + " ")).contains(code);
	}

	@Test
	void normalizeRejectsWrongInput() {
		assertThat(SecurityCodes.normalize(null)).isEmpty();
		assertThat(SecurityCodes.normalize("ABC-DEFG")).isEmpty();
		assertThat(SecurityCodes.normalize("OOO-OOOO-OOOOO-OOOOO")).isEmpty();
	}

}
