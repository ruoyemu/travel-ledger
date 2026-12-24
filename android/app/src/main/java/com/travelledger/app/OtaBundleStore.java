package com.travelledger.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public final class OtaBundleStore {
    private static final String PREFS_NAME = "travel_ledger_ota_prefs";
    private static final String KEY_NATIVE_VERSION_CODE = "native_version_code";
    private static final String KEY_ACTIVE_VERSION = "active_version";
    private static final String KEY_ACTIVE_PATH = "active_path";
    private static final String KEY_PREVIOUS_VERSION = "previous_version";
    private static final String KEY_PREVIOUS_PATH = "previous_path";
    private static final String KEY_PENDING_VERSION = "pending_version";
    private static final String KEY_PENDING_PATH = "pending_path";
    private static final String KEY_BOOT_TESTING_VERSION = "boot_testing_version";
    private static final String KEY_FAILED_VERSIONS = "failed_versions";

    public static final long WATCHDOG_TIMEOUT_MS = 8_000L;

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static Runnable activeWatchdog;

    private OtaBundleStore() {}

    public static final class StartupDecision {
        public final String basePath;
        public final String bundleVersion;
        public final boolean needsWatchdog;
        public final boolean rolledBack;

        StartupDecision(String basePath, String bundleVersion, boolean needsWatchdog, boolean rolledBack) {
            this.basePath = basePath;
            this.bundleVersion = bundleVersion;
            this.needsWatchdog = needsWatchdog;
            this.rolledBack = rolledBack;
        }
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static long getNativeVersionCode(Context ctx) {
        try {
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return info.getLongVersionCode();
            }
            //noinspection deprecation
            return info.versionCode;
        } catch (Exception e) {
            return 0L;
        }
    }

    public static String getNativeVersionName(Context ctx) {
        try {
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return info.versionName != null ? info.versionName : "2.4.0";
        } catch (Exception e) {
            return "2.4.0";
        }
    }

    public static File getOtaRootDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "ota");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    public static File getUpdatesCacheDir(Context ctx) {
        File dir = new File(ctx.getCacheDir(), "updates");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    public static boolean isValidBundleDir(String path) {
        if (path == null || path.trim().isEmpty()) return false;
        File dir = new File(path);
        File indexHtml = new File(dir, "index.html");
        return dir.isDirectory() && indexHtml.isFile() && indexHtml.length() > 0;
    }

    public static Set<String> getFailedVersions(Context ctx) {
        String raw = prefs(ctx).getString(KEY_FAILED_VERSIONS, "");
        Set<String> set = new HashSet<>();
        if (raw != null && !raw.trim().isEmpty()) {
            for (String item : raw.split(",")) {
                String trimmed = item.trim();
                if (!trimmed.isEmpty()) set.add(trimmed);
            }
        }
        return set;
    }

    private static void addFailedVersion(Context ctx, String version) {
        if (version == null || version.trim().isEmpty()) return;
        Set<String> set = getFailedVersions(ctx);
        set.add(version.trim());
        String joined = String.join(",", set);
        prefs(ctx).edit().putString(KEY_FAILED_VERSIONS, joined).apply();
    }

    public static StartupDecision resolveStartup(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        long currentNativeCode = getNativeVersionCode(ctx);
        long storedNativeCode = sp.getLong(KEY_NATIVE_VERSION_CODE, -1L);

        // Native APK was upgraded or freshly installed -> wipe older OTA bundles and boot built-in assets.
        if (storedNativeCode != currentNativeCode) {
            clearAllOta(ctx);
            sp.edit().putLong(KEY_NATIVE_VERSION_CODE, currentNativeCode).apply();
            return new StartupDecision(null, getNativeVersionName(ctx), false, false);
        }

        boolean rolledBack = false;
        String testingVersion = sp.getString(KEY_BOOT_TESTING_VERSION, null);
        if (testingVersion != null && !testingVersion.isEmpty()) {
            // Previous launch did not confirm readiness before crashing / being killed -> roll back!
            rollbackFromTesting(ctx, testingVersion);
            rolledBack = true;
        }

        String pendingPath = sp.getString(KEY_PENDING_PATH, null);
        String pendingVersion = sp.getString(KEY_PENDING_VERSION, null);
        if (pendingVersion != null && isValidBundleDir(pendingPath) && !getFailedVersions(ctx).contains(pendingVersion)) {
            promotePendingToTesting(ctx, pendingVersion, pendingPath);
            return new StartupDecision(pendingPath, pendingVersion, true, rolledBack);
        }

        String activePath = sp.getString(KEY_ACTIVE_PATH, null);
        String activeVersion = sp.getString(KEY_ACTIVE_VERSION, null);
        if (activeVersion != null && isValidBundleDir(activePath)) {
            return new StartupDecision(activePath, activeVersion, false, rolledBack);
        }

        return new StartupDecision(null, getNativeVersionName(ctx), false, rolledBack);
    }

    public static StartupDecision activatePendingNow(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        String pendingPath = sp.getString(KEY_PENDING_PATH, null);
        String pendingVersion = sp.getString(KEY_PENDING_VERSION, null);
        if (pendingVersion == null || !isValidBundleDir(pendingPath)) {
            return null;
        }
        promotePendingToTesting(ctx, pendingVersion, pendingPath);
        return new StartupDecision(pendingPath, pendingVersion, true, false);
    }

    private static void promotePendingToTesting(Context ctx, String pendingVersion, String pendingPath) {
        SharedPreferences sp = prefs(ctx);
        String currentActiveVer = sp.getString(KEY_ACTIVE_VERSION, null);
        String currentActivePath = sp.getString(KEY_ACTIVE_PATH, null);
        SharedPreferences.Editor editor = sp.edit();
        if (currentActiveVer != null && !currentActiveVer.equals(pendingVersion) && isValidBundleDir(currentActivePath)) {
            editor.putString(KEY_PREVIOUS_VERSION, currentActiveVer);
            editor.putString(KEY_PREVIOUS_PATH, currentActivePath);
        }
        editor.putString(KEY_ACTIVE_VERSION, pendingVersion);
        editor.putString(KEY_ACTIVE_PATH, pendingPath);
        editor.putString(KEY_BOOT_TESTING_VERSION, pendingVersion);
        editor.remove(KEY_PENDING_VERSION);
        editor.remove(KEY_PENDING_PATH);
        editor.apply();
    }

    public static String rollbackFromTesting(Context ctx, String failedVersion) {
        SharedPreferences sp = prefs(ctx);
        String badPath = sp.getString(KEY_ACTIVE_PATH, null);
        addFailedVersion(ctx, failedVersion);

        String prevVer = sp.getString(KEY_PREVIOUS_VERSION, null);
        String prevPath = sp.getString(KEY_PREVIOUS_PATH, null);

        SharedPreferences.Editor editor = sp.edit();
        editor.remove(KEY_BOOT_TESTING_VERSION);
        editor.remove(KEY_PENDING_VERSION);
        editor.remove(KEY_PENDING_PATH);

        String fallbackBasePath = null;
        if (prevVer != null && isValidBundleDir(prevPath) && !prevVer.equals(failedVersion)) {
            editor.putString(KEY_ACTIVE_VERSION, prevVer);
            editor.putString(KEY_ACTIVE_PATH, prevPath);
            fallbackBasePath = prevPath;
        } else {
            editor.remove(KEY_ACTIVE_VERSION);
            editor.remove(KEY_ACTIVE_PATH);
        }
        editor.remove(KEY_PREVIOUS_VERSION);
        editor.remove(KEY_PREVIOUS_PATH);
        editor.apply();

        if (badPath != null && !badPath.equals(fallbackBasePath)) {
            deleteRecursively(new File(badPath));
        }
        syncCapacitorServerPath(ctx, fallbackBasePath);
        return fallbackBasePath;
    }

    public static void armWatchdog(Context ctx, String version, Runnable onRollbackUi) {
        cancelWatchdog();
        activeWatchdog = () -> {
            SharedPreferences sp = prefs(ctx);
            String stillTesting = sp.getString(KEY_BOOT_TESTING_VERSION, null);
            if (stillTesting != null && stillTesting.equals(version)) {
                rollbackFromTesting(ctx, version);
                if (onRollbackUi != null) {
                    onRollbackUi.run();
                }
            }
        };
        MAIN_HANDLER.postDelayed(activeWatchdog, WATCHDOG_TIMEOUT_MS);
    }

    public static void cancelWatchdog() {
        if (activeWatchdog != null) {
            MAIN_HANDLER.removeCallbacks(activeWatchdog);
            activeWatchdog = null;
        }
    }

    public static void confirmAppReady(Context ctx) {
        cancelWatchdog();
        SharedPreferences sp = prefs(ctx);
        String testing = sp.getString(KEY_BOOT_TESTING_VERSION, null);
        if (testing != null && !testing.isEmpty()) {
            sp.edit().remove(KEY_BOOT_TESTING_VERSION).apply();
            pruneUnusedBundles(ctx);
        }
    }

    public static void stagePendingBundle(Context ctx, String version, File bundleDir) {
        SharedPreferences sp = prefs(ctx);
        // Remove version from failed list if user explicitly retries downloading it
        Set<String> failed = getFailedVersions(ctx);
        failed.remove(version);
        sp.edit()
            .putString(KEY_PENDING_VERSION, version)
            .putString(KEY_PENDING_PATH, bundleDir.getAbsolutePath())
            .putString(KEY_FAILED_VERSIONS, String.join(",", failed))
            .apply();
    }

    public static String getActiveBundleVersion(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        String activePath = sp.getString(KEY_ACTIVE_PATH, null);
        String activeVer = sp.getString(KEY_ACTIVE_VERSION, null);
        if (activeVer != null && isValidBundleDir(activePath)) {
            return activeVer;
        }
        return null;
    }

    public static void syncCapacitorServerPath(Context ctx, String basePath) {
        SharedPreferences capPrefs = ctx.getApplicationContext().getSharedPreferences(
            com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME,
            Context.MODE_PRIVATE
        );
        if (basePath != null && !basePath.trim().isEmpty() && isValidBundleDir(basePath)) {
            capPrefs.edit().putString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, basePath).apply();
        } else {
            capPrefs.edit().remove(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH).apply();
        }
    }

    public static void clearAllOta(Context ctx) {
        cancelWatchdog();
        prefs(ctx).edit()
            .remove(KEY_ACTIVE_VERSION)
            .remove(KEY_ACTIVE_PATH)
            .remove(KEY_PREVIOUS_VERSION)
            .remove(KEY_PREVIOUS_PATH)
            .remove(KEY_PENDING_VERSION)
            .remove(KEY_PENDING_PATH)
            .remove(KEY_BOOT_TESTING_VERSION)
            .remove(KEY_FAILED_VERSIONS)
            .apply();
        syncCapacitorServerPath(ctx, null);
        deleteRecursively(getOtaRootDir(ctx));
    }

    private static void pruneUnusedBundles(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        Set<String> keep = new HashSet<>(Arrays.asList(
            sp.getString(KEY_ACTIVE_PATH, ""),
            sp.getString(KEY_PREVIOUS_PATH, ""),
            sp.getString(KEY_PENDING_PATH, "")
        ));
        File root = getOtaRootDir(ctx);
        File[] children = root.listFiles();
        if (children == null) return;
        for (File child : children) {
            if (!keep.contains(child.getAbsolutePath())) {
                deleteRecursively(child);
            }
        }
    }

    public static void extractZipSafely(File zipFile, File destDir) throws IOException {
        if (destDir.exists()) {
            deleteRecursively(destDir);
        }
        if (!destDir.mkdirs()) {
            throw new IOException("Cannot create OTA target directory");
        }
        String canonicalRoot = destDir.getCanonicalPath() + File.separator;
        byte[] buffer = new byte[8192];
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                File outFile = new File(destDir, entry.getName());
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalRoot)) {
                    throw new IOException("Unsafe zip entry blocked: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    if (!outFile.exists() && !outFile.mkdirs()) {
                        throw new IOException("Cannot create directory: " + entry.getName());
                    }
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists() && !parent.mkdirs()) {
                        throw new IOException("Cannot create parent dir for: " + entry.getName());
                    }
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        int len;
                        while ((len = zis.read(buffer)) > 0) {
                            fos.write(buffer, 0, len);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
        if (!isValidBundleDir(destDir.getAbsolutePath())) {
            deleteRecursively(destDir);
            throw new IOException("Extracted web bundle is missing index.html");
        }
    }

    public static String sha256File(File file) throws IOException {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[8192];
            try (FileInputStream fis = new FileInputStream(file)) {
                int read;
                while ((read = fis.read(buffer)) > 0) {
                    digest.update(buffer, 0, read);
                }
            }
            byte[] hash = digest.digest();
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                sb.append(String.format(Locale.US, "%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IOException("SHA-256 computation failed", e);
        }
    }

    public static void deleteRecursively(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] files = target.listFiles();
            if (files != null) {
                for (File f : files) {
                    deleteRecursively(f);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        target.delete();
    }
}
