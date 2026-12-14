package kr.ramalok.palnative;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 학부모 앱이 꺼져 있어도 등원 · 하원 · 메시지 알림을 받도록, 백그라운드에서 75초마다 서버에 가볍게 물어봐요 (알림용 조회: action=notif).
 * 안드로이드 규칙상 “실행 중” 알림이 하나 떠 있어요. 학부모 앱 설정에서 알림을 끄거나 로그아웃하면 멈춰요.
 */
public class PalNotifyService extends Service {
    private static final String FG_CH = "pal_service";
    private static final int FG_ID = 7101;
    private static final long EVERY_MS = 75_000L;
    private volatile boolean running = false;
    private Thread worker = null;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startAsForeground();
        if (worker == null || !worker.isAlive()) {
            running = true;
            worker = new Thread(this::loop, "pal-notify");
            worker.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (worker != null) worker.interrupt();
        super.onDestroy();
    }

    private void startAsForeground() {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null && nm.getNotificationChannel(FG_CH) == null) {
                    NotificationChannel ch = new NotificationChannel(FG_CH, "PAL 알림 받는 중", NotificationManager.IMPORTANCE_MIN);
                    ch.setDescription("앱이 꺼져 있어도 알림을 받기 위한 표시예요. 알림을 끄면 사라져요.");
                    nm.createNotificationChannel(ch);
                }
            }
            Notification n = new NotificationCompat.Builder(this, FG_CH)
                .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
                .setContentTitle("PAL 알림 켜짐")
                .setContentText("등원 · 하원 · 메시지 알림을 받는 중이에요")
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .build();
            if (Build.VERSION.SDK_INT >= 34) startForeground(FG_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(FG_ID, n);
        } catch (Exception ignored) { }
    }

    private void loop() {
        while (running) {
            try { pollOnce(); } catch (Exception ignored) { }
            try { Thread.sleep(EVERY_MS); } catch (InterruptedException e) { return; }
        }
    }

    private void pollOnce() throws Exception {
        SharedPreferences sp = getSharedPreferences(BootReceiver.PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString("notify_cfg", "");
        if (raw == null || raw.length() == 0) return;
        JSONObject cfg = new JSONObject(raw);
        String base = cfg.optString("base", "https://www.ramalok.kr");
        JSONArray kids = cfg.optJSONArray("kids");
        if (kids == null) return;
        for (int i = 0; i < kids.length(); i++) {
            JSONObject k = kids.getJSONObject(i);
            String id = k.optString("id", ""), token = k.optString("token", "");
            if (id.length() == 0 || token.length() == 0) continue;
            JSONObject r;
            try { r = post(base + "/api/pal-parents", "{\"action\":\"notif\",\"token\":" + JSONObject.quote(token) + "}"); } catch (Exception e) { continue; }
            if (r == null) continue;
            String name = r.optString("name", k.optString("name", ""));
            long lastAt = sp.getLong("seen_at_" + id, -1L);
            int lastUnread = sp.getInt("seen_unread_" + id, -1);
            JSONArray feed = r.optJSONArray("feed");
            long maxAt = Math.max(lastAt, 0L);
            if (feed != null) {
                // 오래된 것부터
                for (int j = feed.length() - 1; j >= 0; j--) {
                    JSONObject f = feed.getJSONObject(j);
                    long at = f.optLong("at", 0L);
                    if (at > maxAt) maxAt = at;
                    if (lastAt >= 0 && at > lastAt && !PalNotifier.foreground) {
                        PalNotifier.show(this, (id + at).hashCode(), "PAL edu 패런츠", name + ": " + f.optString("text", ""));
                    }
                }
            }
            int unread = r.optInt("unread", 0);
            if (lastUnread >= 0 && unread > lastUnread && !PalNotifier.foreground) {
                PalNotifier.show(this, ("msg" + id).hashCode(), "새 메시지", r.optString("academy", "학원") + "에서 메시지가 왔어요");
            }
            // 처음 확인할 때는 알리지 않고 기준만 저장해요
            sp.edit().putLong("seen_at_" + id, maxAt).putInt("seen_unread_" + id, unread).apply();
        }
    }

    private JSONObject post(String url, String body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream os = c.getOutputStream()) { os.write(body.getBytes(StandardCharsets.UTF_8)); }
            if (c.getResponseCode() != 200) return null;
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            }
            return new JSONObject(new String(bo.toByteArray(), StandardCharsets.UTF_8));
        } finally {
            c.disconnect();
        }
    }
}
