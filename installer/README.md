# 서부AX Windows 설치 파일

`download/SeobuAX-Setup.exe` 소스입니다. Go만 있으면 리눅스·맥에서도 빌드됩니다.

```sh
python3 mkres.py seobuax.ico app.manifest rsrc_windows_amd64.syso
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui" -o ../download/SeobuAX-Setup.exe .
```

- 처음 실행: 사용자 폴더(%LOCALAPPDATA%\Programs\SeobuAX)에 설치, 바탕화면·시작 메뉴 아이콘, 설정 → 앱 목록 등록 (관리자 권한 불필요)
- 아이콘 실행: Edge(없으면 Chrome)의 앱 창으로 https://sb-ax.vercel.app 열기
- 제거: 설정 → 앱 → 서부AX → 제거
