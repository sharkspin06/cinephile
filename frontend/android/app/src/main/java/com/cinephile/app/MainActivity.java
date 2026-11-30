package com.cinephile.app;

import android.os.Bundle;
import android.webkit.WebSettings;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Sets the app's no-title-bar theme and builds the window, so it must run before EdgeToEdge:
        // touching the window earlier builds it with the launch theme, which shows a "Cinephile" title bar
        super.onCreate(savedInstanceState);
        // Full screen: the app draws behind the status bar and the camera cutout on every Android version
        EdgeToEdge.enable(this);

        WebSettings settings = getBridge().getWebView().getSettings();
        // Ignore the phone's font-size setting: the app's text sizes are already tuned for phones,
        // and a large system font made every screen overflow
        settings.setTextZoom(100);
        // Honour the page's viewport tag, which renders the app slightly smaller (see layout.tsx)
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
    }
}
