package com.firsatradar.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Fırsat Radarı — WebView kabuğu.
 *
 * Ön yüz (dist/) APK içindeki assets/www klasörüne gömülüdür. Vite çıktısı
 * ES modülleri (type="module" crossorigin) kullandığı için file:// üzerinden
 * yüklenince WebView CORS kuralıyla script'i engeller ve ekran siyah kalır.
 * Bu yüzden içerik, tüm istekleri shouldInterceptRequest ile yerel assets'ten
 * beslenen sanal http://localhost:8123 kaynağından sunulur; "localhost" secure
 * context sayıldığı için modül scriptleri çalışır ve API çağrıları sorunsuz gider.
 *
 * window.Android köprüsü: ayarları (bildirim eşikleri, yenileme aralığı) SharedPreferences'a
 * yazar, arka plan bildirim servisini başlatır/durdurur, bildirim izni ister.
 */
public class MainActivity extends Activity {

    private static final String APP_HOST = "localhost";
    private static final int APP_PORT = 8123;
    private static final String START_URL = "http://" + APP_HOST + ":" + APP_PORT + "/index.html";
    private static final int REQ_NOTIF = 101;

    private WebView webView;
    private FrameLayout rootView;
    private String pendingProductId = null;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        // Android 15+ edge-to-edge: durum çubuğu alanında kök görünümün rengi görünür.
        // Başlangıçta gökyüzünün üst rengi (mavi) verilir; JS tema değişince günceller.
        window.setStatusBarColor(Color.parseColor("#7FBDF8"));
        window.setNavigationBarColor(Color.parseColor("#F7F8FB"));
        applyBarIcons(true, true);

        handleIntent(getIntent());

        FrameLayout root = new FrameLayout(this);
        rootView = root;
        applyRootBackground(Color.parseColor("#7FBDF8"), Color.parseColor("#F3F4F7"));
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets insets) {
                int l, t, r, b;
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets bars = insets.getInsets(
                            android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout());
                    l = bars.left;
                    t = bars.top;
                    r = bars.right;
                    b = bars.bottom;
                } else {
                    l = insets.getSystemWindowInsetLeft();
                    t = insets.getSystemWindowInsetTop();
                    r = insets.getSystemWindowInsetRight();
                    b = insets.getSystemWindowInsetBottom();
                }
                v.setPadding(l, t, r, b);
                return insets;
            }
        });

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#F3F4F7"));

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " FirsatRadarApp/1.0");
        WebView.setWebContentsDebuggingEnabled(false);

        webView.addJavascriptInterface(new Bridge(), "Android");

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equals(uri.getHost()) && uri.getPort() == APP_PORT) {
                    return serveAsset(uri);
                }
                return null;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                deliverPendingProduct();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String url = uri.toString();
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    if (APP_HOST.equals(uri.getHost()) && uri.getPort() == APP_PORT) return false;
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                return false;
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        webView.loadUrl(START_URL);

        requestNotifPermissionIfNeeded();
        // Kullanıcı ayarlardan kapatmadıysa arka plan bildirim servisini başlat
        SharedPreferences prefs = getSharedPreferences("firsat", Context.MODE_PRIVATE);
        if (prefs.getBoolean("notifyEnabled", true)) {
            NotifyService.start(this);
        }
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String pid = intent.getStringExtra("productId");
        if (pid != null && !pid.isEmpty()) pendingProductId = pid;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
        deliverPendingProduct();
    }

    private void deliverPendingProduct() {
        if (pendingProductId == null || webView == null) return;
        String id = pendingProductId.replace("\"", "");
        pendingProductId = null;
        final String js = "window.dispatchEvent(new CustomEvent('firsat:open',{detail:{productId:\"" + id + "\"}}));";
        webView.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (webView != null) webView.evaluateJavascript(js, null);
            }
        }, 900);
    }

    // ---------- bildirim izni ----------

    private void requestNotifPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
            }
        }
        if (Build.VERSION.SDK_INT >= 33) {
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            try {
                if (nm != null && !nm.areNotificationsEnabled()) {
                    // Kullanıcıyı sistem bildirim ayarlarına yönlendirmek için izin diyalogu yeterli
                }
            } catch (Exception ignored) {
            }
        }
    }

    /** JS köprüsü: window.Android.* */
    public class Bridge {
        private SharedPreferences prefs() {
            return getSharedPreferences("firsat", Context.MODE_PRIVATE);
        }

        @JavascriptInterface
        public void savePrefs(String json) {
            try {
                JSONObject o = new JSONObject(json);
                SharedPreferences.Editor e = prefs().edit();
                if (o.has("name")) e.putString("name", o.optString("name"));
                if (o.has("refreshMin")) e.putInt("refreshMin", Math.max(1, o.optInt("refreshMin", 5)));
                if (o.has("notifyEnabled")) e.putBoolean("notifyEnabled", o.optBoolean("notifyEnabled", true));
                if (o.has("minDiscount")) e.putInt("minDiscount", Math.max(0, o.optInt("minDiscount", 15)));
                if (o.has("onlyReal")) e.putBoolean("onlyReal", o.optBoolean("onlyReal", true));
                if (o.has("minDrop")) e.putInt("minDrop", Math.max(0, o.optInt("minDrop", 0)));
                if (o.has("notifySound")) e.putBoolean("notifySound", o.optBoolean("notifySound", true));
                if (o.has("island")) e.putBoolean("island", o.optBoolean("island", true));
                e.apply();
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (prefs().getBoolean("notifyEnabled", true)) NotifyService.start(MainActivity.this);
                        else NotifyService.stop(MainActivity.this);
                    }
                });
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public String getPrefs() {
            SharedPreferences p = prefs();
            JSONObject o = new JSONObject();
            try {
                o.put("name", p.getString("name", "Ceyhan"));
                o.put("refreshMin", p.getInt("refreshMin", 5));
                o.put("notifyEnabled", p.getBoolean("notifyEnabled", true));
                o.put("minDiscount", p.getInt("minDiscount", 15));
                o.put("onlyReal", p.getBoolean("onlyReal", true));
                o.put("minDrop", p.getInt("minDrop", 0));
                o.put("notifySound", p.getBoolean("notifySound", true));
                o.put("island", p.getBoolean("island", true));
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            if (Build.VERSION.SDK_INT >= 33) {
                return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
            }
            return true;
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    requestNotifPermissionIfNeeded();
                }
            });
        }

        @JavascriptInterface
        public void syncService() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (prefs().getBoolean("notifyEnabled", true)) NotifyService.start(MainActivity.this);
                    else NotifyService.stop(MainActivity.this);
                }
            });
        }

        @JavascriptInterface
        public void testNotification() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    NotifyService.postTest(MainActivity.this);
                }
            });
        }

        /** Tema değişince durum çubuğu / gezinme çubuğu renklerini ve ikon açıklığını ayarlar */
        @JavascriptInterface
        public void setSystemBars(final String statusHex, final String navHex, final boolean lightStatus, final boolean lightNav) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Window w = getWindow();
                        w.setStatusBarColor(Color.parseColor(statusHex));
                        w.setNavigationBarColor(Color.parseColor(navHex));
                        applyRootBackground(Color.parseColor(statusHex), Color.parseColor(navHex));
                        applyBarIcons(lightStatus, lightNav);
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "1.0.0";
            }
        }
    }

    /**
     * Kök görünümün zemini: üstteki sistem çubuğu (ön kamera/çentik) bölgesi gökyüzünün üst rengi,
     * alt kısım sayfa zemini. Böylece Android 15 edge-to-edge'de üstte beyaz kesik kalmaz.
     */
    private void applyRootBackground(int statusColor, int navColor) {
        if (rootView == null) return;
        try {
            rootView.setBackground(new TopBandDrawable(statusColor, navColor));
        } catch (Exception e) {
            rootView.setBackgroundColor(navColor);
        }
    }

    /** Üstte ince bir şerit (sistem çubuğu / çentik bölgesi) bir renk, gerisi başka renk olan zemin */
    private static final class TopBandDrawable extends android.graphics.drawable.Drawable {
        private final int top;
        private final int rest;
        private final android.graphics.Paint paint = new android.graphics.Paint();

        TopBandDrawable(int top, int rest) {
            this.top = top;
            this.rest = rest;
        }

        @Override
        public void draw(android.graphics.Canvas canvas) {
            android.graphics.Rect b = getBounds();
            float h = Math.max(b.height(), 1);
            float band = Math.min(h, Math.max(64f * b.width() / 1080f, b.height() * 0.09f));
            paint.setColor(rest);
            canvas.drawRect(b.left, b.top, b.right, b.bottom, paint);
            paint.setColor(top);
            canvas.drawRect(b.left, b.top, b.right, b.top + band, paint);
        }

        @Override
        public void setAlpha(int alpha) {
            paint.setAlpha(alpha);
        }

        @Override
        public void setColorFilter(android.graphics.ColorFilter colorFilter) {
            paint.setColorFilter(colorFilter);
        }

        @Override
        @SuppressWarnings("deprecation")
        public int getOpacity() {
            return android.graphics.PixelFormat.OPAQUE;
        }
    }

    /** Açık renkli çubuklarda koyu ikonlar (API 23+ durum, API 26+ gezinme çubuğu) */
    private void applyBarIcons(boolean lightStatus, boolean lightNav) {
        try {
            Window w = getWindow();
            View decor = w.getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (Build.VERSION.SDK_INT >= 23) {
                if (lightStatus) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                else flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            }
            if (Build.VERSION.SDK_INT >= 26) {
                if (lightNav) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                else flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            decor.setSystemUiVisibility(flags);
        } catch (Exception ignored) {
        }
    }

    // ---------- assets sunumu ----------

    private WebResourceResponse serveAsset(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.equals("/")) path = "/index.html";
        if (path.contains("..")) return notFound();
        String assetPath = "www" + path;
        try {
            InputStream stream = getAssets().open(assetPath);
            String mime = mimeOf(assetPath);
            String encoding = (mime.startsWith("text/") || mime.equals("application/javascript") || mime.equals("application/json") || mime.equals("image/svg+xml"))
                    ? "utf-8" : null;
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime, encoding, 200, "OK", headers, stream);
        } catch (IOException e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        Map<String, String> headers = new HashMap<>();
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                new ByteArrayInputStream("Not found".getBytes()));
    }

    private static String mimeOf(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".gif")) return "image/gif";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    /**
     * Geri tuşu: önce sayfadaki JS'e sorulur (detay → ana sayfa, sekme → Fırsatlar).
     * "exit" yanıtı gelirse uygulamadan çıkmadan önce onay sorulur.
     */
    @Override
    public void onBackPressed() {
        if (webView == null) {
            confirmExit();
            return;
        }
        webView.evaluateJavascript(
                "(window.firsatHandleBack && window.firsatHandleBack()) || 'exit'",
                new android.webkit.ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        String v = value == null ? "" : value.replace("\"", "");
                        if ("handled".equals(v)) return;
                        confirmExit();
                    }
                });
    }

    private void confirmExit() {
        if (isFinishing()) return;
        try {
            new android.app.AlertDialog.Builder(MainActivity.this, android.R.style.Theme_Material_Light_Dialog_Alert)
                    .setTitle("Fırsat Radarı")
                    .setMessage("Uygulamadan çıkmak istiyor musun?")
                    .setPositiveButton("Çık", new android.content.DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(android.content.DialogInterface dialog, int which) {
                            finishAffinity();
                        }
                    })
                    .setNegativeButton("Kal", null)
                    .show();
        } catch (Exception e) {
            finish();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
