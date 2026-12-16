Unicode true
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!ifndef ROOT
!define ROOT ".."
!endif
!define APP "战舰机动助手"
!define VERSION "2.0.0"
!define BASE "$LOCALAPPDATA\Programs\FleetManeuver"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\FleetManeuver"
!define WV "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define HOME "https://github.com/zbwdashygo/wows-fleet-maneuver"
Name "${APP}"
Caption "${APP} · 安装"
UninstallCaption "卸载${APP}"
BrandingText "FleetManeuver   /   ${VERSION}"
OutFile "${ROOT}\dist\FleetManeuver-Setup-${VERSION}.exe"
RequestExecutionLevel user
ManifestDPIAware true
InstallDir "${BASE}"
Icon "${ROOT}\windows\wheel.ico"
UninstallIcon "${ROOT}\windows\wheel.ico"
SetCompressor /SOLID lzma
SetCompressorDictSize 8
CRCCheck on
XPStyle on
SetFont "Microsoft YaHei UI" 9
ShowInstDetails nevershow
ShowUninstDetails nevershow
AutoCloseWindow true
VIProductVersion "2.0.0.0"
VIAddVersionKey /LANG=2052 "ProductName" "${APP}"
VIAddVersionKey /LANG=2052 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=2052 "FileDescription" "${APP} · 离线安装包"
VIAddVersionKey /LANG=2052 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=2052 "LegalCopyright" "© 2026 FleetManeuver contributors"
Page custom SetupPage SaveOptions
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
LoadLanguageFile "${NSISDIR}\Contrib\Language files\SimpChinese.nlf"
InstallButtonText "一键安装(&I)"
UninstallText "将移除程序、离线页面和本次安装创建的快捷方式。$\r$\n收藏与最近查询会保留在本机。请先退出已安装的机动助手。"
Var nativeMode
Var startAfter
Var desktopLink
Var runToggle
Var desktopToggle
Var owningLink
Var target
Var caption
Var image
Var lock

!macro LockInstaller
  System::Call 'kernel32::CreateMutexW(p 0,i 0,w "Local\FleetManeuver.Setup.1")p.r0 ?e'
  Pop $1
  StrCpy $lock $0
  ${If} $1 = 183
    MessageBox MB_OK|MB_ICONINFORMATION "另一个安装或卸载窗口正在运行。" /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
!macroend

Function .onInit
  !insertmacro LockInstaller
  SetShellVarContext current
  StrCpy $INSTDIR "${BASE}"
  StrCpy $desktopLink 1
  StrCpy $startAfter 0
  StrCpy $nativeMode 0
  ReadRegStr $owningLink HKCU "${ARP}" "DesktopShortcut"
  ${If} ${FileExists} "$INSTDIR\*.*"
  ${AndIfNot} ${FileExists} "$INSTDIR\FleetManeuver.install"
    MessageBox MB_ICONSTOP|MB_OK "程序目录已被占用。为保护已有文件，安装已取消。$\r$\n$INSTDIR" /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
  ${If} ${RunningX64}
    SetRegView 32
    ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
    ${If} $0 >= 528040
      ReadRegStr $1 HKLM "${WV}" "pv"
      ${If} $1 == ""
        ReadRegStr $1 HKCU "${WV}" "pv"
      ${EndIf}
      ${If} $1 != ""
      ${AndIf} $1 != "0.0.0.0"
        StrCpy $nativeMode 1
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/WEB" $1
  ${IfNot} ${Errors}
    StrCpy $nativeMode 0
  ${EndIf}
  ClearErrors
FunctionEnd

Function SetupPage
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateIcon} 2% 5% 9% 16% ""
  Pop $1
  ${NSD_SetIconFromInstaller} $1 $image
  ${NSD_CreateLabel} 12% 2% 87% 14% "${APP}"
  Pop $1
  CreateFont $caption "Microsoft YaHei UI" 14 700
  SendMessage $1 ${WM_SETFONT} $caption 1
  SetCtlColors $1 095661 transparent
  ${NSD_CreateLabel} 12% 16% 87% 10% "机动速查    /    逐秒曲线    /    高级回放"
  Pop $1
  ${NSD_CreateHLine} 2% 27% 96% 1u ""
  Pop $1
  ${If} $nativeMode == 1
    StrCpy $2 "安装桌面版，内置离线数据。无需登录或配置环境。"
  ${Else}
    StrCpy $2 "使用默认浏览器打开离线版，无需额外安装组件。"
  ${EndIf}
  ${NSD_CreateLabel} 2% 33% 97% 10% "$2"
  Pop $1
  ${NSD_CreateLabel} 2% 45% 97% 10% "仅为当前用户安装，可从 Windows 设置中卸载。"
  Pop $1
  ${NSD_CreateLabel} 2% 57% 97% 15% "$INSTDIR"
  Pop $1
  SetCtlColors $1 52636E transparent
  ${NSD_CreateCheckbox} 2% 75% 96% 10% "创建桌面快捷方式"
  Pop $desktopToggle
  ${NSD_Check} $desktopToggle
  ${If} ${FileExists} "$DESKTOP\${APP}.lnk"
  ${AndIf} $owningLink != 1
    ${NSD_Uncheck} $desktopToggle
    ${NSD_SetText} $desktopToggle "已有同名快捷方式，保留原文件"
    EnableWindow $desktopToggle 0
  ${EndIf}
  ${NSD_CreateCheckbox} 2% 87% 96% 10% "安装完成后立即打开"
  Pop $runToggle
  ${NSD_Check} $runToggle
  nsDialogs::Show
  ${NSD_FreeIcon} $image
FunctionEnd

Function SaveOptions
  ${NSD_GetState} $runToggle $startAfter
  ${NSD_GetState} $desktopToggle $desktopLink
FunctionEnd

Section
  SetOutPath "$INSTDIR"
  FileOpen $0 "$INSTDIR\FleetManeuver.install" w
  FileWrite $0 "FleetManeuver ${VERSION}"
  FileClose $0
  File "${ROOT}\dist\FleetManeuver.exe"
  File "${ROOT}\dist\app.html"
  File "${ROOT}\windows\wheel.ico"
  File "/oname=LICENSE.txt" "${ROOT}\LICENSE"
  File "/oname=Sources.md" "${ROOT}\SOURCES.md"
  SetOutPath "$INSTDIR\Notices"
  File "${ROOT}\notices\pypinyin.txt"
  File "/oname=NSIS.txt" "${NSISDIR}\COPYING"
  File "/oname=WebView2-LICENSE.txt" "${ROOT}\.cache\webview2-1.0.4191.47\LICENSE.txt"
  File "/oname=WebView2-NOTICE.txt" "${ROOT}\.cache\webview2-1.0.4191.47\NOTICE.txt"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  StrCpy $target "$INSTDIR\app.html"
  ${If} $nativeMode == 1
    StrCpy $target "$INSTDIR\FleetManeuver.exe"
  ${EndIf}
  CreateDirectory "$SMPROGRAMS\${APP}"
  CreateShortCut "$SMPROGRAMS\${APP}\${APP}.lnk" "$target" "" "$INSTDIR\wheel.ico" 0
  CreateShortCut "$SMPROGRAMS\${APP}\离线网页版.lnk" "$INSTDIR\app.html" "" "$INSTDIR\wheel.ico" 0
  ${If} $desktopLink == 1
    ${IfNot} ${FileExists} "$DESKTOP\${APP}.lnk"
    ${OrIf} $owningLink == 1
      CreateShortCut "$DESKTOP\${APP}.lnk" "$target" "" "$INSTDIR\wheel.ico" 0
      StrCpy $owningLink 1
    ${EndIf}
  ${ElseIf} $owningLink == 1
    Delete "$DESKTOP\${APP}.lnk"
    StrCpy $owningLink 0
  ${EndIf}
  WriteRegStr HKCU "${ARP}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${ARP}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${ARP}" "DisplayIcon" "$INSTDIR\FleetManeuver.exe"
  WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${ARP}" "Publisher" "FleetManeuver contributors"
  WriteRegStr HKCU "${ARP}" "URLInfoAbout" "${HOME}"
  WriteRegStr HKCU "${ARP}" "DesktopShortcut" "$owningLink"
  WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${ARP}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${ARP}" "NoModify" 1
  WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${ARP}" "EstimatedSize" "$0"
SectionEnd

Function .onInstSuccess
  ${If} $startAfter == 1
    ExecShell "open" "$target"
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro LockInstaller
  SetShellVarContext current
  ReadRegStr $0 HKCU "${ARP}" "InstallLocation"
  ${If} $INSTDIR != $0
  ${OrIfNot} ${FileExists} "$INSTDIR\FleetManeuver.install"
    SetErrorLevel 4
    Abort
  ${EndIf}
FunctionEnd

Section "Uninstall"
  ClearErrors
  Delete "$INSTDIR\FleetManeuver.exe"
  ${If} ${Errors}
    MessageBox MB_ICONSTOP|MB_OK "请先关闭已安装的机动助手，再重新卸载。" /SD IDOK
    SetErrorLevel 5
    Abort
  ${EndIf}
  ReadRegStr $0 HKCU "${ARP}" "DesktopShortcut"
  ${If} $0 == 1
    Delete "$DESKTOP\${APP}.lnk"
  ${EndIf}
  Delete "$SMPROGRAMS\${APP}\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}\离线网页版.lnk"
  RMDir "$SMPROGRAMS\${APP}"
  Delete "$INSTDIR\Notices\pypinyin.txt"
  Delete "$INSTDIR\Notices\NSIS.txt"
  Delete "$INSTDIR\Notices\WebView2-LICENSE.txt"
  Delete "$INSTDIR\Notices\WebView2-NOTICE.txt"
  RMDir "$INSTDIR\Notices"
  Delete "$INSTDIR\app.html"
  Delete "$INSTDIR\wheel.ico"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\Sources.md"
  Delete "$INSTDIR\FleetManeuver.install"
  Delete "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "${ARP}"
  RMDir "$INSTDIR"
SectionEnd
