on run
  set projectPath to "/Users/daiki.miyasako/AI推進/01_active-projects/os-selector-tool"
  set launchCmd to "cd " & quoted form of projectPath & " && npm run app:start >/tmp/os-selector-tool-launch.log 2>&1 &"
  do shell script ("/bin/zsh -lc " & quoted form of launchCmd)
end run
