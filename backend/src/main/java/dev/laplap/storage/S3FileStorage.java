package dev.laplap.storage;

import java.net.URI;
import java.util.Optional;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import jakarta.annotation.PreDestroy;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

/**
 * Stores files in Oracle Object Storage through its S3-compatible API (INF-03, INF-08).
 * Uses path-style access, and every key is placed under the {@code laplap/} prefix of the shared
 * bucket (INF-05).
 */
@Component
@Profile("prod")
public class S3FileStorage implements FileStorage {

	private final S3Client client;
	private final String bucket;
	private final String prefix;

	public S3FileStorage(StorageProperties properties) {
		StorageProperties.S3 s3 = properties.s3();
		this.bucket = s3.bucket();
		this.prefix = s3.prefix() == null ? "" : s3.prefix();
		this.client = S3Client.builder()
				.endpointOverride(URI.create(s3.endpoint()))
				.region(Region.of(s3.region()))
				.credentialsProvider(StaticCredentialsProvider.create(
						AwsBasicCredentials.create(s3.accessKey(), s3.secretKey())))
				.forcePathStyle(true)
				// S3-compatible stores do not support the newer default integrity checksums.
				.requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
				.responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
				.build();
	}

	@Override
	public void put(String key, byte[] content, String contentType) {
		client.putObject(b -> b.bucket(bucket).key(objectKey(key)).contentType(contentType),
				RequestBody.fromBytes(content));
	}

	@Override
	public Optional<StoredFile> get(String key) {
		try {
			ResponseInputStream<GetObjectResponse> in = client.getObject(b -> b.bucket(bucket).key(objectKey(key)));
			GetObjectResponse meta = in.response();
			return Optional.of(new StoredFile(in, meta.contentLength(), meta.contentType()));
		}
		catch (NoSuchKeyException e) {
			return Optional.empty();
		}
	}

	@Override
	public void delete(String key) {
		client.deleteObject(b -> b.bucket(bucket).key(objectKey(key)));
	}

	private String objectKey(String key) {
		return prefix + FileKeys.validate(key);
	}

	@PreDestroy
	void close() {
		client.close();
	}

}
