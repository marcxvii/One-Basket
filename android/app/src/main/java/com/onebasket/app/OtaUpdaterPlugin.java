package com.onebasket.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.plugin.WebView;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * First-party Capacitor 7 OTA Web Bundle Updater for One Basket.
 * - Zero backend: downloads static dist/ota/bundle.zip from Cloudflare Pages
 * - Verifies SHA-256 checksum & Zip-Slip safety before switching
 * - 8-second anti-white-screen watchdog auto-rolls back if JS fails to call notifyAppReady()
 */
@CapacitorPlugin(name = "OtaUpdater")
public class OtaUpdaterPlugin extends Plugin {
    private static final String OTA_PREFS = "OneBasketOtaPrefs";
    private static final String KEY_ACTIVE_VERSION = "activeVersion";
    private static final String KEY_CONFIRMED_VERSION = "confirmedVersion";
    private static final String KEY_PENDING_VERSION = "pendingVersion";
    private static final String KEY_PREV_PATH = "previousPath";
    private static final long WATCHDOG_TIMEOUT_MS = 8000L;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable watchdogRunnable;

    @Override
    public void load() {
        super.load();
        // Arm rollback watchdog if we just booted into an unconfirmed OTA bundle
        SharedPreferences prefs = getOtaPrefs();
        String pending = prefs.getString(KEY_PENDING_VERSION, null);
        if (pending != null && !pending.isEmpty()) {
            armWatchdog();
        }
    }

    private SharedPreferences getOtaPrefs() {
        return getContext().getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
    }

    private SharedPreferences getWebViewPrefs() {
        return getContext().getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
    }

    private String getNativeVersionName() {
        try {
            PackageInfo pInfo = getContext().getPackageManager()
                .getPackageInfo(getContext().getPackageName(), 0);
            return pInfo.versionName != null ? pInfo.versionName : "0.0.0";
        } catch (Exception e) {
            return "0.0.0";
        }
    }

    @PluginMethod
    public void getCurrentInfo(PluginCall call) {
        SharedPreferences prefs = getOtaPrefs();
        String currentPath = getWebViewPrefs().getString(WebView.CAP_SERVER_PATH, "");
        String activeVersion = prefs.getString(KEY_ACTIVE_VERSION, "");
        if (currentPath == null || currentPath.isEmpty() || !new File(currentPath).exists()) {
            activeVersion = "";
        }

        JSObject ret = new JSObject();
        ret.put("nativeVersion", getNativeVersionName());
        ret.put("bundleVersion", activeVersion);
        ret.put("usingOta", !activeVersion.isEmpty());
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyAppReady(PluginCall call) {
        cancelWatchdog();
        SharedPreferences prefs = getOtaPrefs();
        String pending = prefs.getString(KEY_PENDING_VERSION, null);
        if (pending != null && !pending.isEmpty()) {
            prefs.edit()
                .putString(KEY_CONFIRMED_VERSION, pending)
                .remove(KEY_PENDING_VERSION)
                .apply();
            cleanupOldBundles(pending);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndApply(PluginCall call) {
        final String urlStr = call.getString("url");
        final String version = call.getString("version");
        final String expectedSha256 = call.getString("sha256", "");

        if (urlStr == null || urlStr.trim().isEmpty() || version == null || version.trim().isEmpty()) {
            call.reject("Missing url or version");
            return;
        }

        final String safeVersion = version.replaceAll("[^a-zA-Z0-9._-]", "_");

        executor.execute(() -> {
            File zipFile = null;
            try {
                File otaRoot = new File(getContext().getFilesDir(), "ota_bundles");
                if (!otaRoot.exists() && !otaRoot.mkdirs()) {
                    throw new IOException("Cannot create ota_bundles directory");
                }

                zipFile = new File(otaRoot, safeVersion + ".zip");
                downloadFile(urlStr, zipFile);

                if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
                    String actual = computeSha256(zipFile);
                    if (!actual.equalsIgnoreCase(expectedSha256.trim())) {
                        throw new IOException("SHA-256 mismatch");
                    }
                }

                File targetDir = new File(otaRoot, safeVersion);
                deleteRecursive(targetDir);
                if (!targetDir.mkdirs()) {
                    throw new IOException("Cannot create target bundle dir");
                }

                unzipSafely(zipFile, targetDir);

                File indexHtml = new File(targetDir, "index.html");
                if (!indexHtml.exists()) {
                    deleteRecursive(targetDir);
                    throw new IOException("Invalid OTA bundle: index.html missing");
                }

                String prevPath = getWebViewPrefs().getString(WebView.CAP_SERVER_PATH, "");
                String newPath = targetDir.getAbsolutePath();

                getOtaPrefs().edit()
                    .putString(KEY_PREV_PATH, prevPath != null ? prevPath : "")
                    .putString(KEY_ACTIVE_VERSION, version)
                    .putString(KEY_PENDING_VERSION, version)
                    .apply();

                getWebViewPrefs().edit()
                    .putString(WebView.CAP_SERVER_PATH, newPath)
                    .apply();

                mainHandler.post(() -> {
                    armWatchdog();
                    JSObject ret = new JSObject();
                    ret.put("appliedVersion", version);
                    call.resolve(ret);
                    // Switch live WebView to the newly extracted OTA bundle
                    bridge.setServerBasePath(newPath);
                });
            } catch (Exception err) {
                mainHandler.post(() -> call.reject("OTA update failed: " + err.getMessage()));
            } finally {
                if (zipFile != null && zipFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    zipFile.delete();
                }
            }
        });
    }

    @PluginMethod
    public void resetToBuiltIn(PluginCall call) {
        cancelWatchdog();
        getWebViewPrefs().edit().remove(WebView.CAP_SERVER_PATH).apply();
        getOtaPrefs().edit()
            .remove(KEY_ACTIVE_VERSION)
            .remove(KEY_CONFIRMED_VERSION)
            .remove(KEY_PENDING_VERSION)
            .remove(KEY_PREV_PATH)
            .apply();
        mainHandler.post(() -> {
            call.resolve();
            bridge.setServerAssetPath("public");
        });
    }

    private void armWatchdog() {
        cancelWatchdog();
        watchdogRunnable = this::performRollback;
        mainHandler.postDelayed(watchdogRunnable, WATCHDOG_TIMEOUT_MS);
    }

    private void cancelWatchdog() {
        if (watchdogRunnable != null) {
            mainHandler.removeCallbacks(watchdogRunnable);
            watchdogRunnable = null;
        }
    }

    private void performRollback() {
        SharedPreferences otaPrefs = getOtaPrefs();
        String prevPath = otaPrefs.getString(KEY_PREV_PATH, "");
        String confirmed = otaPrefs.getString(KEY_CONFIRMED_VERSION, "");

        otaPrefs.edit()
            .remove(KEY_PENDING_VERSION)
            .putString(KEY_ACTIVE_VERSION, confirmed != null ? confirmed : "")
            .apply();

        if (prevPath != null && !prevPath.isEmpty() && new File(prevPath, "index.html").exists()) {
            getWebViewPrefs().edit().putString(WebView.CAP_SERVER_PATH, prevPath).apply();
            bridge.setServerBasePath(prevPath);
        } else {
            getWebViewPrefs().edit().remove(WebView.CAP_SERVER_PATH).apply();
            otaPrefs.edit().remove(KEY_ACTIVE_VERSION).apply();
            bridge.setServerAssetPath("public");
        }
    }

    private void cleanupOldBundles(String keepVersion) {
        final String safeKeep = keepVersion.replaceAll("[^a-zA-Z0-9._-]", "_");
        executor.execute(() -> {
            File otaRoot = new File(getContext().getFilesDir(), "ota_bundles");
            File[] children = otaRoot.listFiles();
            if (children == null) return;
            for (File child : children) {
                if (!child.getName().equals(safeKeep)) {
                    deleteRecursive(child);
                }
            }
        });
    }

    private static void downloadFile(String urlStr, File dest) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(12000);
        conn.setReadTimeout(20000);
        conn.setRequestProperty("Cache-Control", "no-cache");
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            throw new IOException("HTTP " + code);
        }
        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) != -1) {
                out.write(buf, 0, len);
            }
        } finally {
            conn.disconnect();
        }
    }

    private static String computeSha256(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) != -1) {
                md.update(buf, 0, len);
            }
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private static void unzipSafely(File zipFile, File targetDir) throws IOException {
        String canonicalRoot = targetDir.getCanonicalPath() + File.separator;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            byte[] buf = new byte[8192];
            while ((entry = zis.getNextEntry()) != null) {
                File outFile = new File(targetDir, entry.getName());
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalRoot)) {
                    throw new IOException("Unsafe zip entry: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    if (!outFile.exists() && !outFile.mkdirs()) {
                        throw new IOException("Cannot create dir: " + outFile);
                    }
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists() && !parent.mkdirs()) {
                        throw new IOException("Cannot create parent dir: " + parent);
                    }
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        int len;
                        while ((len = zis.read(buf)) != -1) {
                            fos.write(buf, 0, len);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private static void deleteRecursive(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File c : children) {
                    deleteRecursive(c);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    @Override
    protected void handleOnDestroy() {
        cancelWatchdog();
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
