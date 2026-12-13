using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

namespace Sandhya
{
    /// <summary>
    /// Native Windows UI Automation & Win32 input/window control agent.
    /// Incorporates lessons from Windows-MCP (AttachThreadInput, SendInput Unicode,
    /// Clipboard snapshot/paste, UIA tree traversal with cycle/budget guards).
    /// </summary>
    public class UiaAutomationAgent
    {
        #region Win32 P/Invoke
        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc enumProc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsZoomed(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out int processId);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool BringWindowToTop(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern bool AllowSetForegroundWindow(int dwProcessId);

        [DllImport("user32.dll")]
        private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();

        [DllImport("user32.dll")]
        private static extern IntPtr GetThreadDesktop(int dwThreadId);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern bool GetUserObjectInformation(IntPtr hObj, int nIndex, StringBuilder pvInfo, int nLength, out int lpnLengthNeeded);

        public string GetDesktopName()
        {
            try
            {
                IntPtr h = GetThreadDesktop((int)GetCurrentThreadId());
                var sb = new StringBuilder(256);
                int needed;
                if (GetUserObjectInformation(h, 2, sb, 256, out needed))
                    return sb.ToString();
            }
            catch { }
            return "Default";
        }

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        private static extern bool SetCursorPos(int X, int Y);

        [DllImport("user32.dll")]
        private static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

        [DllImport("user32.dll")]
        private static extern short VkKeyScan(char ch);

        [DllImport("user32.dll")]
        private static extern uint MapVirtualKey(uint uCode, uint uMapType);

        private const int SW_HIDE = 0;
        private const int SW_RESTORE = 9;
        private const int SW_MINIMIZE = 6;
        private const int SW_MAXIMIZE = 3;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_SHOWWINDOW = 0x0040;
        private static readonly IntPtr HWND_TOP = IntPtr.Zero;

        private const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
        private const uint MOUSEEVENTF_LEFTUP = 0x0004;
        private const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
        private const uint MOUSEEVENTF_RIGHTUP = 0x0010;

        private const int INPUT_KEYBOARD = 1;
        private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
        private const uint KEYEVENTF_KEYUP = 0x0002;
        private const uint KEYEVENTF_UNICODE = 0x0004;

        [StructLayout(LayoutKind.Sequential)]
        private struct INPUT
        {
            public int type;
            public InputUnion U;
        }

        [StructLayout(LayoutKind.Explicit)]
        private struct InputUnion
        {
            [FieldOffset(0)] public MOUSEINPUT mi;
            [FieldOffset(0)] public KEYBDINPUT ki;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MOUSEINPUT
        {
            public int dx;
            public int dy;
            public int mouseData;
            public uint dwFlags;
            public uint time;
            public UIntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct KEYBDINPUT
        {
            public ushort wVk;
            public ushort wScan;
            public uint dwFlags;
            public uint time;
            public UIntPtr dwExtraInfo;
        }
        #endregion

        private readonly int _ownPid = Process.GetCurrentProcess().Id;

        public List<WindowInfo> GetOpenWindows()
        {
            var result = new List<WindowInfo>();
            IntPtr fg = GetForegroundWindow();

            EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                if (!IsWindow(hWnd) || !IsWindowVisible(hWnd)) return true;
                int len = GetWindowTextLength(hWnd);
                if (len <= 0) return true;

                var sb = new StringBuilder(len + 1);
                GetWindowText(hWnd, sb, sb.Capacity);
                string title = sb.ToString().Trim();
                if (string.IsNullOrEmpty(title)) return true;

                int pid;
                GetWindowThreadProcessId(hWnd, out pid);
                if (pid == _ownPid) return true;

                string procName = "";
                try { procName = Process.GetProcessById(pid).ProcessName; } catch { }
                if (string.Equals(procName, "TextInputHost", StringComparison.OrdinalIgnoreCase)) return true;

                string status = IsIconic(hWnd) ? "Minimized" : (IsZoomed(hWnd) ? "Maximized" : "Normal");
                bool isBrowser = procName.Equals("msedge", StringComparison.OrdinalIgnoreCase) ||
                                 procName.Equals("chrome", StringComparison.OrdinalIgnoreCase) ||
                                 procName.Equals("firefox", StringComparison.OrdinalIgnoreCase) ||
                                 procName.Equals("brave", StringComparison.OrdinalIgnoreCase);

                result.Add(new WindowInfo
                {
                    Handle = hWnd.ToInt64(),
                    Title = title,
                    ProcessName = procName,
                    ProcessId = pid,
                    Status = status,
                    IsForeground = (hWnd == fg),
                    IsBrowser = isBrowser
                });
                return true;
            }, IntPtr.Zero);

            return result;
        }

        public WindowInfo GetForegroundWindowInfo()
        {
            IntPtr fg = GetForegroundWindow();
            if (fg == IntPtr.Zero) return null;
            List<WindowInfo> wins = GetOpenWindows();
            for (int i = 0; i < wins.Count; i++)
            {
                if (wins[i].Handle == fg.ToInt64()) return wins[i];
            }
            return wins.Count > 0 ? wins[0] : null;
        }

        public WindowInfo FindWindowByQuery(string query)
        {
            if (string.IsNullOrWhiteSpace(query)) return null;
            string q = query.Trim().ToLowerInvariant();
            List<WindowInfo> wins = GetOpenWindows();
            for (int i = 0; i < wins.Count; i++)
            {
                if (wins[i].Title.ToLowerInvariant().Contains(q) ||
                    wins[i].ProcessName.ToLowerInvariant().Contains(q))
                {
                    return wins[i];
                }
            }
            return null;
        }

        public bool BringWindowToTop(long handle)
        {
            IntPtr target = new IntPtr(handle);
            if (!IsWindow(target)) return false;

            if (IsIconic(target))
            {
                ShowWindow(target, SW_RESTORE);
                Thread.Sleep(120);
            }

            IntPtr fg = GetForegroundWindow();
            uint currentTid = GetCurrentThreadId();
            int dummy;
            uint fgTid = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out dummy) : 0;
            uint targetTid = GetWindowThreadProcessId(target, out dummy);

            AllowSetForegroundWindow(-1);
            bool attachedFg = false;
            bool attachedTarget = false;
            try
            {
                if (fgTid != 0 && fgTid != currentTid)
                    attachedFg = AttachThreadInput(currentTid, fgTid, true);
                if (targetTid != 0 && targetTid != currentTid && targetTid != fgTid)
                    attachedTarget = AttachThreadInput(currentTid, targetTid, true);

                SetForegroundWindow(target);
                BringWindowToTop(target);
                SetWindowPos(target, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
            }
            finally
            {
                if (attachedTarget) AttachThreadInput(currentTid, targetTid, false);
                if (attachedFg) AttachThreadInput(currentTid, fgTid, false);
            }

            Thread.Sleep(150);
            return GetForegroundWindow() == target;
        }

        public bool WindowStateAction(long handle, string action)
        {
            IntPtr hWnd = new IntPtr(handle);
            if (!IsWindow(hWnd)) return false;
            if (action == "minimize") return ShowWindow(hWnd, SW_MINIMIZE);
            if (action == "maximize")
            {
                BringWindowToTop(handle);
                return ShowWindow(hWnd, SW_MAXIMIZE);
            }
            if (action == "restore") return BringWindowToTop(handle);
            if (action == "close")
            {
                BringWindowToTop(handle);
                SendHotkey(new string[] { "alt", "f4" });
                return true;
            }
            return false;
        }

        public bool LaunchApp(AppEntry entry, out int launchedPid, out string error)
        {
            launchedPid = 0;
            error = null;
            try
            {
                if (entry.Kind == "settings" || entry.Kind == "uwp")
                {
                    var psi = new ProcessStartInfo
                    {
                        FileName = entry.Target,
                        UseShellExecute = true
                    };
                    Process p = Process.Start(psi);
                    if (p != null) launchedPid = p.Id;
                    return true;
                }

                var startInfo = new ProcessStartInfo
                {
                    FileName = entry.Target,
                    Arguments = entry.Arguments ?? "",
                    UseShellExecute = true
                };
                if (!string.IsNullOrEmpty(entry.WorkingDirectory) && Directory.Exists(entry.WorkingDirectory))
                {
                    startInfo.WorkingDirectory = entry.WorkingDirectory;
                }
                Process proc = Process.Start(startInfo);
                if (proc != null) launchedPid = proc.Id;
                return true;
            }
            catch (Exception ex)
            {
                error = ex.Message;
                return false;
            }
        }

        public bool LaunchTargetRaw(string target, string args)
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = target,
                    Arguments = args ?? "",
                    UseShellExecute = true
                };
                Process.Start(psi);
                return true;
            }
            catch
            {
                return false;
            }
        }

        public List<UiElementInfo> InspectForegroundUiElements(int maxElements)
        {
            var elements = new List<UiElementInfo>();
            IntPtr fg = GetForegroundWindow();
            if (fg == IntPtr.Zero) return elements;

            try
            {
                AutomationElement root = AutomationElement.FromHandle(fg);
                if (root == null) return elements;
                var visited = new HashSet<string>();
                TraverseUia(root, 0, 8, maxElements, visited, elements);
            }
            catch { }

            return elements;
        }

        private static void TraverseUia(AutomationElement node, int depth, int maxDepth, int maxElements, HashSet<string> visited, List<UiElementInfo> output)
        {
            if (node == null || depth > maxDepth || output.Count >= maxElements) return;

            try
            {
                int[] rid = node.GetRuntimeId();
                if (rid != null && rid.Length > 0)
                {
                    string key = string.Join(".", rid);
                    if (visited.Contains(key)) return;
                    visited.Add(key);
                }

                AutomationElement.AutomationElementInformation cur = node.Current;
                if (!cur.IsOffscreen && cur.IsEnabled)
                {
                    ControlType ct = cur.ControlType;
                    string ctName = ct != null ? ct.ProgrammaticName.Replace("ControlType.", "") : "";
                    string name = (cur.Name ?? "").Trim();
                    string autoId = (cur.AutomationId ?? "").Trim();

                    bool isInteresting =
                        ct == ControlType.Button ||
                        ct == ControlType.Edit ||
                        ct == ControlType.Document ||
                        ct == ControlType.MenuItem ||
                        ct == ControlType.TabItem ||
                        ct == ControlType.CheckBox ||
                        ct == ControlType.RadioButton ||
                        ct == ControlType.ComboBox ||
                        ct == ControlType.Hyperlink ||
                        ct == ControlType.ListItem;

                    if (isInteresting && (!string.IsNullOrEmpty(name) || !string.IsNullOrEmpty(autoId)))
                    {
                        System.Windows.Rect rect = cur.BoundingRectangle;
                        if (!rect.IsEmpty && rect.Width > 2 && rect.Height > 2)
                        {
                            object pat;
                            bool canInvoke = node.TryGetCurrentPattern(InvokePattern.Pattern, out pat);
                            bool canSetValue = node.TryGetCurrentPattern(ValuePattern.Pattern, out pat);
                            string val = "";
                            if (canSetValue)
                            {
                                try { val = ((ValuePattern)pat).Current.Value ?? ""; } catch { }
                            }

                            output.Add(new UiElementInfo
                            {
                                Index = output.Count + 1,
                                Name = name,
                                AutomationId = autoId,
                                ControlType = ctName,
                                Value = val.Length > 80 ? val.Substring(0, 80) : val,
                                IsEnabled = cur.IsEnabled,
                                CanInvoke = canInvoke,
                                CanSetValue = canSetValue,
                                Left = (int)rect.Left,
                                Top = (int)rect.Top,
                                Width = (int)rect.Width,
                                Height = (int)rect.Height
                            });
                        }
                    }
                }

                AutomationElement child = TreeWalker.ControlViewWalker.GetFirstChild(node);
                while (child != null && output.Count < maxElements)
                {
                    TraverseUia(child, depth + 1, maxDepth, maxElements, visited, output);
                    child = TreeWalker.ControlViewWalker.GetNextSibling(child);
                }
            }
            catch { }
        }

        public bool ClickUiElementByName(string query, out string matchedName)
        {
            matchedName = null;
            if (string.IsNullOrWhiteSpace(query)) return false;
            string q = query.Trim().ToLowerInvariant();

            IntPtr fg = GetForegroundWindow();
            if (fg == IntPtr.Zero) return false;

            try
            {
                AutomationElement root = AutomationElement.FromHandle(fg);
                if (root == null) return false;
                AutomationElementCollection all = root.FindAll(TreeScope.Descendants, Condition.TrueCondition);

                AutomationElement best = null;
                int bestScore = 0;
                for (int i = 0; i < all.Count && i < 400; i++)
                {
                    try
                    {
                        AutomationElement el = all[i];
                        if (el.Current.IsOffscreen || !el.Current.IsEnabled) continue;
                        string name = (el.Current.Name ?? "").Trim();
                        string nl = name.ToLowerInvariant();
                        if (string.IsNullOrEmpty(nl)) continue;

                        int s = nl == q ? 100 : (nl.StartsWith(q) ? 85 : (nl.Contains(q) ? 70 : 0));
                        if (s > bestScore)
                        {
                            bestScore = s;
                            best = el;
                            matchedName = name;
                        }
                    }
                    catch { }
                }

                if (best != null)
                {
                    object pat;
                    if (best.TryGetCurrentPattern(InvokePattern.Pattern, out pat))
                    {
                        ((InvokePattern)pat).Invoke();
                        return true;
                    }
                    if (best.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pat))
                    {
                        ((SelectionItemPattern)pat).Select();
                        return true;
                    }
                    System.Windows.Rect rect = best.Current.BoundingRectangle;
                    if (!rect.IsEmpty && rect.Width > 0 && rect.Height > 0)
                    {
                        int cx = (int)(rect.Left + rect.Width / 2.0);
                        int cy = (int)(rect.Top + rect.Height / 2.0);
                        ClickAt(cx, cy, false);
                        return true;
                    }
                }
            }
            catch { }
            return false;
        }

        public void ClickAt(int x, int y, bool rightClick)
        {
            SetCursorPos(x, y);
            Thread.Sleep(30);
            if (rightClick)
            {
                mouse_event(MOUSEEVENTF_RIGHTDOWN, 0, 0, 0, UIntPtr.Zero);
                Thread.Sleep(25);
                mouse_event(MOUSEEVENTF_RIGHTUP, 0, 0, 0, UIntPtr.Zero);
            }
            else
            {
                mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, UIntPtr.Zero);
                Thread.Sleep(25);
                mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, UIntPtr.Zero);
            }
        }

        public void TypeTextSmart(string text, bool pressEnterAfter)
        {
            if (string.IsNullOrEmpty(text)) return;

            if (text.Length >= 18 || text.Contains("\n"))
            {
                PasteViaClipboard(text);
            }
            else
            {
                SendUnicodeText(text);
            }

            if (pressEnterAfter)
            {
                Thread.Sleep(60);
                SendVirtualKey(0x0D, false);
            }
        }

        public void SendUnicodeText(string text)
        {
            for (int i = 0; i < text.Length; i++)
            {
                char ch = text[i];
                if (ch == '\r') continue;
                if (ch == '\n')
                {
                    SendVirtualKey(0x0D, false);
                    Thread.Sleep(15);
                    continue;
                }
                if (ch == '\t')
                {
                    SendVirtualKey(0x09, false);
                    Thread.Sleep(15);
                    continue;
                }

                INPUT[] inputs = new INPUT[2];
                inputs[0].type = INPUT_KEYBOARD;
                inputs[0].U.ki.wVk = 0;
                inputs[0].U.ki.wScan = (ushort)ch;
                inputs[0].U.ki.dwFlags = KEYEVENTF_UNICODE;

                inputs[1].type = INPUT_KEYBOARD;
                inputs[1].U.ki.wVk = 0;
                inputs[1].U.ki.wScan = (ushort)ch;
                inputs[1].U.ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;

                SendInput(2, inputs, Marshal.SizeOf(typeof(INPUT)));
                Thread.Sleep(12);
            }
        }

        private void PasteViaClipboard(string text)
        {
            Exception threadEx = null;
            var sta = new Thread(delegate()
            {
                try
                {
                    IDataObject prev = null;
                    try { prev = Clipboard.GetDataObject(); } catch { }

                    Clipboard.SetText(text, TextDataFormat.UnicodeText);
                    Thread.Sleep(50);
                    SendHotkey(new string[] { "ctrl", "v" });
                    Thread.Sleep(120);

                    if (prev != null)
                    {
                        try { Clipboard.SetDataObject(prev, true); } catch { }
                    }
                }
                catch (Exception ex) { threadEx = ex; }
            });
            sta.SetApartmentState(ApartmentState.STA);
            sta.Start();
            sta.Join(4000);

            if (threadEx != null)
            {
                SendUnicodeText(text);
            }
        }

        public void SendHotkey(string[] keys)
        {
            if (keys == null || keys.Length == 0) return;
            var vks = new List<ushort>();
            for (int i = 0; i < keys.Length; i++)
            {
                ushort vk = ResolveVirtualKey(keys[i]);
                if (vk != 0) vks.Add(vk);
            }
            if (vks.Count == 0) return;

            for (int i = 0; i < vks.Count; i++)
            {
                SendKeyEvent(vks[i], false);
                Thread.Sleep(20);
            }
            for (int i = vks.Count - 1; i >= 0; i--)
            {
                SendKeyEvent(vks[i], true);
                Thread.Sleep(20);
            }
        }

        public void SendVirtualKey(ushort vk, bool extended)
        {
            SendKeyEventInternal(vk, false, extended);
            Thread.Sleep(20);
            SendKeyEventInternal(vk, true, extended);
        }

        private static void SendKeyEvent(ushort vk, bool keyUp)
        {
            bool ext = (vk == 0x25 || vk == 0x26 || vk == 0x27 || vk == 0x28 ||
                        vk == 0x24 || vk == 0x23 || vk == 0x21 || vk == 0x22 ||
                        vk == 0x2D || vk == 0x2E || vk == 0x5B || vk == 0x5C);
            SendKeyEventInternal(vk, keyUp, ext);
        }

        private static void SendKeyEventInternal(ushort vk, bool keyUp, bool extended)
        {
            uint flags = 0;
            if (extended) flags |= KEYEVENTF_EXTENDEDKEY;
            if (keyUp) flags |= KEYEVENTF_KEYUP;

            INPUT[] inp = new INPUT[1];
            inp[0].type = INPUT_KEYBOARD;
            inp[0].U.ki.wVk = vk;
            inp[0].U.ki.wScan = (ushort)MapVirtualKey(vk, 0);
            inp[0].U.ki.dwFlags = flags;
            SendInput(1, inp, Marshal.SizeOf(typeof(INPUT)));
        }

        private static ushort ResolveVirtualKey(string name)
        {
            if (string.IsNullOrWhiteSpace(name)) return 0;
            string k = name.Trim().ToLowerInvariant();
            switch (k)
            {
                case "ctrl": case "control": return 0x11;
                case "alt": return 0x12;
                case "shift": return 0x10;
                case "win": case "windows": return 0x5B;
                case "enter": case "return": return 0x0D;
                case "tab": return 0x09;
                case "esc": case "escape": return 0x1B;
                case "space": return 0x20;
                case "backspace": return 0x08;
                case "delete": case "del": return 0x2E;
                case "home": return 0x24;
                case "end": return 0x23;
                case "up": return 0x26;
                case "down": return 0x28;
                case "left": return 0x25;
                case "right": return 0x27;
                case "f1": return 0x70; case "f2": return 0x71; case "f3": return 0x72; case "f4": return 0x73;
                case "f5": return 0x74; case "f6": return 0x75; case "f7": return 0x76; case "f8": return 0x77;
                case "f9": return 0x78; case "f10": return 0x79; case "f11": return 0x7A; case "f12": return 0x7B;
                case "volume_mute": return 0xAD;
                case "volume_down": return 0xAE;
                case "volume_up": return 0xAF;
                case "media_play_pause": return 0xB3;
                case "media_next": return 0xB0;
                case "media_prev": return 0xB1;
                default:
                    if (k.Length == 1)
                    {
                        short vk = VkKeyScan(k[0]);
                        return (ushort)(vk & 0xFF);
                    }
                    return 0;
            }
        }

        public byte[] CaptureScreenPng(int maxWidth)
        {
            try
            {
                Rectangle bounds = Screen.PrimaryScreen.Bounds;
                using (var bmp = new Bitmap(bounds.Width, bounds.Height))
                {
                    using (Graphics g = Graphics.FromImage(bmp))
                    {
                        g.CopyFromScreen(bounds.Location, Point.Empty, bounds.Size);
                    }

                    Bitmap toSave = bmp;
                    Bitmap resized = null;
                    if (maxWidth > 0 && bmp.Width > maxWidth)
                    {
                        int h = (int)Math.Round((double)bmp.Height * maxWidth / bmp.Width);
                        resized = new Bitmap(bmp, new Size(maxWidth, h));
                        toSave = resized;
                    }

                    using (var ms = new MemoryStream())
                    {
                        toSave.Save(ms, ImageFormat.Png);
                        if (resized != null) resized.Dispose();
                        return ms.ToArray();
                    }
                }
            }
            catch
            {
                return new byte[0];
            }
        }

        public string RunPowerShell(string script, int timeoutMs)
        {
            try
            {
                string encoded = Convert.ToBase64String(Encoding.Unicode.GetBytes(script));
                var psi = new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand " + encoded,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    StandardOutputEncoding = Encoding.UTF8
                };
                using (var p = Process.Start(psi))
                {
                    if (p == null) return "";
                    string outStr = p.StandardOutput.ReadToEnd();
                    p.WaitForExit(timeoutMs);
                    return (outStr ?? "").Trim();
                }
            }
            catch (Exception ex)
            {
                return "ERR: " + ex.Message;
            }
        }
    }
}
