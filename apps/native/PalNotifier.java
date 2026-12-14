package kr.ramalok.palnative;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/** 시스템 알림 보내기 (웹 화면의 Notification 은 안드로이드 앱 안에서 쓸 수 없어서 네이티브로 보내요) */
public class PalNotifier {
    public static final String CH = "pal_events";
    /** 앱 화면이 켜져 있는 동안은 웹 화면이 직접 알려 줘서(토스트) 중복 알림을 막아요 */
    public static volatile boolean foreground = false;

    public static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CH) == null) {
                NotificationChannel ch = new NotificationChannel(CH, "PAL 알림", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("등원 · 하원 · 메시지 · 전화 알림");
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
        }
    }

    public static void show(Context c, int id, String title, String body) {
        try {
            ensureChannel(c);
            Intent li = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            PendingIntent pi = null;
            if (li != null) {
                li.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                pi = PendingIntent.getActivity(c, 0, li, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
            }
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH)
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL);
            if (pi != null) b.setContentIntent(pi);
            NotificationManagerCompat.from(c).notify(id, b.build());
        } catch (Exception ignored) { /* 알림 권한이 없으면 조용히 넘어가요 */ }
    }
}
