; 설치 · 업데이트 · 제거 전에 실행 중인 앱(작업 표시줄 오른쪽 아래 트레이에 숨어 있는 것 포함)을 먼저 끝내요.
; 안 그러면 파일(Uninstall … .exe 포함)이 사용 중이라 "압축 풀기 / 파일을 쓰기 위해 여는 중 오류" 로 설치가 멈춰요.
!macro customInit
  nsExec::Exec 'taskkill /F /T /IM "${PRODUCT_FILENAME}.exe"'
  Pop $0
  Sleep 1500
!macroend

!macro customUnInit
  nsExec::Exec 'taskkill /F /T /IM "${PRODUCT_FILENAME}.exe"'
  Pop $0
  Sleep 1000
!macroend
