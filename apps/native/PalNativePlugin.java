package kr.ramalok.palnative;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.WindowManager;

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
}
