package dev.laplap.common.config;

import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;
import tools.jackson.databind.module.SimpleModule;

/**
 * TZ-02: every {@link Instant} is written as an ISO-8601 UTC string with millisecond precision,
 * e.g. {@code 2026-11-29T01:00:00.000Z}.
 */
@Configuration(proxyBeanMethods = false)
public class JacksonConfig {

	static final DateTimeFormatter INSTANT_MILLIS = new DateTimeFormatterBuilder()
			.appendInstant(3)
			.toFormatter();

	@Bean
	JsonMapperBuilderCustomizer instantMillisCustomizer() {
		SimpleModule module = new SimpleModule("laplap-instant");
		module.addSerializer(Instant.class, new ValueSerializer<Instant>() {
			@Override
			public void serialize(Instant value, JsonGenerator gen, SerializationContext ctxt) {
				gen.writeString(INSTANT_MILLIS.format(value));
			}
		});
		return builder -> builder.addModule(module);
	}

}
