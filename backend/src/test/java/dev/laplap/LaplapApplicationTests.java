package dev.laplap;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Map;
import java.util.TimeZone;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import dev.laplap.storage.FileStorage;
import dev.laplap.storage.LocalFileStorage;
import tools.jackson.databind.json.JsonMapper;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
class LaplapApplicationTests {

	@Autowired
	JsonMapper jsonMapper;

	@Autowired
	FileStorage fileStorage;

	@Test
	void contextLoads() {
		assertThat(fileStorage).isInstanceOf(LocalFileStorage.class);
	}

	@Test
	void jvmRunsInUtc() {
		assertThat(TimeZone.getDefault().getID()).isEqualTo("UTC");
	}

	@Test
	void instantIsSerializedAsIsoUtcWithMillis() {
		String json = jsonMapper.writeValueAsString(Map.of("at", Instant.parse("2026-11-29T01:00:00Z")));
		assertThat(json).isEqualTo("{\"at\":\"2026-11-29T01:00:00.000Z\"}");
	}

	@Test
	void instantIsDeserializedFromIsoUtc() {
		record Body(Instant at) {
		}
		Body body = jsonMapper.readValue("{\"at\":\"2026-11-29T01:00:00.123Z\"}", Body.class);
		assertThat(body.at()).isEqualTo(Instant.parse("2026-11-29T01:00:00.123Z"));
	}

}
