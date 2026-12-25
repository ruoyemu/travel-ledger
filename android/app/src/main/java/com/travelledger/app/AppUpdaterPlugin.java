package com.travelledger.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int MAX_REDIRECTS = 6;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile String lastDownloadedApkPath;

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        Context ctx = getContext();
        String activeOta = OtaBundleStore.getActiveBundleVersion(ctx);
        String nativeVer = OtaBundleStore.getNativeVersionName(ctx);
        long nativeCode = OtaBundleStore.getNativeVersionCode(ctx);
        Set<String> failed = OtaBundleStore.getFailedVersions(ctx);

        JSArray failedArr = new JSArray();
        for (String v : failed) {
            failedArr.put(v);
        }

        JSObject ret = new JSObject();
        ret.put("nativeVersionName", nativeVer);
        ret.put("nativeVersionCode", nativeCode);
        ret.put("activeBundleVersion", activeOta != null ? activeOta : nativeVer);
        ret.put("isUsingOta", activeOta != null);
        ret.put("failedVersions", failedArr);
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyAppReady(PluginCall call) {
        MainActivity.markFirstPaintReady();
        OtaBundleStore.confirmAppReady(getContext());
        JSObject ret = new JSObject();
        ret.put("confirmed", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndApplyWebBundle(PluginCall call) {
        String version = call.getString("version", "").trim();
        String url = call.getString("url", "").trim();
        String fallbackUrl = call.getString("fallbackUrl", "").trim();
        String expectedSha256 = call.getString("sha256", "").trim().toLowerCase(Locale.US);

        if (version.isEmpty() || (url.isEmpty() && fallbackUrl.isEmpty())) {
            call.reject("Missing version or download URL");
            return;
        }

        executor.execute(() -> {
            Context ctx = getContext();
            String safeVer = version.replaceAll("[^A-Za-z0-9._-]", "_");
            File zipFile = new File(OtaBundleStore.getUpdatesCacheDir(ctx), "web-bundle-" + safeVer + ".zip");
            File targetDir = new File(OtaBundleStore.getOtaRootDir(ctx), safeVer);

            try {
                downloadWithFallback("web", url, fallbackUrl, zipFile);
                verifyChecksumIfProvided(zipFile, expectedSha256);

                emitProgress("web", 100, zipFile.length(), zipFile.length(), "extracting");
                OtaBundleStore.extractZipSafely(zipFile, targetDir);
                OtaBundleStore.stagePendingBundle(ctx, version, targetDir);
                //noinspection ResultOfMethodCallIgnored
                zipFile.delete();

                JSObject ret = new JSObject();
                ret.put("readyToReload", true);
                ret.put("version", version);
                call.resolve(ret);
            } catch (Exception e) {
                OtaBundleStore.deleteRecursively(zipFile);
                OtaBundleStore.deleteRecursively(targetDir);
                call.reject(e.getMessage() != null ? e.getMessage() : "Web bundle update failed");
            }
        });
    }

    @PluginMethod
    public void reloadToPendingBundle(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        OtaBundleStore.StartupDecision decision = OtaBundleStore.activatePendingNow(getContext());
        if (decision == null || decision.basePath == null) {
            call.reject("No pending web bundle found");
            return;
        }

        activity.runOnUiThread(() -> {
            OtaBundleStore.syncCapacitorServerPath(getContext(), decision.basePath);
            OtaBundleStore.armWatchdog(getContext(), decision.bundleVersion, () -> {
                if (getActivity() != null && !getActivity().isFinishing()) {
                    getActivity().recreate();
                }
            });
            getBridge().setServerBasePath(decision.basePath);
            JSObject ret = new JSObject();
            ret.put("reloaded", true);
            ret.put("version", decision.bundleVersion);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String version = call.getString("version", "").trim();
        String url = call.getString("url", "").trim();
        String fallbackUrl = call.getString("fallbackUrl", "").trim();
        String expectedSha256 = call.getString("sha256", "").trim().toLowerCase(Locale.US);
        String fileName = call.getString("fileName", "").trim();

        if (version.isEmpty() || (url.isEmpty() && fallbackUrl.isEmpty())) {
            call.reject("Missing version or APK download URL");
            return;
        }

        String safeName = !fileName.isEmpty()
            ? fileName.replaceAll("[^A-Za-z0-9._-]", "_")
            : "TravelLedger-IS-" + version.replaceAll("[^A-Za-z0-9._-]", "_") + ".apk";
        if (!safeName.endsWith(".apk")) {
            safeName = safeName + ".apk";
        }
        final String finalName = safeName;

        executor.execute(() -> {
            Context ctx = getContext();
            File updatesDir = OtaBundleStore.getUpdatesCacheDir(ctx);
            cleanOldApks(updatesDir);
            File apkFile = new File(updatesDir, finalName);

            try {
                downloadWithFallback("apk", url, fallbackUrl, apkFile);
                verifyChecksumIfProvided(apkFile, expectedSha256);
                lastDownloadedApkPath = apkFile.getAbsolutePath();
                launchApkInstaller(apkFile, call);
            } catch (Exception e) {
                OtaBundleStore.deleteRecursively(apkFile);
                call.reject(e.getMessage() != null ? e.getMessage() : "APK download failed");
            }
        });
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        String path = call.getString("filePath", lastDownloadedApkPath);
        if (path == null || path.trim().isEmpty()) {
            call.reject("No downloaded APK available");
            return;
        }
        File apkFile = new File(path);
        if (!apkFile.isFile()) {
            call.reject("Downloaded APK file no longer exists");
            return;
        }
        launchApkInstaller(apkFile, call);
    }

    @PluginMethod
    public void resetToBuiltinBundle(PluginCall call) {
        Activity activity = getActivity();
        OtaBundleStore.clearAllOta(getContext());
        if (activity != null) {
            activity.runOnUiThread(activity::recreate);
        }
        JSObject ret = new JSObject();
        ret.put("reset", true);
        call.resolve(ret);
    }

    private void launchApkInstaller(File apkFile, PluginCall call) {
        Activity activity = getActivity();
        Context ctx = getContext();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !ctx.getPackageManager().canRequestPackageInstalls()) {
                    Intent settingsIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                    );
                    settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(settingsIntent);

                    JSObject ret = new JSObject();
                    ret.put("status", "needs_permission");
                    ret.put("filePath", apkFile.getAbsolutePath());
                    call.resolve(ret);
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("status", "installing");
                ret.put("filePath", apkFile.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Unable to launch system installer");
            }
        });
    }

    private void downloadWithFallback(String kind, String primaryUrl, String fallbackUrl, File dest) throws IOException {
        IOException primaryErr = null;
        if (primaryUrl != null && !primaryUrl.isEmpty()) {
            try {
                downloadFile(kind, primaryUrl, dest);
                return;
            } catch (IOException e) {
                primaryErr = e;
            }
        }
        if (fallbackUrl != null && !fallbackUrl.isEmpty() && !fallbackUrl.equals(primaryUrl)) {
            downloadFile(kind, fallbackUrl, dest);
            return;
        }
        throw primaryErr != null ? primaryErr : new IOException("No valid download URL");
    }

    private void downloadFile(String kind, String urlStr, File dest) throws IOException {
        HttpURLConnection conn = openWithRedirects(urlStr, 0);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("HTTP " + code + " while downloading update");
            }
            long total = conn.getContentLengthLong();
            long loaded = 0L;
            long lastEmit = 0L;

            emitProgress(kind, 0, 0L, Math.max(total, 0L), "downloading");

            File tmpFile = new File(dest.getParentFile(), dest.getName() + ".part");
            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 FileOutputStream out = new FileOutputStream(tmpFile)) {
                byte[] buf = new byte[16_384];
                int read;
                while ((read = in.read(buf)) != -1) {
                    out.write(buf, 0, read);
                    loaded += read;
                    long now = System.currentTimeMillis();
                    if (now - lastEmit >= 120L) {
                        int pct = total > 0 ? (int) Math.min(99L, (loaded * 100L) / total) : -1;
                        emitProgress(kind, pct, loaded, Math.max(total, 0L), "downloading");
                        lastEmit = now;
                    }
                }
                out.flush();
            } catch (IOException e) {
                OtaBundleStore.deleteRecursively(tmpFile);
                throw e;
            }

            if (dest.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dest.delete();
            }
            if (!tmpFile.renameTo(dest)) {
                OtaBundleStore.deleteRecursively(tmpFile);
                throw new IOException("Failed to finalize downloaded file");
            }
            emitProgress(kind, 100, loaded, total > 0 ? total : loaded, "verifying");
        } finally {
            conn.disconnect();
        }
    }

    private HttpURLConnection openWithRedirects(String urlStr, int depth) throws IOException {
        if (depth > MAX_REDIRECTS) {
            throw new IOException("Too many redirects");
        }
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
        conn.setReadTimeout(READ_TIMEOUT_MS);
        conn.setRequestProperty("User-Agent", "TravelLedger-Android/2.4");
        int code = conn.getResponseCode();
        if (code == HttpURLConnection.HTTP_MOVED_PERM
            || code == HttpURLConnection.HTTP_MOVED_TEMP
            || code == HttpURLConnection.HTTP_SEE_OTHER
            || code == 307
            || code == 308) {
            String location = conn.getHeaderField("Location");
            conn.disconnect();
            if (location == null || location.isEmpty()) {
                throw new IOException("Redirect without Location header");
            }
            URL nextUrl = new URL(new URL(urlStr), location);
            return openWithRedirects(nextUrl.toString(), depth + 1);
        }
        return conn;
    }

    private void verifyChecksumIfProvided(File file, String expectedSha256) throws IOException {
        if (expectedSha256 == null || expectedSha256.isEmpty()) return;
        String actual = OtaBundleStore.sha256File(file);
        if (!actual.equalsIgnoreCase(expectedSha256)) {
            throw new IOException("安装包校验失败（SHA-256 不匹配），请重试");
        }
    }

    private void cleanOldApks(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.getName().endsWith(".apk") || f.getName().endsWith(".part")) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private void emitProgress(String kind, int percent, long loaded, long total, String stage) {
        JSObject data = new JSObject();
        data.put("kind", kind);
        data.put("percent", percent);
        data.put("loaded", loaded);
        data.put("total", total);
        data.put("stage", stage);
        notifyListeners("downloadProgress", data);
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
