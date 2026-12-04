package dev.laplap.common.security;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * FIX-COM-02: how long a sign-in lasts.
 *
 * @param idleTimeout  signed out after this long without a request from the user
 * @param maxLifetime  signed out this long after signing in, however active
 */
@ConfigurationProperties(prefix = "app.session")
public record SessionProperties(@DefaultValue("2h") Duration idleTimeout, @DefaultValue("24h") Duration maxLifetime) {
}
