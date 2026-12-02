package dev.laplap.storage;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * File storage settings (INF-03, INF-08).
 *
 * @param localDir folder used by {@link LocalFileStorage} (LOCAL_STORAGE_DIR, default ./temp_file)
 * @param s3       Object Storage settings used by {@link S3FileStorage}
 */
@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(String localDir, S3 s3) {

	public record S3(String endpoint, String region, String accessKey, String secretKey, String bucket,
			String prefix) {
	}

}
