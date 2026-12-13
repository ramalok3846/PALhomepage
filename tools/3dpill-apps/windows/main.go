//go:build windows

// 스마트 약통 3D (윈도우): 앱 안에 들어 있는 웹 화면을 내 컴퓨터(127.0.0.1)에서만 열어 Edge WebView2 창에 보여 줘요.
// 인터넷 없이 동작해요. WebView2 런타임이 없으면 기본 브라우저로 열어요.
package main

import (
	"embed"
	"fmt"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os/exec"
	"strings"

	"github.com/jchv/go-webview2"
)

//go:embed all:web
var webFS embed.FS

const port = "38183"

func serve() (string, error) {
	sub, err := fs.Sub(webFS, "web")
	if err != nil {
		return "", err
	}
	_ = mime.AddExtensionType(".webmanifest", "application/manifest+json")
	_ = mime.AddExtensionType(".woff2", "font/woff2")
	mux := http.NewServeMux()
	mux.Handle("/", http.RedirectHandler("/3dpill/?app=windows", http.StatusFound))
	fsrv := http.FileServer(http.FS(sub))
	mux.Handle("/3dpill/", fsrv)
	ln, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0") // 포트가 사용 중이면 임의 포트
		if err != nil {
			return "", err
		}
	}
	go http.Serve(ln, noStore(mux))
	return "http://" + ln.Addr().String() + "/3dpill/?app=windows", nil
}

func noStore(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, ".mp3") || strings.HasSuffix(r.URL.Path, ".woff2") {
			w.Header().Set("Cache-Control", "max-age=86400")
		}
		h.ServeHTTP(w, r)
	})
}

func main() {
	url, err := serve()
	if err != nil {
		fmt.Println("시작하지 못했어요:", err)
		return
	}
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     false,
		AutoFocus: true,
		WindowOptions: webview2.WindowOptions{
			Title:  "스마트 약통 3D",
			Width:  1100,
			Height: 820,
			Center: true,
		},
	})
	if w == nil { // WebView2 런타임이 없어요 → 기본 브라우저로 열어요
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
		fmt.Println("Edge WebView2 가 없어 기본 브라우저로 열었어요:", url)
		select {} // 서버를 유지
	}
	defer w.Destroy()
	w.SetSize(1100, 820, webview2.HintNone)
	w.Navigate(url)
	w.Run()
}
