//! HTTP 한 가지 함수. Windows 는 운영체제의 WinHTTP(인증서 · 프록시를 Windows 설정대로)를 써서 EXE 가 가벼워요.
//! 다른 운영체제용은 시험(가짜 서버, http://)에만 써요.
use std::fs::File;

pub enum Body<'a> { None, Bytes(&'a [u8]), File(&'a mut File, u64) }

/// 주소 → (https 인가, 호스트, 포트, 경로)
fn split(url: &str) -> Result<(bool, String, u16, String), String> {
    let (tls, rest) = if let Some(r) = url.strip_prefix("https://") { (true, r) } else if let Some(r) = url.strip_prefix("http://") { (false, r) } else { return Err("주소가 이상해요".into()) };
    if !tls && !cfg!(feature = "dev") { return Err("암호화되지 않은 주소는 쓰지 않아요".into()); }
    let k = rest.find('/').unwrap_or(rest.len());
    let (host, port) = match rest[..k].split_once(':') { Some((h, p)) => (h, p.parse().map_err(|_| "포트가 이상해요")?), None => (&rest[..k], if tls { 443 } else { 80 }) };
    Ok((tls, host.into(), port, if k < rest.len() { rest[k..].into() } else { "/".into() }))
}

#[cfg(windows)]
pub fn request(method: &str, url: &str, headers: &[(String, String)], body: Body, mut out: Option<&mut dyn std::io::Write>) -> Result<(u16, Vec<u8>), String> {
    use std::{ffi::c_void, io::Read, ptr::{null, null_mut}};
    use windows_sys::Win32::{Foundation::GetLastError, Networking::WinHttp::*};
    struct H(*mut c_void);
    impl Drop for H { fn drop(&mut self) { if !self.0.is_null() { unsafe { WinHttpCloseHandle(self.0); } } } }
    let w = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let fail = |at: &str| { let e = unsafe { GetLastError() }; match e { 12002 => "서버가 응답하지 않아요".to_string(), 12007 | 12029 | 12030 => "인터넷 연결을 확인해 주세요".into(), 12175 => "보안 연결(인증서)을 확인하지 못했어요. PC 의 날짜와 시간을 확인해 주세요".into(), _ => format!("연결 오류 ({at} {e})") } };
    let (tls, host, port, path) = split(url)?;
    unsafe {
        let ses = H(WinHttpOpen(w(concat!("PALDrive/", env!("CARGO_PKG_VERSION"))).as_ptr(), WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, null(), null(), 0));
        if ses.0.is_null() { return Err(fail("open")); }
        WinHttpSetTimeouts(ses.0, 15000, 15000, 60000, 60000);
        let con = H(WinHttpConnect(ses.0, w(&host).as_ptr(), port, 0));
        if con.0.is_null() { return Err(fail("connect")); }
        let req = H(WinHttpOpenRequest(con.0, w(method).as_ptr(), w(&path).as_ptr(), null(), null(), null(), if tls { WINHTTP_FLAG_SECURE } else { 0 } | WINHTTP_FLAG_ESCAPE_DISABLE));
        if req.0.is_null() { return Err(fail("request")); }
        let len = match &body { Body::None => 0, Body::Bytes(b) => b.len() as u64, Body::File(_, n) => *n };
        let mut heads: String = headers.iter().filter(|(k, v)| !k.contains(['\r', '\n']) && !v.contains(['\r', '\n'])).map(|(k, v)| format!("{k}: {v}\r\n")).collect();
        let total = if len > 0xffff_0000 { heads += &format!("Content-Length: {len}\r\n"); 0 } else { len as u32 }; // 4GB 가 넘으면 머리글로 알려요
        let hw = w(&heads);
        if WinHttpSendRequest(req.0, if heads.is_empty() { null() } else { hw.as_ptr() }, if heads.is_empty() { 0 } else { u32::MAX }, null(), 0, total, 0) == 0 { return Err(fail("send")); }
        let push = |b: &[u8]| -> Result<(), String> { let mut at = 0; while at < b.len() { let mut n = 0; if WinHttpWriteData(req.0, b[at..].as_ptr() as _, (b.len() - at) as u32, &mut n) == 0 || n == 0 { return Err(fail("write")); } at += n as usize; } Ok(()) };
        match body {
            Body::None => {}
            Body::Bytes(b) => push(b)?,
            Body::File(f, mut left) => { let mut buf = vec![0u8; 256 * 1024]; while left > 0 { let n = f.read(&mut buf[..left.min(256 * 1024) as usize]).map_err(|e| e.to_string())?; if n == 0 { return Err("파일이 올리는 중에 바뀌었어요".into()); } push(&buf[..n])?; left -= n as u64; } }
        }
        if WinHttpReceiveResponse(req.0, null_mut()) == 0 { return Err(fail("receive")); }
        let (mut code, mut sz) = (0u32, 4u32);
        if WinHttpQueryHeaders(req.0, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, null(), &mut code as *mut _ as _, &mut sz, null_mut()) == 0 { return Err(fail("status")); }
        let (mut got, mut buf) = (Vec::new(), vec![0u8; 256 * 1024]);
        loop {
            let mut n = 0;
            if WinHttpReadData(req.0, buf.as_mut_ptr() as _, buf.len() as u32, &mut n) == 0 { return Err(fail("read")); }
            if n == 0 { break; }
            match &mut out { Some(f) if code < 300 => f.write_all(&buf[..n as usize]).map_err(|e| format!("디스크에 쓰지 못했어요: {e}"))?, _ => got.extend_from_slice(&buf[..n as usize]) }
        }
        Ok((code as u16, got))
    }
}

#[cfg(not(windows))]
pub fn request(method: &str, url: &str, headers: &[(String, String)], body: Body, mut out: Option<&mut dyn std::io::Write>) -> Result<(u16, Vec<u8>), String> {
    use std::{io::{Read, Write}, net::TcpStream};
    let (_, host, port, path) = split(url)?;
    let e = |x: std::io::Error| x.to_string();
    let mut s = TcpStream::connect((host.as_str(), port)).map_err(|_| "인터넷 연결을 확인해 주세요".to_string())?;
    let len = match &body { Body::None => 0, Body::Bytes(b) => b.len() as u64, Body::File(_, n) => *n };
    let heads: String = headers.iter().map(|(k, v)| format!("{k}: {v}\r\n")).collect();
    write!(s, "{method} {path} HTTP/1.0\r\nHost: {host}:{port}\r\nContent-Length: {len}\r\n{heads}\r\n").map_err(e)?;
    match body { Body::None => {} Body::Bytes(b) => s.write_all(b).map_err(e)?, Body::File(f, n) => { std::io::copy(&mut f.take(n), &mut s).map_err(e)?; } }
    let mut all = Vec::new(); s.read_to_end(&mut all).map_err(e)?;
    let k = all.windows(4).position(|x| x == b"\r\n\r\n").ok_or("응답이 이상해요")?;
    let code: u16 = String::from_utf8_lossy(&all[..k]).split(' ').nth(1).and_then(|x| x.parse().ok()).ok_or("응답이 이상해요")?;
    let got = all.split_off(k + 4);
    if let (Some(f), true) = (&mut out, code < 300) { f.write_all(&got).map_err(e)?; return Ok((code, vec![])); }
    Ok((code, got))
}
