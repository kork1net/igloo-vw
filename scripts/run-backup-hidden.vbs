Option Explicit
If WScript.Arguments.Count <> 3 Then WScript.Quit 2
Dim shell, command, result
Set shell = CreateObject("WScript.Shell")
command = Quoted(WScript.Arguments(0)) & " " & Quoted(WScript.Arguments(1)) & " " & Quoted(WScript.Arguments(2))
result = shell.Run(command, 0, True)
WScript.Quit result

Function Quoted(value)
    Quoted = Chr(34) & Replace(value, Chr(34), Chr(34) & Chr(34)) & Chr(34)
End Function
