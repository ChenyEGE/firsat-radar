package com.firsatradar.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Fırsat Radarı — arka plan bildirim servisi.
 * Uygulama kapalıyken Ayarlar'daki aralıkla (dk) GitHub Pages'teki live.json + state.json'ı
 * yoklar; kullanıcının belirlediği eşikleri (min indirim %, sadece gerçek fırsat, min TL düşüş)
 * geçen yeni düşüşler için telefon bildirimi gönderir.
 */
public class NotifyService extends Service {

    // Veri kaynakları: önce raw.githubusercontent.com (anında güncel), olmazsa GitHub Pages
    // Önce GitHub Pages (taze), yedek raw.githubusercontent (CDN'de 5 dk önbelleklenebilir)
    private static final String[] BASES = {
            "https://chenyege.github.io/firsat-radar",
            "https://raw.githubusercontent.com/ChenyEGE/firsat-radar/gh-pages"
    };
    private static final String LIVE_FILE = "/live.json";
    private static final String STATE_FILE = "/state.json";
    private static final String CHANNEL_DEALS_SOUND = "firsat_deals_sound_v2";
    private static final String CHANNEL_DEALS_SILENT = "firsat_deals_silent_v2";
    private static final String CHANNEL_SERVICE = "firsat_service";
    private static final int ONGOING_ID = 1001;

    private Handler handler;
    private Runnable loop;
    private boolean busy = false;
    private long lastStateFetch = 0;
    private String stateCache = null;

    public static void start(Context ctx) {
        Intent i = new Intent(ctx, NotifyService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
        }
    }

    public static void stop(Context ctx) {
        try {
            ctx.stopService(new Intent(ctx, NotifyService.class));
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannels(this);
        handler = new Handler(Looper.getMainLooper());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            Notification n = ongoingNotification(this);
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(ONGOING_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else if (Build.VERSION.SDK_INT >= 29) {
                startForeground(ONGOING_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(ONGOING_ID, n);
            }
        } catch (Exception ignored) {
        }
        if (loop == null) {
            loop = new Runnable() {
                @Override
                public void run() {
                    checkOnce();
                    long delay = Math.max(2, getPrefs(NotifyService.this).getInt("refreshMin", 5)) * 60_000L;
                    handler.postDelayed(this, delay);
                }
            };
            handler.postDelayed(loop, 4000);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (handler != null && loop != null) handler.removeCallbacks(loop);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static SharedPreferences getPrefs(Context ctx) {
        return ctx.getSharedPreferences("firsat", Context.MODE_PRIVATE);
    }

    // ---------- kanallar ----------

    private static void createChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        // Eski sessiz kanalı kaldır (ses tercihi artık iki ayrı kanalla yönetiliyor)
        try {
            nm.deleteNotificationChannel("firsat_deals");
        } catch (Exception ignored) {
        }

        // Sesli kanal: uygulamaya özel "Fırsat" bildirim sesi (res/raw/firsat_notify.ogg)
        NotificationChannel sound = new NotificationChannel(CHANNEL_DEALS_SOUND, "Fırsat bildirimleri (sesli)", NotificationManager.IMPORTANCE_HIGH);
        sound.setDescription("Yeni fiyat düşüşleri — özel Fırsat bildirim sesiyle");
        sound.enableVibration(true);
        sound.setShowBadge(true);
        try {
            android.net.Uri soundUri = android.net.Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.firsat_notify);
            android.media.AudioAttributes attrs = new android.media.AudioAttributes.Builder()
                    .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION_EVENT)
                    .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            sound.setSound(soundUri, attrs);
        } catch (Exception ignored) {
        }
        nm.createNotificationChannel(sound);

        // Sessiz kanal: yalnızca titreşim + görsel bildirim
        NotificationChannel silent = new NotificationChannel(CHANNEL_DEALS_SILENT, "Fırsat bildirimleri (sessiz)", NotificationManager.IMPORTANCE_HIGH);
        silent.setDescription("Yeni fiyat düşüşleri — ses çalmaz");
        silent.setSound(null, null);
        silent.enableVibration(true);
        silent.setShowBadge(true);
        nm.createNotificationChannel(silent);

        NotificationChannel svc = new NotificationChannel(CHANNEL_SERVICE, "Arka plan takibi", NotificationManager.IMPORTANCE_LOW);
        svc.setDescription("Uygulama kapalıyken fiyat kontrolü");
        svc.setShowBadge(false);
        nm.createNotificationChannel(svc);
    }

    private static PendingIntent openAppIntent(Context ctx, String productId) {
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (productId != null) open.putExtra("productId", productId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, productId == null ? 0 : productId.hashCode(), open, flags);
    }

    private static Notification ongoingNotification(Context ctx) {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(ctx, CHANNEL_SERVICE)
                : new Notification.Builder(ctx);
        b.setSmallIcon(R.drawable.ic_stat_firsat)
                .setContentTitle("Fırsat Radarı arka planda")
                .setContentText("Yeni fiyat düşüşleri kontrol ediliyor")
                .setOngoing(true)
                .setShowWhen(false)
                .setContentIntent(openAppIntent(ctx, null));
        return b.build();
    }

    // ---------- ağ ----------

    private String httpGet(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(20000);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "FirsatRadarApp/1.0");
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) return null;
            InputStream is = conn.getInputStream();
            BufferedReader br = new BufferedReader(new InputStreamReader(is, "UTF-8"));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private String getState() {
        long now = System.currentTimeMillis();
        if (stateCache != null && now - lastStateFetch < 30 * 60_000L) return stateCache;
        for (String base : BASES) {
            String s = httpGet(base + STATE_FILE);
            if (s != null) {
                stateCache = s;
                lastStateFetch = now;
                return stateCache;
            }
        }
        return stateCache;
    }

    private String getLive() {
        for (String base : BASES) {
            String s = httpGet(base + LIVE_FILE);
            if (s != null) return s;
        }
        return null;
    }

    // ---------- kontrol ----------

    private void checkOnce() {
        if (busy) return;
        SharedPreferences prefs = getPrefs(this);
        if (!prefs.getBoolean("notifyEnabled", true)) return;
        busy = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    doCheck();
                } catch (Exception ignored) {
                } finally {
                    busy = false;
                }
            }
        }).start();
    }

    private void doCheck() throws Exception {
        SharedPreferences prefs = getPrefs(this);
        String liveRaw = getLive();
        if (liveRaw == null) return;
        JSONObject live = new JSONObject(liveRaw);

        // Filtre eşikleri
        int minDiscount = prefs.getInt("minDiscount", 15);
        boolean onlyReal = prefs.getBoolean("onlyReal", true);
        int minDrop = prefs.getInt("minDrop", 0);

        // Yeni kaynak: Akakçe / Epey fırsat ürünlerinde YENİ fiyat düşüşleri (live.json → dealDrops).
        // Her düşüşün benzersiz damgası (id) vardır; aynı düşüş bir kez bildirilir.
        JSONArray dealDrops = live.optJSONArray("dealDrops");
        if (dealDrops != null) {
            SharedPreferences dropsStatus = getSharedPreferences("firsat_notify_drops", Context.MODE_PRIVATE);
            Set<String> seen = dropsStatus.getStringSet("seenDrops", null);
            boolean firstRun = seen == null;
            Set<String> seenNow = new HashSet<>();
            if (seen != null) seenNow.addAll(seen);
            List<JSONObject> fresh = new ArrayList<>();
            for (int i = 0; i < dealDrops.length(); i++) {
                JSONObject ev = dealDrops.optJSONObject(i);
                if (ev == null) continue;
                String id = ev.optString("id", "");
                if (id.isEmpty()) continue;
                if (!seenNow.contains(id)) {
                    fresh.add(ev);
                    seenNow.add(id);
                }
            }
            if (firstRun) {
                // İlk çalıştırmada mevcut düşüşler "görülmüş" sayılır; geçmiş bildirim yağmuru olmaz
                trimSeen(dropsStatus, "seenDrops", seenNow);
                return;
            }
            if (fresh.isEmpty()) {
                trimSeen(dropsStatus, "seenDrops", seenNow);
                return;
            }
            // En yeni düşüşler önce
            java.util.Collections.sort(fresh, new java.util.Comparator<JSONObject>() {
                @Override
                public int compare(JSONObject x, JSONObject y) {
                    return Long.compare(y.optLong("droppedAt", 0), x.optLong("droppedAt", 0));
                }
            });
            int posted = 0;
            for (int i = 0; i < fresh.size() && posted < 3; i++) {
                JSONObject ev = fresh.get(i);
                int pct = ev.optInt("pct", 0);
                double price = ev.optDouble("price", 0);
                double oldPrice = ev.optDouble("oldPrice", 0);
                double drop = oldPrice - price;
                String verdict = ev.optString("verdict", "");
                if (pct < minDiscount) continue;
                if (drop < minDrop) continue;
                if (onlyReal && !"real".equals(verdict)) continue;
                postDeal(this, ev.optString("key", ""), ev.optString("name", "Ürün"), ev.optString("source", ""),
                        ev.optString("category", ""), price, oldPrice, pct, verdict, (int) Math.round(drop));
                posted++;
            }
            trimSeen(dropsStatus, "seenDrops", seenNow);
            return;
        }

        // Eski (yedek) yol: pazar yeri düşüş olayları — yalnızca dealDrops yoksa çalışır
        JSONArray events = live.optJSONArray("events");
        if (events == null || events.length() == 0) return;
        SharedPreferences status = getSharedPreferences("firsat_notify", Context.MODE_PRIVATE);
        Set<String> seen = status.getStringSet("seenEvents", null);
        boolean firstRun = seen == null;
        Set<String> seenNow = new HashSet<>();
        if (seen != null) seenNow.addAll(seen);
        List<JSONObject> fresh = new ArrayList<>();
        for (int i = 0; i < events.length(); i++) {
            JSONObject ev = events.optJSONObject(i);
            if (ev == null) continue;
            String id = ev.optString("id", "");
            if (id.isEmpty()) continue;
            if (!seenNow.contains(id)) {
                fresh.add(ev);
                seenNow.add(id);
            }
        }
        if (firstRun) {
            trimSeen(status, "seenEvents", seenNow);
            return;
        }
        if (fresh.isEmpty()) {
            trimSeen(status, "seenEvents", seenNow);
            return;
        }
        JSONObject productIndex = null;
        String stateRaw = getState();
        if (stateRaw != null) {
            try {
                JSONObject st = new JSONObject(stateRaw);
                JSONArray products = st.optJSONArray("products");
                productIndex = new JSONObject();
                if (products != null) {
                    for (int i = 0; i < products.length(); i++) {
                        JSONObject p = products.optJSONObject(i);
                        if (p == null) continue;
                        productIndex.put(p.optString("id"), p);
                    }
                }
            } catch (Exception ignored) {
            }
        }
        int posted = 0;
        for (int i = fresh.size() - 1; i >= 0 && posted < 3; i--) {
            JSONObject ev = fresh.get(i);
            double price = ev.optDouble("price", 0);
            double oldPrice = ev.optDouble("oldPrice", 0);
            double drop = oldPrice - price;
            int pct = ev.optInt("discountPct", 0);
            if (pct < minDiscount) continue;
            if (drop < minDrop) continue;
            String pid = ev.optString("productId", "");
            JSONObject prod = productIndex != null ? productIndex.optJSONObject(pid) : null;
            String verdict = prod != null ? prod.optString("verdict", "") : "";
            if (onlyReal && prod != null && !"real".equals(verdict)) continue;
            String name = prod != null ? prod.optString("name", "Ürün") : "Ürün";
            String market = prod != null ? prod.optString("marketplace", "") : "";
            String cat = prod != null ? prod.optString("category", "") : "";
            postDeal(this, pid, name, market, cat, price, oldPrice, pct, verdict, (int) Math.round(drop));
            posted++;
        }
        trimSeen(status, "seenEvents", seenNow);
    }

    private static void trimSeen(SharedPreferences status, String key, Set<String> ids) {
        // Sınırsız büyümeyi önle: 400'den fazlaysa kaba kırpma
        Set<String> out = ids;
        if (ids.size() > 400) {
            out = new HashSet<>();
            int n = 0;
            for (String s : ids) {
                if (n++ < 400) out.add(s);
            }
        }
        status.edit().putStringSet(key, out).apply();
    }

    private static String marketName(String m) {
        if ("trendyol".equals(m)) return "Trendyol";
        if ("hepsiburada".equals(m)) return "Hepsiburada";
        if ("amazon".equals(m)) return "Amazon TR";
        if ("n11".equals(m)) return "N11";
        if ("pazarama".equals(m)) return "Pazarama";
        if ("mediamarkt".equals(m)) return "MediaMarkt";
        if ("defacto".equals(m)) return "DeFacto";
        if ("pttavm".equals(m)) return "PttAVM";
        if ("teknosa".equals(m)) return "Teknosa";
        if ("akakce".equals(m)) return "Akakçe";
        if ("epey".equals(m)) return "Epey";
        return m;
    }

    // ---------- bildirim ----------

    public static void postDeal(Context ctx, String productId, String name, String market, String cat, double price, double oldPrice, int pct, String verdict, int drop) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        createChannels(ctx);
        String title = "%" + pct + " indirim" + (market.isEmpty() ? "" : " · " + marketName(market));
        String body = name + "\n" + fmtPrice(price) + " (önce " + fmtPrice(oldPrice) + ")";
        String big = body + (cat.isEmpty() ? "" : "\n" + cat) + (drop > 0 ? " · " + drop + " TL düştü" : "");
        boolean withSound = getPrefs(ctx).getBoolean("notifySound", true);
        String channel = withSound ? CHANNEL_DEALS_SOUND : CHANNEL_DEALS_SILENT;
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(ctx, channel)
                : new Notification.Builder(ctx);
        b.setSmallIcon(R.drawable.ic_stat_firsat)
                .setColor(0xFFFF385C)
                .setContentTitle(title)
                .setContentText(name + " · " + fmtPrice(price))
                .setStyle(new Notification.BigTextStyle().bigText(big))
                .setAutoCancel(true)
                .setContentIntent(openAppIntent(ctx, productId));
        if (Build.VERSION.SDK_INT < 26 && withSound) {
            try {
                b.setSound(android.net.Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.firsat_notify));
            } catch (Exception ignored) {
            }
        }
        if ("real".equals(verdict)) {
            b.setSubText("Gerçek fırsat");
        }
        nm.notify(productId == null ? (int) System.currentTimeMillis() : productId.hashCode(), b.build());
    }

    private static String fmtPrice(double v) {
        try {
            java.text.NumberFormat nf = java.text.NumberFormat.getInstance(new java.util.Locale("tr", "TR"));
            nf.setMaximumFractionDigits(v >= 1000 ? 0 : 2);
            return "₺" + nf.format(v);
        } catch (Exception e) {
            return "₺" + Math.round(v);
        }
    }

    /** Ayarlar ekranındaki "Test bildirimi" butonu */
    public static void postTest(Context ctx) {
        postDeal(ctx, null, "Test ürünü — akıllı kahve makinesi", "n11", "Ev & Yaşam", 1299, 2199, 41, "real", 900);
    }
}
