// 서부AX Windows 설치·실행 프로그램
// - 처음 실행: 이 PC에 설치(사용자 폴더, 관리자 권한 불필요) → 바탕화면·시작 메뉴 아이콘 → 앱 실행
// - 설치 후 아이콘으로 실행: Edge(없으면 Chrome)의 앱 창으로 서부AX를 엽니다. 사이트가 바뀌면 앱도 바로 최신.
// - 제거: 설정 → 앱 → 서부AX → 제거  (또는 SeobuAX.exe --uninstall)
package main

import (
	_ "embed"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

const (
	appURL   = "https://sb-ax.vercel.app/#home"
	appName  = "서부AX"
	appID    = "SeobuAX"
	version  = "1.0.0"
	exeName  = "SeobuAX.exe"
	icoName  = "SeobuAX.ico"
	publisher = "서부사료(주)"
)

//go:embed seobuax.ico
var icoData []byte

var (
	user32      = syscall.NewLazyDLL("user32.dll")
	messageBoxW = user32.NewProc("MessageBoxW")
)

const (
	mbOK          = 0x0
	mbYesNo       = 0x4
	mbIconInfo    = 0x40
	mbIconQ       = 0x20
	mbIconWarn    = 0x30
	idYes         = 6
	createNoWindow = 0x08000000
)

func msg(text string, flags uintptr) int {
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString(appName)
	r, _, _ := messageBoxW.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), flags)
	return int(r)
}

func installDir() string {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		base = filepath.Join(os.Getenv("USERPROFILE"), "AppData", "Local")
	}
	return filepath.Join(base, "Programs", appID)
}

func hidden(name string, args ...string) *exec.Cmd {
	c := exec.Command(name, args...)
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	return c
}

func psq(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }

// 바탕화면·시작 메뉴 바로가기 (PowerShell + WScript.Shell, OneDrive 바탕화면 경로도 자동 처리)
func shortcuts(exe, ico string, remove bool) error {
	var ps string
	if remove {
		ps = `$n='` + appName + `.lnk';foreach($d in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){Remove-Item -LiteralPath (Join-Path $d $n) -ErrorAction SilentlyContinue}`
	} else {
		ps = `$w=New-Object -ComObject WScript.Shell;foreach($d in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){$s=$w.CreateShortcut((Join-Path $d '` + appName + `.lnk'));$s.TargetPath=` + psq(exe) + `;$s.WorkingDirectory=` + psq(filepath.Dir(exe)) + `;$s.IconLocation=` + psq(ico) + `+',0';$s.Description='서부사료 사내 AI·업무 플랫폼';$s.Save()}`
	}
	return hidden("powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps).Run()
}

const uninstKey = `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\` + appID

func regAdd(name, typ, val string) {
	hidden("reg.exe", "add", uninstKey, "/v", name, "/t", typ, "/d", val, "/f").Run()
}

func findBrowser() string {
	pf := []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LOCALAPPDATA")}
	rel := []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`}
	for _, r := range rel {
		for _, p := range pf {
			if p == "" {
				continue
			}
			f := filepath.Join(p, r)
			if _, err := os.Stat(f); err == nil {
				return f
			}
		}
	}
	return ""
}

func launch() {
	if b := findBrowser(); b != "" {
		c := exec.Command(b, "--app="+appURL, "--new-window")
		if c.Start() == nil {
			return
		}
	}
	// Edge·Chrome이 없으면 기본 브라우저로
	hidden("rundll32.exe", "url.dll,FileProtocolHandler", appURL).Start()
}

func copyFile(src, dst string) error {
	b, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	tmp := dst + ".new"
	if err := os.WriteFile(tmp, b, 0755); err != nil {
		return err
	}
	os.Remove(dst)
	return os.Rename(tmp, dst)
}

func install(self string) {
	if msg("서부AX를 이 PC에 설치할까요?\n\n• 바탕화면과 시작 메뉴에 서부AX 아이콘이 생깁니다.\n• 브라우저 주소창 없이 자기 창에서 열립니다.\n• 관리자 권한이 필요 없고, 사이트가 바뀌면 앱도 자동으로 최신입니다.", mbYesNo|mbIconQ) != idYes {
		return
	}
	dir := installDir()
	exe := filepath.Join(dir, exeName)
	ico := filepath.Join(dir, icoName)
	if err := os.MkdirAll(dir, 0755); err != nil {
		msg("설치 폴더를 만들지 못했습니다.\n"+err.Error(), mbOK|mbIconWarn)
		return
	}
	if !strings.EqualFold(self, exe) {
		if err := copyFile(self, exe); err != nil {
			msg("프로그램을 복사하지 못했습니다. 서부AX가 실행 중이면 닫고 다시 시도해 주세요.\n"+err.Error(), mbOK|mbIconWarn)
			return
		}
	}
	os.WriteFile(ico, icoData, 0644)
	if err := shortcuts(exe, ico, false); err != nil {
		msg("바로가기 아이콘을 만들지 못했습니다. 설치 폴더에서 직접 실행할 수 있습니다:\n"+exe, mbOK|mbIconWarn)
	}
	regAdd("DisplayName", "REG_SZ", appName)
	regAdd("DisplayVersion", "REG_SZ", version)
	regAdd("Publisher", "REG_SZ", publisher)
	regAdd("DisplayIcon", "REG_SZ", ico)
	regAdd("InstallLocation", "REG_SZ", dir)
	regAdd("URLInfoAbout", "REG_SZ", "https://sb-ax.vercel.app")
	regAdd("UninstallString", "REG_SZ", `"`+exe+`" --uninstall`)
	regAdd("NoModify", "REG_DWORD", "1")
	regAdd("NoRepair", "REG_DWORD", "1")
	regAdd("EstimatedSize", "REG_DWORD", "4096")
	msg("설치가 끝났습니다.\n바탕화면과 시작 메뉴의 서부AX 아이콘으로 실행하세요.\n\n지금 서부AX를 엽니다.", mbOK|mbIconInfo)
	launch()
}

func uninstall() {
	if msg("서부AX를 이 PC에서 제거할까요?\n(로그인 정보와 사이트 데이터는 브라우저에 그대로 남습니다.)", mbYesNo|mbIconQ) != idYes {
		return
	}
	dir := installDir()
	shortcuts("", "", true)
	hidden("reg.exe", "delete", uninstKey, "/f").Run()
	// 실행 중인 자기 자신은 바로 지울 수 없어 잠시 뒤 폴더를 지웁니다
	hidden("cmd.exe", "/c", fmt.Sprintf(`ping -n 3 127.0.0.1 >nul & rmdir /s /q "%s"`, dir)).Start()
	msg("서부AX를 제거했습니다.", mbOK|mbIconInfo)
}

func main() {
	self, _ := os.Executable()
	self, _ = filepath.Abs(self)
	for _, a := range os.Args[1:] {
		switch strings.ToLower(a) {
		case "--uninstall", "/uninstall":
			uninstall()
			return
		case "--install", "/install":
			install(self)
			return
		case "--version":
			msg(appName+" "+version, mbOK|mbIconInfo)
			return
		}
	}
	if strings.EqualFold(filepath.Dir(self), installDir()) {
		launch()
		return
	}
	install(self)
}
