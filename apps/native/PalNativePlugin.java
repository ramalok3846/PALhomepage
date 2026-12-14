package kr.ramalok.palnative;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * PAL 앱(학부모 · 출결) 공용 네이티브 기능. 웹 화면(/palattend/js/lab.js)이 Capacitor.Plugins.PalNative 로 불러요.
 *  - 알림 권한(안드로이드 13+ 은 실행 중 허용 창)   - 배터리 최적화 제외 요청   - 앱 고정(화면 고정, LockTask) + 화면 켜 두기
 */
@CapacitorPlugin(
    name = "PalNative",
    permissions = { @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }) }
)
public class PalNativePlugin extends Plugin {

    private boolean ignoringBattery() {
        if (Build.VERSION.SDK_INT < 23) return true;
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        JSObject r = new JSObject();
        r.put("ignoring", ignoringBattery());
        call.resolve(r);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        JSObject r = new JSObject();
        if (!ignoringBattery()) {
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                i.setData(Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(i);
            } catch (Exception e) {
                try { getActivity().startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } catch (Exception ignored) { }
            }
        }
        r.put("granted", ignoringBattery());
        call.resolve(r);
    }

    private void resolveNotifications(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(r);
    }

    @PluginMethod
    public void notificationsEnabled(PluginCall call) {
        JSObject r = new JSObject();
        r.put("enabled", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(r);
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsCallback");
        } else {
            resolveNotifications(call);
        }
    }

    @PermissionCallback
    private void notificationsCallback(PluginCall call) {
        resolveNotifications(call);
    }

    /** 앱 고정(화면 고정): 학생이 다른 앱으로 나가지 못해요. 해제는 stopLockTask 또는 기기의 화면 고정 해제 동작 */
    @PluginMethod
    public void startLockTask(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                getActivity().startLockTask();
                call.resolve();
            } catch (Exception e) {
                call.reject("앱 고정을 시작하지 못했어요: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stopLockTask(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().stopLockTask();
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } catch (Exception ignored) { }
            call.resolve();
        });
    }

    /** 부팅 시 자동 실행: enabled = 켜 둠, canStart = 실제로 열 수 있는 상태(안드로이드 10+ 은 “다른 앱 위에 표시” 허용 필요) */
    @PluginMethod
    public void bootState(PluginCall call) {
        JSObject r = new JSObject();
        r.put("enabled", getContext().getSharedPreferences(BootReceiver.PREFS, Context.MODE_PRIVATE).getBoolean(BootReceiver.KEY, false));
        r.put("canStart", BootReceiver.canStart(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void setBoot(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getContext().getSharedPreferences(BootReceiver.PREFS, Context.MODE_PRIVATE).edit().putBoolean(BootReceiver.KEY, on).apply();
        if (on && !BootReceiver.canStart(getContext())) {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(i);
            } catch (Exception ignored) { }
        }
        bootState(call);
    }

    /** 이 앱의 버전 (새 버전 확인용) */
    @PluginMethod
    public void appVersion(PluginCall call) {
        JSObject r = new JSObject();
        try {
            PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            r.put("name", pi.versionName);
            r.put("code", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) { r.put("code", 0); }
        r.put("canInstall", Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(r);
    }

    /**
     * 새 APK 를 받아 설치 화면을 띄워요. 사용자는 “설치”를 한 번 눌러요 (안드로이드 보안 규칙).
     * 처음에는 “이 앱이 다른 앱을 설치하도록 허용”이 꺼져 있어서 설정 화면을 열어요 → 허용한 뒤 다시 누르면 돼요.
     * 진행률은 updateProgress 이벤트({percent})로 알려요. url 은 이 앱의 사이트(https)만 받아요.
     */
    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final String url = call.getString("url", "");
        if (url == null || !(url.startsWith("https://www.ramalok.kr/") || url.startsWith("https://ramalok.kr/") || url.startsWith("https://palhomepage.vercel.app/"))) { call.reject("주소가 올바르지 않아요."); return; }
        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(i);
            } catch (Exception ignored) { }
            JSObject r = new JSObject(); r.put("needPermission", true); call.resolve(r);
            return;
        }
        new Thread(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "updates"); dir.mkdirs();
                File[] old = dir.listFiles(); if (old != null) for (File f : old) f.delete();
                File out = new File(dir, "app.apk");
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(true);
                int code = c.getResponseCode();
                if (code != 200) throw new Exception("서버 응답 " + code);
                long total = c.getContentLengthLong(), got = 0; int last = -1;
                try (InputStream in = c.getInputStream(); FileOutputStream os = new FileOutputStream(out)) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) {
                        os.write(buf, 0, n); got += n;
                        if (total > 0) { int pct = (int) (got * 100 / total); if (pct != last) { last = pct; JSObject p = new JSObject(); p.put("percent", pct); notifyListeners("updateProgress", p); } }
                    }
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".palfiles", out);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                JSObject r = new JSObject(); r.put("started", true); call.resolve(r);
            } catch (Exception e) {
                call.reject("업데이트를 받지 못했어요: " + e.getMessage());
            }
        }).start();
    }

    /** 앱 종료 (화면 고정도 풀고 작업 목록에서도 지워요) */
    @PluginMethod
    public void quitApp(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try { getActivity().stopLockTask(); } catch (Exception ignored) { }
            call.resolve();
            getActivity().finishAndRemoveTask();
        });
    }

    /** 앱 다시 시작: 0.5초 뒤에 앱을 새로 열도록 예약해 두고 현재 앱을 끕니다 */
    @PluginMethod
    public void restartApp(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                try { getActivity().stopLockTask(); } catch (Exception ignored) { }
                Intent i = getContext().getPackageManager().getLaunchIntentForPackage(getContext().getPackageName());
                if (i == null) { call.reject("앱을 다시 열 수 없어요."); return; }
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
                int flags = PendingIntent.FLAG_CANCEL_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = PendingIntent.getActivity(getContext(), 7001, i, flags);
                AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
                if (am != null) am.set(AlarmManager.RTC, System.currentTimeMillis() + 500, pi);
                call.resolve();
                getActivity().finishAndRemoveTask();
                new Handler(Looper.getMainLooper()).postDelayed(() -> android.os.Process.killProcess(android.os.Process.myPid()), 250);
            } catch (Exception e) {
                call.reject("다시 시작하지 못했어요: " + e.getMessage());
            }
        });
    }

    /** 앱이 화면에 보이는지 알려요 (보이는 동안은 웹 화면이 알림을 직접 보여 줘서 네이티브 알림은 건너뛰어요) */
    @Override
    protected void handleOnResume() { PalNotifier.foreground = true; super.handleOnResume(); }

    @Override
    protected void handleOnPause() { PalNotifier.foreground = false; super.handleOnPause(); }

    /** 시스템 알림 보내기 */
    @PluginMethod
    public void notify(PluginCall call) {
        String title = call.getString("title", "PAL");
        String body = call.getString("body", "");
        int id = call.getInt("id", (int) (System.currentTimeMillis() % 100000));
        PalNotifier.show(getContext(), id, title, body);
        call.resolve();
    }

    /**
     * 학부모 앱: 앱이 꺼져 있어도 알림을 받도록 백그라운드 확인(75초마다)을 켜고 끕니다.
     * kids = [{id, token, name}], base = 서버 주소. enabled=false 이거나 kids 가 비어 있으면 멈춰요.
     */
    @PluginMethod
    public void setNotifyTokens(PluginCall call) {
        try {
            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
            com.getcapacitor.JSArray kids = call.getArray("kids");
            boolean has = kids != null && kids.length() > 0;
            org.json.JSONObject cfg = new org.json.JSONObject();
            cfg.put("base", call.getString("base", "https://www.ramalok.kr"));
            cfg.put("kids", kids == null ? new org.json.JSONArray() : kids);
            getContext().getSharedPreferences(BootReceiver.PREFS, Context.MODE_PRIVATE).edit()
                .putString("notify_cfg", has ? cfg.toString() : "")
                .putBoolean("notify_on", enabled && has).apply();
            Intent svc = new Intent(getContext(), PalNotifyService.class);
            if (enabled && has) ContextCompat.startForegroundService(getContext(), svc);
            else getContext().stopService(svc);
            JSObject r = new JSObject(); r.put("running", enabled && has); call.resolve(r);
        } catch (Exception e) {
            call.reject("알림 설정을 저장하지 못했어요: " + e.getMessage());
        }
    }

    /** 이 앱의 정보 화면(설정 › 앱 › PAL…)을 열어요: 카메라 · 마이크 · 알림 권한을 직접 켤 수 있어요 */
    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("설정 화면을 열지 못했어요: " + e.getMessage());
        }
    }
}
