package com.suprah.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.Window;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int SUPRAH_DARK = Color.parseColor("#0A0E17");

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.setStatusBarColor(SUPRAH_DARK);
        window.setNavigationBarColor(SUPRAH_DARK);
        window.getDecorView().setBackgroundColor(SUPRAH_DARK);
        WindowCompat.getInsetsController(window, window.getDecorView())
            .setAppearanceLightStatusBars(false);
        WindowCompat.getInsetsController(window, window.getDecorView())
            .setAppearanceLightNavigationBars(false);
    }
}
