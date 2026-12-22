; Benthic Desktop's Windows uninstaller (electron-builder NSIS, `build.nsis.include` in desktop/package.json).
;
; When the diver uninstalls the app (not when electron-updater runs the old uninstaller during an update), one question
; offers to delete the user data too: the logbook (`carnet`), the encrypted account and key files (*.bin), the settings and
; the caches, in %APPDATA%\benthic-desktop (Electron's userData, the package name), plus the updater's download cache in
; %LOCALAPPDATA%\benthic-desktop-updater. « No » is the default, and the answer of a silent uninstall (/S).
; The texts follow the uninstaller's language (French, French Canadian, German, Spanish, Japanese, Italian, Korean, Simplified Chinese, English otherwise).

!macro customUnInstall
  ${ifNot} ${isUpdated}
    ; Sign this device out first, whatever the answer below (to-do #369): the installed program ends the Benthic session on
    ; the server and removes the stored credentials (desktop/uninstall-sign-out.cjs; it exits by itself after 8 seconds at most).
    ; The logbook is not touched. Nothing here can stop the uninstall: a missing program or an error is ignored.
    ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --benthic-uninstall-sign-out' $R9
    ${endIf}
    StrCpy $R8 "Also delete all your Benthic data on this computer: your logbook, your accounts and your settings?$\r$\n$\r$\nExport your logbook first if you want to keep it. This cannot be undone."
    ${if} $LANGUAGE == 1036
    ${orIf} $LANGUAGE == 3084
      StrCpy $R8 "Supprimer aussi toutes vos données Benthic sur cet ordinateur : votre carnet, vos comptes et vos réglages ?$\r$\n$\r$\nExportez d’abord votre carnet si vous voulez le garder. Cette suppression est définitive."
    ${elseIf} $LANGUAGE == 1031
      StrCpy $R8 "Auch alle Benthic-Daten auf diesem Computer löschen: dein Logbuch, deine Konten und deine Einstellungen?$\r$\n$\r$\nExportiere dein Logbuch vorher, wenn du es behalten willst. Das lässt sich nicht rückgängig machen."
    ${elseIf} $LANGUAGE == 1034
    ${orIf} $LANGUAGE == 3082
      StrCpy $R8 "¿Borrar también todos tus datos de Benthic en este ordenador: tu diario, tus cuentas y tus ajustes?$\r$\n$\r$\nExporta antes tu diario si quieres conservarlo. No se puede deshacer."
    ${elseIf} $LANGUAGE == 1041
      StrCpy $R8 "このパソコンのBenthicのデータもすべて削除しますか？ログブック、アカウント、設定が消えます。$\r$\n$\r$\n残したい場合は、先にログブックをエクスポートしてください。この操作は元に戻せません。"
    ${elseIf} $LANGUAGE == 1040
      StrCpy $R8 "Eliminare anche tutti i dati di Benthic su questo computer: il tuo logbook, i tuoi account e le tue impostazioni?$\r$\n$\r$\nEsporta prima il tuo logbook se vuoi conservarlo. L’operazione non si può annullare."
    ${elseIf} $LANGUAGE == 1042
      StrCpy $R8 "이 컴퓨터의 Benthic 데이터를 모두 삭제할까요? 로그북, 계정, 설정이 지워집니다.$\r$\n$\r$\n보관하려면 먼저 로그북을 내보내세요. 이 작업은 되돌릴 수 없습니다."
    ${elseIf} $LANGUAGE == 2052
      StrCpy $R8 "是否同时删除此电脑上的所有 Benthic 数据：您的日志、账户和设置？$\r$\n$\r$\n如需保留日志，请先导出。此操作无法撤销。"
    ${endIf}
    MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "$R8" /SD IDNO IDNO bc_keep_data
      RMDir /r "$APPDATA\benthic-desktop"
      RMDir /r "$LOCALAPPDATA\benthic-desktop-updater"
    bc_keep_data:
  ${endIf}
!macroend
