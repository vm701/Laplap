package dev.laplap.common.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.laplap.common.config.AppProperties;

/** Public, non-secret settings the web app needs before sign-in. */
@RestController
class MetaController {

	record MetaResponse(String supportEmail) {
	}

	private final AppProperties app;

	MetaController(AppProperties app) {
		this.app = app;
	}

	/** M0004-04: the support address is a setting, so it can change without a release. */
	@GetMapping("/api/meta")
	MetaResponse meta() {
		return new MetaResponse(app.supportEmail());
	}

}
