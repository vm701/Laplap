package dev.laplap.common.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Application-level settings. Values are injected from environment variables (see .env.example).
 *
 * @param domain       public host name of the service (APP_DOMAIN, INF-04)
 * @param supportEmail contact address shown on the password reset page (M0004-04)
 */
@ConfigurationProperties(prefix = "app")
public record AppProperties(String domain, String supportEmail) {
}
