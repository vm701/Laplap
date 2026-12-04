package dev.laplap.auth;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.Optional;

import org.springframework.stereotype.Component;

/**
 * Security codes for password reset (M0003-04): {@code XXX-XXXX-XXXXX-XXXXX}, uppercase letters and
 * digits without the look-alikes 0/O/1/I. 17 characters from a 32-character alphabet = 85 bits.
 */
@Component
public class SecurityCodes {

	static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

	private static final int[] GROUPS = { 3, 4, 5, 5 };

	private static final int LENGTH = 17;

	private final SecureRandom random = new SecureRandom();

	public String generate() {
		StringBuilder raw = new StringBuilder(LENGTH);
		for (int i = 0; i < LENGTH; i++) {
			raw.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
		}
		return format(raw);
	}

	/**
	 * Canonical form of user input: case, spaces and hyphens are ignored, so {@code abc-defg...},
	 * {@code ABCDEFG...} and {@code abc defg...} are all accepted. Empty if it cannot be a code.
	 */
	public static Optional<String> normalize(String input) {
		if (input == null || input.length() > 64) {
			return Optional.empty();
		}
		String raw = input.toUpperCase(Locale.ROOT).replaceAll("[\\s-]", "");
		if (raw.length() != LENGTH || !raw.chars().allMatch(c -> ALPHABET.indexOf(c) >= 0)) {
			return Optional.empty();
		}
		return Optional.of(format(raw));
	}

	private static final java.util.regex.Pattern WELL_FORMED = java.util.regex.Pattern.compile(
			"[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}", java.util.regex.Pattern.CASE_INSENSITIVE);

	/** FIX-M0004-01: exactly {@code XXX-XXXX-XXXXX-XXXXX} from the code alphabet (letters in either case). */
	public static boolean isWellFormed(String input) {
		return input != null && WELL_FORMED.matcher(input).matches();
	}

	private static String format(CharSequence raw) {
		StringBuilder out = new StringBuilder(LENGTH + GROUPS.length - 1);
		int pos = 0;
		for (int g = 0; g < GROUPS.length; g++) {
			if (g > 0) {
				out.append('-');
			}
			out.append(raw, pos, pos + GROUPS[g]);
			pos += GROUPS[g];
		}
		return out.toString();
	}

}
