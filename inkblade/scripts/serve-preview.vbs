' 无窗口启动 inkblade 预览服务；由计划任务在登录时调用。
Option Explicit
Dim shell, root, node, vite, command
Set shell = CreateObject("WScript.Shell")
root = "D:\VSCodeProjects\toms_ai_idea\inkblade"
node = "C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
vite = root & "\node_modules\vite\bin\vite.js"
shell.CurrentDirectory = root
command = """" & node & """ """ & vite & """ preview --host 127.0.0.1 --port 4173 --strictPort"
Do
  shell.Run command, 0, True
  WScript.Sleep 5000
Loop
