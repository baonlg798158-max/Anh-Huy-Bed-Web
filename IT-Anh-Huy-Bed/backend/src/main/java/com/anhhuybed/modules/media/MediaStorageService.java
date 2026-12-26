package com.anhhuybed.modules.media;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

/**
 * Stores uploaded images in Cloudflare R2 (S3 API) when configured, otherwise on local disk
 * (served by the backend at /media/**) so the laptop install works without any cloud account.
 */
@Service
public class MediaStorageService {

    private static final long MAX_BYTES = 10L * 1024 * 1024;
    private static final Map<String, String> EXT_BY_TYPE = Map.of(
        "image/jpeg", "jpg", "image/png", "png", "image/webp", "webp", "image/gif", "gif", "image/avif", "avif");

    private final Path localDir;
    private final String apiPublicUrl;
    private final String bucket;
    private final String r2PublicUrl;
    private final S3Client s3;

    public MediaStorageService(
        @Value("${app.media.local-dir}") String localDir,
        @Value("${app.media.api-public-url}") String apiPublicUrl,
        @Value("${app.media.r2-endpoint}") String endpoint,
        @Value("${app.media.r2-bucket}") String bucket,
        @Value("${app.media.r2-access-key}") String accessKey,
        @Value("${app.media.r2-secret-key}") String secretKey,
        @Value("${app.media.r2-public-url}") String r2PublicUrl
    ) {
        this.localDir = Path.of(localDir).toAbsolutePath().normalize();
        this.apiPublicUrl = trimSlash(apiPublicUrl);
        this.bucket = bucket;
        this.r2PublicUrl = trimSlash(r2PublicUrl);
        boolean r2 = !endpoint.isBlank() && !bucket.isBlank() && !accessKey.isBlank() && !secretKey.isBlank() && !r2PublicUrl.isBlank();
        this.s3 = r2 ? S3Client.builder()
            // R2_ENDPOINT may be a full URL or just the Cloudflare account id (R2_ACCOUNT_ID)
            .endpointOverride(URI.create(endpoint.startsWith("http") ? endpoint : "https://" + endpoint.trim() + ".r2.cloudflarestorage.com"))
            .region(Region.of("auto"))
            .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)))
            .forcePathStyle(true)
            .build() : null;
    }

    public Path localDir() {
        return localDir;
    }

    public String storageName() {
        return s3 != null ? "R2" : "LOCAL";
    }

    public String store(MultipartFile file, String folder) {
        if (file == null || file.isEmpty()) throw new BusinessRuleException("Tệp ảnh trống");
        if (file.getSize() > MAX_BYTES) throw new BusinessRuleException("Ảnh vượt quá 10MB");
        byte[] bytes;
        try (InputStream in = file.getInputStream()) {
            bytes = in.readAllBytes();
        } catch (IOException e) {
            throw new BusinessRuleException("Không đọc được tệp ảnh");
        }
        String type = sniffImageType(bytes);
        if (type == null) throw new BusinessRuleException("Chỉ nhận ảnh JPG, PNG, WEBP, GIF hoặc AVIF");

        String safeFolder = folder == null ? "misc" : folder.replaceAll("[^a-z0-9-]", "");
        if (safeFolder.isBlank()) safeFolder = "misc";
        LocalDate d = LocalDate.now();
        String key = safeFolder + "/" + d.getYear() + "/" + String.format("%02d", d.getMonthValue()) + "/"
            + UUID.randomUUID() + "." + EXT_BY_TYPE.get(type);

        if (s3 != null) {
            s3.putObject(PutObjectRequest.builder().bucket(bucket).key(key).contentType(type)
                .cacheControl("public, max-age=31536000, immutable").build(), RequestBody.fromBytes(bytes));
            return r2PublicUrl + "/" + key;
        }
        try {
            Path target = localDir.resolve(key).normalize();
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException e) {
            throw new IllegalStateException("Không lưu được ảnh vào ổ đĩa", e);
        }
        return apiPublicUrl + "/media/" + key;
    }

    /** Trust the bytes, not the client's Content-Type header. */
    static String sniffImageType(byte[] b) {
        if (b.length < 12) return null;
        if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        if ((b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if (b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8') return "image/gif";
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        if (b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p' && b[8] == 'a' && b[9] == 'v' && b[10] == 'i') return "image/avif";
        return null;
    }

    private static String trimSlash(String s) {
        return s == null ? "" : s.replaceAll("/+$", "");
    }
}
