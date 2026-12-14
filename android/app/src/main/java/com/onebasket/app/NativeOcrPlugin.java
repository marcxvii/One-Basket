package com.onebasket.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * First-party Capacitor 7 plugin for zero-upload, bundled offline Chinese + Latin OCR
 * powered by Google ML Kit (com.google.mlkit:text-recognition-chinese).
 */
@CapacitorPlugin(name = "NativeOcr")
public class NativeOcrPlugin extends Plugin {
    private TextRecognizer recognizer;

    private synchronized TextRecognizer getRecognizer() {
        if (recognizer == null) {
            recognizer = TextRecognition.getClient(
                new ChineseTextRecognizerOptions.Builder().build()
            );
        }
        return recognizer;
    }

    @PluginMethod
    public void recognizeText(PluginCall call) {
        String base64 = call.getString("base64");
        if (base64 == null || base64.trim().isEmpty()) {
            call.reject("Missing base64 image data");
            return;
        }

        // Strip optional data URI prefix (e.g. "data:image/jpeg;base64,...")
        String payload = base64;
        int commaIdx = base64.indexOf(',');
        if (commaIdx >= 0) {
            payload = base64.substring(commaIdx + 1);
        }

        Bitmap bitmap;
        try {
            byte[] decoded = Base64.decode(payload, Base64.DEFAULT);
            bitmap = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
        } catch (IllegalArgumentException | OutOfMemoryError err) {
            call.reject("Failed to decode image: " + err.getMessage());
            return;
        }

        if (bitmap == null) {
            call.reject("Decoded bitmap is null");
            return;
        }

        final Bitmap finalBitmap = bitmap;
        InputImage image = InputImage.fromBitmap(finalBitmap, 0);

        getRecognizer()
            .process(image)
            .addOnSuccessListener(visionText -> {
                String formatted = reconstructRows(visionText);
                JSObject ret = new JSObject();
                ret.put("text", formatted);
                ret.put("engine", "mlkit-chinese");
                call.resolve(ret);
            })
            .addOnFailureListener(err ->
                call.reject("ML Kit OCR failed: " + err.getMessage())
            )
            .addOnCompleteListener(task -> {
                if (!finalBitmap.isRecycled()) {
                    finalBitmap.recycle();
                }
            });
    }

    /**
     * Reconstruct lines sorted top-to-bottom and left-to-right within the same visual row,
     * keeping multi-column Chinese finance screenshots (fund name + amount) on one line.
     */
    private static String reconstructRows(Text visionText) {
        List<Text.Line> allLines = new ArrayList<>();
        for (Text.TextBlock block : visionText.getTextBlocks()) {
            allLines.addAll(block.getLines());
        }
        if (allLines.isEmpty()) {
            return visionText.getText();
        }

        List<Integer> heights = new ArrayList<>();
        for (Text.Line line : allLines) {
            Rect box = line.getBoundingBox();
            if (box != null && box.height() > 0) {
                heights.add(box.height());
            }
        }
        Collections.sort(heights);
        int medianHeight = heights.isEmpty() ? 24 : heights.get(heights.size() / 2);
        int rowThreshold = Math.max(12, (int) (medianHeight * 0.6));

        Collections.sort(allLines, new Comparator<Text.Line>() {
            @Override
            public int compare(Text.Line a, Text.Line b) {
                Rect ra = a.getBoundingBox();
                Rect rb = b.getBoundingBox();
                int ya = ra != null ? ra.centerY() : 0;
                int yb = rb != null ? rb.centerY() : 0;
                return Integer.compare(ya, yb);
            }
        });

        List<List<Text.Line>> rows = new ArrayList<>();
        List<Integer> rowCenterYs = new ArrayList<>();

        for (Text.Line line : allLines) {
            Rect box = line.getBoundingBox();
            int cy = box != null ? box.centerY() : 0;

            int matchedRow = -1;
            for (int i = rows.size() - 1; i >= 0; i--) {
                if (Math.abs(cy - rowCenterYs.get(i)) <= rowThreshold) {
                    matchedRow = i;
                    break;
                }
            }

            if (matchedRow >= 0) {
                rows.get(matchedRow).add(line);
            } else {
                List<Text.Line> newRow = new ArrayList<>();
                newRow.add(line);
                rows.add(newRow);
                rowCenterYs.add(cy);
            }
        }

        StringBuilder sb = new StringBuilder();
        for (List<Text.Line> row : rows) {
            Collections.sort(row, new Comparator<Text.Line>() {
                @Override
                public int compare(Text.Line a, Text.Line b) {
                    Rect ra = a.getBoundingBox();
                    Rect rb = b.getBoundingBox();
                    int xa = ra != null ? ra.left : 0;
                    int xb = rb != null ? rb.left : 0;
                    return Integer.compare(xa, xb);
                }
            });

            if (sb.length() > 0) {
                sb.append('\n');
            }
            for (int i = 0; i < row.size(); i++) {
                if (i > 0) sb.append(' ');
                sb.append(row.get(i).getText().trim());
            }
        }

        return sb.toString();
    }

    @Override
    protected void handleOnDestroy() {
        if (recognizer != null) {
            recognizer.close();
            recognizer = null;
        }
        super.handleOnDestroy();
    }
}
