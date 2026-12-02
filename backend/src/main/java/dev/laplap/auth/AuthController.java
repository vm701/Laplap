package dev.laplap.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.laplap.auth.AuthDtos.AvailabilityResponse;
import dev.laplap.auth.AuthDtos.MeResponse;
import dev.laplap.auth.AuthDtos.PasswordResetRequest;
import dev.laplap.auth.AuthDtos.SecurityCodeResponse;
import dev.laplap.auth.AuthDtos.SignInRequest;
import dev.laplap.auth.AuthDtos.SignUpRequest;

/** {@code /api/auth/**} (11장). Shapes are documented in docs/API.md. */
@RestController
@RequestMapping("/api/auth")
class AuthController {

	private final AuthService auth;

	AuthController(AuthService auth) {
		this.auth = auth;
	}

	@GetMapping("/security-code")
	ResponseEntity<SecurityCodeResponse> securityCode(HttpServletRequest request) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
				.body(new SecurityCodeResponse(auth.securityCode(request)));
	}

	@GetMapping("/username-availability")
	AvailabilityResponse usernameAvailability(@RequestParam String username, HttpServletRequest request) {
		return new AvailabilityResponse(auth.isUsernameAvailable(username, request));
	}

	@PostMapping("/signup")
	MeResponse signUp(@RequestBody SignUpRequest body, HttpServletRequest request, HttpServletResponse response) {
		return new MeResponse(auth.signUp(body, request, response));
	}

	@PostMapping("/signin")
	MeResponse signIn(@RequestBody SignInRequest body, HttpServletRequest request, HttpServletResponse response) {
		return new MeResponse(auth.signIn(body, request, response));
	}

	@PostMapping("/signout")
	ResponseEntity<Void> signOut(HttpServletRequest request, HttpServletResponse response) {
		auth.signOut(request, response);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/password-reset")
	ResponseEntity<Void> resetPassword(@RequestBody PasswordResetRequest body, HttpServletRequest request) {
		auth.resetPassword(body, request);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/me")
	ResponseEntity<MeResponse> me(HttpServletRequest request, HttpServletResponse response) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
				.body(new MeResponse(auth.currentUser(request, response).orElse(null)));
	}

}
