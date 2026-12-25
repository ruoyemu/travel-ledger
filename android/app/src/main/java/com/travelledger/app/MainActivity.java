package com.travelledger.app;

import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final long SPLASH_FALLBACK_TIMEOUT_MS = 2200L;
    private static volatile boolean firstPaintReady = false;

    public static void markFirstPaintReady() {
        firstPaintReady = true;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        firstPaintReady = false;
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> !firstPaintReady);
        new Handler(Looper.getMainLooper()).postDelayed(
            () -> firstPaintReady = true,
            SPLASH_FALLBACK_TIMEOUT_MS
        );

        registerPlugin(AppUpdaterPlugin.class);
        OtaBundleStore.StartupDecision ota = OtaBundleStore.resolveStartup(this);
        OtaBundleStore.syncCapacitorServerPath(this, ota.basePath);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(Color.parseColor("#F3EFE7"));
            webView.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT);
        }

        if (ota.basePath != null && getBridge() != null) {
            if (ota.needsWatchdog) {
                OtaBundleStore.armWatchdog(this, ota.bundleVersion, () -> {
                    if (!isFinishing()) {
                        recreate();
                    }
                });
            }
            if (!ota.basePath.equals(getBridge().getServerBasePath())) {
                getBridge().setServerBasePath(ota.basePath);
            }
        }

        // Apply exact status bar & bottom navigation bar insets once on the root container
        // and consume them so the WebView never double-pads the top header bar.
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#F3EFE7"));
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }

        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(true);

        // Route system Back button / gesture to the web app's view & modal history first;
        // only exit the app when already on the main home screen with no modals open.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    finish();
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){ return typeof window.__travelLedgerHandleBack === 'function' ? window.__travelLedgerHandleBack() : false; })()",
                    value -> {
                        if (!"true".equals(value)) {
                            finish();
                        }
                    }
                );
            }
        });
    }
}
