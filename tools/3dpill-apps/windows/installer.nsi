; 스마트 약통 3D 설치 프로그램 (NSIS 3, 유니코드). 빌드: makensis -DEXE=<SmartPill3D.exe 경로> -DTERMS=<terms-win.txt 경로> -DOUT=<출력 경로> -DVER=1.1.0 installer.nsi
Unicode true
!ifndef ART
  !define ART "art"
!endif
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

!ifndef VER
  !define VER "1.1.0"
!endif
!define APPNAME "스마트 약통 3D"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SmartPill3D"
!define WV2_GUID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

Name "${APPNAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\SmartPill3D"
InstallDirRegKey HKCU "Software\SmartPill3D" "InstallDir"
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
BrandingText "스마트 약통 3D ${VER}"
VIProductVersion "${VER}.0"
VIAddVersionKey /LANG=1042 "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=1042 "FileDescription" "${APPNAME} 설치 프로그램"
VIAddVersionKey /LANG=1042 "FileVersion" "${VER}"
VIAddVersionKey /LANG=1042 "LegalCopyright" "PAL"

!define MUI_ABORTWARNING
!define MUI_ICON "${ART}\app.ico"
!define MUI_UNICON "${ART}\app.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ART}\welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${ART}\welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "${ART}\header.bmp"
!define MUI_WELCOMEPAGE_TITLE "${APPNAME} 설치"
!define MUI_WELCOMEPAGE_TEXT "${APPNAME} ${VER}을(를) 설치해요.$\r$\n$\r$\n다음 화면에서 이용약관에 동의하면 설치 폴더와 구성요소를 고를 수 있어요.$\r$\n$\r$\n※ 앱 실행에는 Microsoft Edge WebView2 런타임이 필요해요. 없으면 설치 중에 Microsoft에서 내려받아 설치하며, Microsoft의 소프트웨어 사용 조건과 개인정보처리방침이 적용돼요."
!define MUI_LICENSEPAGE_CHECKBOX
!define MUI_INNERTEXT_LICENSE_BOTTOM_CHECKBOX "약관을 끝까지 읽고 동의하시면 아래 확인란을 선택해 주세요. 동의하지 않으면 설치할 수 없어요."
!define MUI_COMPONENTSPAGE_TEXT_TOP "설치할 구성요소를 선택하고 [다음]을 눌러 주세요."
!define MUI_DIRECTORYPAGE_TEXT_TOP "스마트 약통 3D를 아래 폴더에 설치해요. 다른 폴더에 설치하려면 [찾아보기]를 눌러 폴더를 고른 뒤 [설치]를 눌러 주세요."
!define MUI_LICENSEPAGE_CHECKBOX_TEXT "이용약관과 Microsoft(Edge WebView2) 약관 적용 사항을 읽었으며 동의합니다."
!define MUI_PAGE_HEADER_TEXT "이용약관 및 설치 안내"
!define MUI_PAGE_HEADER_SUBTEXT "계속하려면 아래 약관에 동의해야 해요."
!define MUI_FINISHPAGE_RUN "$INSTDIR\SmartPill3D.exe"
!define MUI_FINISHPAGE_RUN_TEXT "${APPNAME} 지금 실행"
!define MUI_FINISHPAGE_LINK "이용약관 온라인에서 보기"
!define MUI_FINISHPAGE_LINK_LOCATION "https://ramalok.kr/3dpill/terms.html"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "${TERMS}"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"

LangString DESC_APP ${LANG_KOREAN} "스마트 약통 3D 프로그램 파일과 이용약관 (필수)"
LangString DESC_WV2 ${LANG_KOREAN} "Microsoft Edge WebView2 런타임이 없으면 Microsoft에서 내려받아 설치해요. Microsoft의 약관이 적용돼요."
LangString DESC_DESK ${LANG_KOREAN} "바탕 화면에 바로가기를 만들어요."
LangString DESC_MENU ${LANG_KOREAN} "시작 메뉴에 바로가기를 만들어요."

Section "스마트 약통 3D (필수)" SecApp
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "${EXE}"
  File /oname=이용약관.txt "${TERMS}"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "Software\SmartPill3D" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "PAL"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\SmartPill3D.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "URLInfoAbout" "https://ramalok.kr/3dpill/terms.html"
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
SectionEnd

Section "Edge WebView2 런타임 (자동 설치)" SecWV2
  Call WebView2Installed
  Pop $0
  ${If} $0 == "1"
    DetailPrint "Microsoft Edge WebView2 런타임이 이미 설치돼 있어요."
  ${Else}
    DetailPrint "이 컴퓨터에 Microsoft Edge WebView2 런타임이 없어요. 앱 실행에 필요해서 Microsoft에서 내려받아 설치해요."
    DetailPrint "※ 이 구성요소에는 Microsoft의 소프트웨어 사용 조건과 개인정보처리방침이 적용돼요. (설치 전 약관 화면에서 안내했어요)"
      DetailPrint "Microsoft Edge WebView2 런타임을 Microsoft에서 내려받는 중…"
      InitPluginsDir
      nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri https://go.microsoft.com/fwlink/p/?LinkId=2124703 -OutFile \"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe\""'
      Pop $1
      ${If} $1 != "0"
        DetailPrint "내려받기에 실패했어요. (인터넷 연결을 확인해 주세요)"
        MessageBox MB_OK|MB_ICONEXCLAMATION "WebView2 런타임을 내려받지 못했어요.$\r$\n앱 설치는 계속하지만, 앱을 실행하려면 https://developer.microsoft.com/microsoft-edge/webview2/ 에서 런타임을 설치해 주세요."
      ${Else}
        DetailPrint "Microsoft Edge WebView2 런타임을 설치하는 중… (Microsoft 약관 적용)"
        ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $2
        DetailPrint "WebView2 설치 프로그램 종료 코드: $2"
        Call WebView2Installed
        Pop $3
        ${If} $3 != "1"
          MessageBox MB_OK|MB_ICONEXCLAMATION "WebView2 런타임 설치를 확인하지 못했어요.$\r$\n앱 설치는 계속하지만, 앱이 열리지 않으면 https://developer.microsoft.com/microsoft-edge/webview2/ 에서 설치해 주세요."
        ${EndIf}
      ${EndIf}
  ${EndIf}
SectionEnd

Section "바탕 화면 바로가기" SecDesk
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\SmartPill3D.exe"
SectionEnd

Section "시작 메뉴 바로가기" SecMenu
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\SmartPill3D.exe"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\이용약관.lnk" "$INSTDIR\이용약관.txt"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\제거.lnk" "$INSTDIR\uninstall.exe"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecApp} $(DESC_APP)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecWV2} $(DESC_WV2)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesk} $(DESC_DESK)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMenu} $(DESC_MENU)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; WebView2 런타임 설치 여부 (64비트 윈도우는 WOW6432Node, 사용자별 설치도 확인)
Function WebView2Installed
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WV2_GUID}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WV2_GUID}" "pv"
  ${EndIf}
  ${If} $0 == ""
    ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\${WV2_GUID}" "pv"
  ${EndIf}
  ${If} $0 != ""
  ${AndIf} $0 != "0.0.0.0"
    Push "1"
  ${Else}
    Push "0"
  ${EndIf}
FunctionEnd

Section "Uninstall"
  Delete "$INSTDIR\SmartPill3D.exe"
  Delete "$INSTDIR\이용약관.txt"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}\이용약관.lnk"
  Delete "$SMPROGRAMS\${APPNAME}\제거.lnk"
  RMDir "$SMPROGRAMS\${APPNAME}"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "Software\SmartPill3D"
  MessageBox MB_YESNO|MB_ICONQUESTION "앱 설정과 저장 데이터도 지울까요?$\r$\n(음성·LED 설정 등. '아니요'를 누르면 남겨 둬요.)" IDNO keepData
  RMDir /r "$APPDATA\SmartPill3D.exe"
  keepData:
  ; WebView2 런타임은 다른 프로그램도 쓸 수 있어서 지우지 않아요.
SectionEnd
