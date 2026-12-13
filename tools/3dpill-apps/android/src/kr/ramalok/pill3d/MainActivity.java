package kr.ramalok.pill3d;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;


/** 스마트 약통 3D: 앱 안에 들어 있는 웹 화면(assets/3dpill)을 WebView 로 보여 줘요. 인터넷 없이 동작하고, 인터넷 권한도 쓰지 않아요. */
public class MainActivity extends Activity {
    static final String HOST = "app.pill3d.local";
    static final String START = "https://" + HOST + "/3dpill/?app=android";
    private WebView web;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " SmartPill3DApp/1.0");
        web.setWebViewClient(new AssetClient(this));
        if (b == null) web.loadUrl(START); else web.restoreState(b);
    }

    @Override
    protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }

    @Override
    public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

    @Override
    protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
