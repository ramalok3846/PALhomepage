package kr.ramalok.pill3d;

import android.app.Activity;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/** 앱 안의 assets 로 요청을 응답해요. 앱 밖 주소는 막아요. */
class AssetClient extends WebViewClient {
    private final Activity act;

    AssetClient(Activity a) { act = a; }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!MainActivity.HOST.equals(u.getHost())) return reply(404, "text/plain", new byte[0]);
        String p = u.getPath();
        if (p == null) p = "/3dpill/";
        if (p.endsWith("/")) p = p + "index.html";
        try {
            InputStream in = act.getAssets().open(p.substring(1));
            WebResourceResponse res = new WebResourceResponse(mime(p), "utf-8", in);
            res.setStatusCodeAndReasonPhrase(200, "OK");
            return res;
        } catch (IOException e) {
            return reply(404, "text/plain", "not found".getBytes());
        }
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        return !MainActivity.HOST.equals(r.getUrl().getHost());
    }

    static WebResourceResponse reply(int code, String type, byte[] body) {
        WebResourceResponse r = new WebResourceResponse(type, "utf-8", new ByteArrayInputStream(body));
        r.setStatusCodeAndReasonPhrase(code, code == 200 ? "OK" : "Not Found");
        return r;
    }

    static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js")) return "application/javascript";
        if (l.endsWith(".json")) return "application/json";
        if (l.endsWith(".webmanifest")) return "application/manifest+json";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".mp3")) return "audio/mpeg";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".css")) return "text/css";
        return "application/octet-stream";
    }
}
