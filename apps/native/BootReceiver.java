package kr.ramalok.palnative;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;

/**
 * 기기를 켠 뒤(부팅) 앱을 자동으로 열어요. 설정에서 "부팅 시 자동 실행"을 켠 경우에만 동작해요.
 * 안드로이드 10 이상은 백그라운드에서 화면을 여는 데 “다른 앱 위에 표시” 허용이 필요해요 (허용이 없으면 열지 않아요).
 */
public class BootReceiver extends BroadcastReceiver {
    public static final String PREFS = "pal_native";
    public static final String KEY = "boot_start";

    public static boolean canStart(Context c) {
        return Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(c);
    }

    @Override
    public void onReceive(Context c, Intent in) {
        String a = in == null ? null : in.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(a) && !"android.intent.action.QUICKBOOT_POWERON".equals(a) && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) return;
        // 학부모 앱 알림 확인(백그라운드)을 켜 둔 경우: 부팅 · 앱 업데이트 뒤에 다시 시작해요
        try {
            if (c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("notify_on", false)) {
                androidx.core.content.ContextCompat.startForegroundService(c, new Intent(c, PalNotifyService.class));
            }
        } catch (Exception ignored) { }
        if (!c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY, false)) return;
        if (!canStart(c)) return;
        try {
            Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (i != null) { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(i); }
        } catch (Exception ignored) { }
    }
}
