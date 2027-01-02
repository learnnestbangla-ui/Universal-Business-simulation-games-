package com.officeempire.game;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.app.Activity;

/**
 * Fully offline Android host for the Office Empire game assets bundled in assets/www.
 * The manifest requests no INTERNET permission; all gameplay, rendering and saving is local.
 */
public class MainActivity extends Activity {

    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.rgb(11, 29, 77));
            getWindow().setNavigationBarColor(Color.rgb(11, 29, 77));
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(11, 29, 77));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setLoadsImagesAutomatically(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new Bridge(), "AndroidNative");
        webView.loadUrl("file:///android_asset/www/index.html");
        setContentView(webView);
    }

    public class Bridge {
        @JavascriptInterface
        public void backPressed() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    webView.evaluateJavascript("window.AndroidBack && window.AndroidBack()", null);
                }
            });
        }
        @JavascriptInterface
        public String gameName() { return "Office Empire"; }
        @JavascriptInterface
        public boolean isOffline() { return true; }
    }

    @Override
    public void onBackPressed() {
        webView.evaluateJavascript("window.AndroidBack && window.AndroidBack()", null);
    }

    @Override
    protected void onPause() {
        webView.evaluateJavascript(
                "window.OE && window.OE.game && window.OE.game.save && window.OE.game.save({silent:true})", null);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        webView.destroy();
        super.onDestroy();
    }
}
