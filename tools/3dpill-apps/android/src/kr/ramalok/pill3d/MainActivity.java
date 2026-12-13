package kr.ramalok.pill3d;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * 스마트 약통 3D: 앱 안에 들어 있는 웹 화면(assets/3dpill)을 WebView 로 보여 줘요. 인터넷 없이 동작하고 인터넷 권한도 쓰지 않아요.
 * 첫 실행에서 이용약관 동의를 받고, Android System WebView 가 없으면 Google Play 설치 화면으로 안내해요.
 */
public class MainActivity extends Activity {
    static final String HOST = "app.pill3d.local";
    static final String START = "https://" + HOST + "/3dpill/?app=android";
    static final String CONSENT = "consent_1_1";
    private WebView web;
    private boolean started;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        try {
            web = new WebView(this);
        } catch (Throwable t) {          // WebView 가 없거나 꺼져 있어요
            webViewMissing();
            return;
        }
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " SmartPill3DApp/1.1");
        web.setWebViewClient(new AssetClient(this));
        if (b != null) { web.restoreState(b); started = true; }
        if (!getSharedPreferences("pill3d", MODE_PRIVATE).getBoolean(CONSENT, false)) askConsent();
        else start();
    }

    private void start() {
        if (!started) { started = true; web.loadUrl(START); }
    }

    private String terms() {
        try {
            InputStream in = getAssets().open("terms.txt");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "이용약관을 불러오지 못했어요. https://ramalok.kr/3dpill/terms.html 에서 확인해 주세요.";
        }
    }

    static final int AGREE = 1, SHOW_TERMS = 2, DECLINE = 3, BACK_TO_CONSENT = 4, OPEN_PLAY = 5, CLOSE = 6;

    void onChoice(int code) {
        switch (code) {
            case AGREE:
                getSharedPreferences("pill3d", MODE_PRIVATE).edit().putBoolean(CONSENT, true).apply();
                start();
                break;
            case SHOW_TERMS: showTerms(); break;
            case BACK_TO_CONSENT: askConsent(); break;
            case OPEN_PLAY:
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview"))); }
                catch (Exception e) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview"))); }
                finish();
                break;
            default: finish();   // DECLINE, CLOSE
        }
    }

    /** 첫 실행: 이용약관 동의 (동의하지 않으면 앱을 닫아요) */
    private void askConsent() {
        String msg = "스마트 약통 3D를 사용하기 전에 이용약관에 동의해 주세요.\n\n"
                + "• 이 앱은 체험용 개념 모델이며 의료기기가 아니에요. 실제 복약은 의사·약사의 지시를 따르세요.\n"
                + "• 개인정보를 수집하지 않고, 인터넷 권한을 쓰지 않아요.\n"
                + "• 화면은 기기의 Android System WebView(Google)로 표시돼요. 이 구성요소에는 Google 서비스 약관과 Google Chrome 및 Chrome OS 추가 서비스 약관이 적용돼요.\n\n"
                + "'동의하고 시작'을 누르면 위 내용과 약관 전문에 동의한 것으로 봐요.";
        new AlertDialog.Builder(this)
                .setTitle("이용약관 동의")
                .setMessage(msg)
                .setCancelable(false)
                .setPositiveButton("동의하고 시작", new Choice(this, AGREE))
                .setNeutralButton("약관 전문 보기", new Choice(this, SHOW_TERMS))
                .setNegativeButton("동의 안 함", new Choice(this, DECLINE))
                .show();
    }

    private void showTerms() {
        TextView t = new TextView(this);
        t.setText(terms());
        t.setTextSize(13);
        t.setPadding(40, 24, 40, 24);
        ScrollView sv = new ScrollView(this);
        sv.addView(t);
        new AlertDialog.Builder(this)
                .setTitle("이용약관 전문")
                .setView(sv)
                .setCancelable(false)
                .setPositiveButton("닫고 동의 화면으로", new Choice(this, BACK_TO_CONSENT))
                .show();
    }

    /** Android System WebView 가 없을 때: Google Play 설치·업데이트 화면으로 안내 (자동 설치는 안드로이드가 허용하지 않아요) */
    private void webViewMissing() {
        new AlertDialog.Builder(this)
                .setTitle("Android System WebView가 필요해요")
                .setMessage("이 앱은 Google의 Android System WebView로 화면을 보여 줘요. 이 기기에서는 사용할 수 없어요.\n\n"
                        + "Google Play에서 'Android System WebView'를 설치하거나 업데이트하고 사용 설정한 뒤 앱을 다시 열어 주세요. "
                        + "이 구성요소에는 Google 서비스 약관과 Google Play 약관이 적용돼요.")
                .setCancelable(false)
                .setPositiveButton("Google Play 열기", new Choice(this, OPEN_PLAY))
                .setNegativeButton("닫기", new Choice(this, CLOSE))
                .show();
    }

    @Override
    protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); if (web != null) web.saveState(o); }

    @Override
    public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }

    @Override
    protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
