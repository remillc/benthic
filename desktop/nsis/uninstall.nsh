; Benthic Bureau's Windows uninstaller (electron-builder NSIS, `build.nsis.include` in desktop/package.json).
;
; When the diver uninstalls the app (not when electron-updater runs the old uninstaller during an update), one question
; offers to delete the user data too: the logbook (`carnet`), the encrypted account and key files (*.bin), the settings and
; the caches, in %APPDATA%\benthic-desktop (Electron's userData, the package name), plus the updater's download cache in
; %LOCALAPPDATA%\benthic-desktop-updater. « No » is the default, and the answer of a silent uninstall (/S).
; The texts follow the uninstaller's language (French, French Canadian, German, Spanish, English otherwise).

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
    ${endIf}
    MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "$R8" /SD IDNO IDNO bc_keep_data
      RMDir /r "$APPDATA\benthic-desktop"
      RMDir /r "$LOCALAPPDATA\benthic-desktop-updater"
    bc_keep_data:
  ${endIf}
!macroend
