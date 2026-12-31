package app.scholaxys.mobile;

import android.Manifest;
import android.app.AlertDialog;
import android.widget.FrameLayout;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.view.ViewGroup;
import androidx.core.view.WindowCompat;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.util.Collections;

/** Only the packaged UI can run in this WebView. The live origin supplies JSON only. */
public final class MainActivity extends ComponentActivity {
    private static final String HOST = "campusos-sable.vercel.app";
    private static final String ORIGIN = "https://" + HOST;
    private static final String START = ORIGIN + "/mobile/index.html";
    private WebView web;
    private GeolocationPermissions.Callback pending;
    private String askingOrigin;
    private final ActivityResultLauncher<String[]> location = registerForActivityResult(
        new ActivityResultContracts.RequestMultiplePermissions(), grants -> {
            if (pending != null) {
                pending.invoke(askingOrigin, granted(Manifest.permission.ACCESS_COARSE_LOCATION), false);
                pending = null;
            }
        });

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private static boolean trusted(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority());
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        // Android's ranchu emulator can repeat a stale WebView tile below the login form.
        // Hardware acceleration stays enabled on phones and tablets.
        if ("ranchu".equals(android.os.Build.HARDWARE)) {
            web.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE, null);
        }
        web.setBackgroundColor(Color.WHITE);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " ScholaxysAndroid/1");
        CookieManager.getInstance().setAcceptCookie(false);
        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/mobile/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail details) {
                if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                web = null;
                pending = null;
                if (!isFinishing()) recreate();
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (trusted(uri)) {
                    if (!request.isForMainFrame() && uri.getPath().startsWith("/api/")) return null;
                    if (!request.isForMainFrame() || START.equals(uri.buildUpon().fragment(null).build().toString())) {
                        WebResourceResponse local = assets.shouldInterceptRequest(uri);
                        if (local != null && local.getData() != null) return local;
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (START.equals(uri.buildUpon().fragment(null).build().toString())) return false;
                if (request.hasGesture() && "https".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, "No browser is available.", Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (!trusted(Uri.parse(origin)) || pending != null) {
                    cb.invoke(origin, false, false);
                } else if (granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                    cb.invoke(origin, true, false);
                } else {
                    pending = cb;
                    askingOrigin = origin;
                    new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Allow staff location checks?")
                        .setMessage("Scholaxys sends your location to the school when you check in at a restricted campus or start sharing a bus route. Check-in coordinates are discarded after verification. During bus sharing, linked families can see the latest position. Stop sharing before leaving the bus.")
                        .setPositiveButton("Continue", (dialog, which) -> {
                            if (pending != null) location.launch(new String[]{
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION});
                        })
                        .setNegativeButton("Cancel", (dialog, which) -> declineLocation())
                        .setOnCancelListener(dialog -> declineLocation())
                        .show();
                }
            }
            @Override public void onGeolocationPermissionsHidePrompt() { pending = null; }
        });
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.WHITE);
        frame.addView(web);
        ViewCompat.setOnApplyWindowInsetsListener(frame, (v, windowInsets) -> {
            androidx.core.graphics.Insets insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime());
            v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                web.evaluateJavascript("window.scholaxysBack?.() === true", handled -> {
                    if (!"true".equals(handled)) finish();
                });
            }
        });
        setContentView(frame);
        WindowCompat.getInsetsController(getWindow(), frame).setAppearanceLightNavigationBars(true);
        web.loadUrl(START);
    }

    private void declineLocation() {
        if (pending != null) pending.invoke(askingOrigin, false, false);
        pending = null;
    }

    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() {
        pending = null;
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
