package dev.laplap.user;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.Iterator;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;

/**
 * T-02, SEC-08: profile images are checked by their file signature (not the name or the declared type), decoded
 * and written again as a fresh 512×512 JPEG, so nothing of the uploaded file but its pixels is ever stored. The
 * browser already crops to 512×512; a non-square image is center-cropped. The JDK reads JPEG and PNG only
 * (no WebP), so the browser uploads JPEG.
 */
final class ProfileImages {

	static final int SIZE = 512;

	static final int MIN_SIDE = 64;

	static final int MAX_SIDE = 2048;

	static final float QUALITY = 0.85f;

	private static final byte[] JPEG = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF };

	private static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n' };

	private ProfileImages() {
	}

	static byte[] reencode(byte[] upload) {
		String format = startsWith(upload, JPEG) ? "jpeg" : startsWith(upload, PNG) ? "png" : null;
		if (format == null) {
			throw new ApiException(ErrorCode.UNSUPPORTED_MEDIA_TYPE, "Please upload a JPEG or PNG image.");
		}
		BufferedImage source = read(upload, format);
		BufferedImage square = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = square.createGraphics();
		try {
			g.setColor(Color.WHITE);
			g.fillRect(0, 0, SIZE, SIZE);
			g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
			g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
			int side = Math.min(source.getWidth(), source.getHeight());
			int x = (source.getWidth() - side) / 2;
			int y = (source.getHeight() - side) / 2;
			g.drawImage(source, 0, 0, SIZE, SIZE, x, y, x + side, y + side, null);
		}
		finally {
			g.dispose();
		}
		return writeJpeg(square);
	}

	/** Reads the size from the header before decoding, so a huge image is refused without filling memory. */
	private static BufferedImage read(byte[] upload, String format) {
		try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(upload))) {
			Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName(format);
			if (in == null || !readers.hasNext()) {
				throw unreadable();
			}
			ImageReader reader = readers.next();
			try {
				reader.setInput(in, true, true);
				int width = reader.getWidth(0);
				int height = reader.getHeight(0);
				if (Math.min(width, height) < MIN_SIDE || Math.max(width, height) > MAX_SIDE) {
					throw new ApiException(ErrorCode.BAD_REQUEST,
							"The image must be " + MIN_SIDE + "–" + MAX_SIDE + " pixels wide and high.");
				}
				return reader.read(0);
			}
			finally {
				reader.dispose();
			}
		}
		catch (IOException | RuntimeException ex) {
			if (ex instanceof ApiException api) {
				throw api;
			}
			throw unreadable();
		}
	}

	private static byte[] writeJpeg(BufferedImage image) {
		ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		try (ImageOutputStream out = ImageIO.createImageOutputStream(bytes)) {
			ImageWriteParam param = writer.getDefaultWriteParam();
			param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
			param.setCompressionQuality(QUALITY);
			writer.setOutput(out);
			writer.write(null, new IIOImage(image, null, null), param);
		}
		catch (IOException ex) {
			throw new IllegalStateException("JPEG encoding failed", ex);
		}
		finally {
			writer.dispose();
		}
		return bytes.toByteArray();
	}

	private static boolean startsWith(byte[] data, byte[] prefix) {
		return data.length >= prefix.length && Arrays.equals(data, 0, prefix.length, prefix, 0, prefix.length);
	}

	private static ApiException unreadable() {
		return new ApiException(ErrorCode.UNSUPPORTED_MEDIA_TYPE, "This image could not be read.");
	}

}
