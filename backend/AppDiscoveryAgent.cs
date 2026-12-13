using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32;

namespace Sandhya
{
    public class AppDiscoveryAgent
    {
        private readonly object _indexLock = new object();
        private List<AppEntry> _apps = new List<AppEntry>();
        private DateTime _lastIndexedUtc = DateTime.MinValue;

        public List<AppEntry> GetAllApps(bool forceRefresh)
        {
            lock (_indexLock)
            {
                if (!forceRefresh && _apps.Count > 0 && (DateTime.UtcNow - _lastIndexedUtc).TotalMinutes < 10)
                {
                    return new List<AppEntry>(_apps);
                }
            }

            var discovered = new List<AppEntry>();
            var seenKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            AddBuiltInEntries(discovered, seenKeys);
            ScanRegistryAppPaths(discovered, seenKeys);
            ScanStartMenuShortcuts(discovered, seenKeys);
            ScanStartAppsUwp(discovered, seenKeys);

            lock (_indexLock)
            {
                _apps = discovered;
                _lastIndexedUtc = DateTime.UtcNow;
                return new List<AppEntry>(_apps);
            }
        }

        public AppEntry FindBestApp(string query)
        {
            if (string.IsNullOrWhiteSpace(query)) return null;
            string q = NormalizeQuery(query);
            List<AppEntry> apps = GetAllApps(false);

            AppEntry best = null;
            int bestScore = 0;

            for (int i = 0; i < apps.Count; i++)
            {
                AppEntry app = apps[i];
                int score = ScoreAppMatch(q, app);
                if (score > bestScore)
                {
                    bestScore = score;
                    best = app;
                }
            }

            return bestScore >= 55 ? best : null;
        }

        public List<string> FindFiles(string query, int maxResults)
        {
            var results = new List<string>();
            if (string.IsNullOrWhiteSpace(query)) return results;

            string q = query.Trim().ToLowerInvariant();
            string[] roots = new string[]
            {
                Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads"),
                Environment.GetFolderPath(Environment.SpecialFolder.MyVideos),
                Environment.GetFolderPath(Environment.SpecialFolder.MyPictures),
                Environment.GetFolderPath(Environment.SpecialFolder.MyMusic)
            };

            var scored = new List<KeyValuePair<int, string>>();
            for (int r = 0; r < roots.Length; r++)
            {
                string root = roots[r];
                if (string.IsNullOrEmpty(root) || !Directory.Exists(root)) continue;
                try
                {
                    string[] files = Directory.GetFiles(root, "*", SearchOption.TopDirectoryOnly);
                    for (int f = 0; f < files.Length; f++)
                    {
                        string name = Path.GetFileName(files[f]).ToLowerInvariant();
                        if (name.Contains(q) || TokenOverlap(q, name) > 0)
                        {
                            int s = name == q ? 100 : (name.StartsWith(q) ? 90 : (name.Contains(q) ? 80 : 60));
                            scored.Add(new KeyValuePair<int, string>(s, files[f]));
                        }
                    }

                    string[] dirs = Directory.GetDirectories(root, "*", SearchOption.TopDirectoryOnly);
                    for (int d = 0; d < dirs.Length; d++)
                    {
                        string name = Path.GetFileName(dirs[d]).ToLowerInvariant();
                        if (name.Contains(q))
                        {
                            scored.Add(new KeyValuePair<int, string>(75, dirs[d]));
                        }
                    }
                }
                catch { }
            }

            scored.Sort(delegate(KeyValuePair<int, string> a, KeyValuePair<int, string> b)
            {
                int cmp = b.Key.CompareTo(a.Key);
                if (cmp != 0) return cmp;
                return File.GetLastWriteTimeUtc(b.Value).CompareTo(File.GetLastWriteTimeUtc(a.Value));
            });

            for (int i = 0; i < scored.Count && i < maxResults; i++)
            {
                results.Add(scored[i].Value);
            }
            return results;
        }

        private static string NormalizeQuery(string query)
        {
            string q = query.Trim().ToLowerInvariant();
            string[] prefixes = new string[] { "microsoft ", "ms ", "app ", "application ", "program ", "the " };
            for (int i = 0; i < prefixes.Length; i++)
            {
                if (q.StartsWith(prefixes[i])) q = q.Substring(prefixes[i].Length).Trim();
            }
            return q;
        }

        private static int ScoreAppMatch(string q, AppEntry app)
        {
            string name = (app.Name ?? "").ToLowerInvariant();
            if (name == q) return 100;
            if (app.Aliases != null)
            {
                for (int i = 0; i < app.Aliases.Count; i++)
                {
                    if (string.Equals(app.Aliases[i], q, StringComparison.OrdinalIgnoreCase)) return 98;
                }
            }
            if (name.StartsWith(q)) return 90;
            if (name.Contains(q)) return 82;
            if (q.Contains(name) && name.Length >= 3) return 78;

            if (app.Aliases != null)
            {
                for (int i = 0; i < app.Aliases.Count; i++)
                {
                    string al = app.Aliases[i].ToLowerInvariant();
                    if (al.Contains(q) || (q.Contains(al) && al.Length >= 3)) return 80;
                }
            }

            int overlap = TokenOverlap(q, name);
            if (overlap > 0) return 60 + Math.Min(20, overlap * 10);

            int dist = Levenshtein(q, name);
            int maxLen = Math.Max(q.Length, name.Length);
            if (maxLen > 0)
            {
                int sim = (int)Math.Round(100.0 * (1.0 - (double)dist / maxLen));
                if (sim >= 65) return sim;
            }
            return 0;
        }

        private static int TokenOverlap(string a, string b)
        {
            string[] ta = a.Split(new char[] { ' ', '-', '_', '.' }, StringSplitOptions.RemoveEmptyEntries);
            string[] tb = b.Split(new char[] { ' ', '-', '_', '.' }, StringSplitOptions.RemoveEmptyEntries);
            int count = 0;
            for (int i = 0; i < ta.Length; i++)
            {
                for (int j = 0; j < tb.Length; j++)
                {
                    if (ta[i] == tb[j] || (ta[i].Length >= 3 && tb[j].StartsWith(ta[i])))
                    {
                        count++;
                        break;
                    }
                }
            }
            return count;
        }

        private static int Levenshtein(string s, string t)
        {
            int n = s.Length, m = t.Length;
            if (n == 0) return m;
            if (m == 0) return n;
            int[] prev = new int[m + 1];
            int[] curr = new int[m + 1];
            for (int j = 0; j <= m; j++) prev[j] = j;
            for (int i = 1; i <= n; i++)
            {
                curr[0] = i;
                for (int j = 1; j <= m; j++)
                {
                    int cost = (s[i - 1] == t[j - 1]) ? 0 : 1;
                    curr[j] = Math.Min(Math.Min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
                }
                int[] tmp = prev; prev = curr; curr = tmp;
            }
            return prev[m];
        }

        private static void AddEntry(List<AppEntry> list, HashSet<string> seen, AppEntry entry)
        {
            if (entry == null || string.IsNullOrWhiteSpace(entry.Name) || string.IsNullOrWhiteSpace(entry.Target)) return;
            string key = entry.Name.Trim().ToLowerInvariant() + "|" + entry.Kind;
            if (seen.Contains(key)) return;
            seen.Add(key);
            entry.Id = Guid.NewGuid().ToString("N").Substring(0, 8);
            list.Add(entry);
        }

        private static void AddBuiltInEntries(List<AppEntry> list, HashSet<string> seen)
        {
            AddBuiltIn(list, seen, "Notepad", "notepad.exe", new string[] { "notepad", "notes", "text editor" });
            AddBuiltIn(list, seen, "Calculator", "calc.exe", new string[] { "calculator", "calc" });
            AddBuiltIn(list, seen, "Paint", "mspaint.exe", new string[] { "paint", "ms paint", "drawing" });
            AddBuiltIn(list, seen, "File Explorer", "explorer.exe", new string[] { "file explorer", "explorer", "files", "my computer", "this pc" });
            AddBuiltIn(list, seen, "Command Prompt", "cmd.exe", new string[] { "cmd", "command prompt", "terminal" });
            AddBuiltIn(list, seen, "PowerShell", "powershell.exe", new string[] { "powershell", "shell" });
            AddBuiltIn(list, seen, "Task Manager", "taskmgr.exe", new string[] { "task manager", "taskmgr" });
            AddBuiltIn(list, seen, "Control Panel", "control.exe", new string[] { "control panel" });
            AddBuiltIn(list, seen, "Snipping Tool", "snippingtool.exe", new string[] { "snipping tool", "screenshot tool" });
            AddBuiltIn(list, seen, "Microsoft Edge", "msedge.exe", new string[] { "edge", "browser", "microsoft edge", "internet" });
            AddBuiltIn(list, seen, "Mozilla Firefox", "firefox.exe", new string[] { "firefox", "mozilla" });
            AddBuiltIn(list, seen, "Microsoft Word", "winword.exe", new string[] { "word", "winword", "ms word", "document" });
            AddBuiltIn(list, seen, "Microsoft Excel", "excel.exe", new string[] { "excel", "spreadsheet" });
            AddBuiltIn(list, seen, "Microsoft PowerPoint", "powerpnt.exe", new string[] { "powerpoint", "slides", "presentation" });
            AddBuiltIn(list, seen, "Microsoft OneNote", "onenote.exe", new string[] { "onenote" });
            AddBuiltIn(list, seen, "VLC Media Player", @"C:\Program Files\VideoLAN\VLC\vlc.exe", new string[] { "vlc", "media player", "video player" });
            AddBuiltIn(list, seen, "LibreOffice", @"C:\Program Files\LibreOffice\program\soffice.exe", new string[] { "libreoffice", "writer" });
            AddBuiltIn(list, seen, "7-Zip File Manager", @"C:\Program Files\7-Zip\7zFM.exe", new string[] { "7zip", "7-zip", "zip" });
            AddBuiltIn(list, seen, "Steam", @"C:\Program Files (x86)\Steam\steam.exe", new string[] { "steam", "games" });

            // Windows Settings URIs
            AddSettings(list, seen, "Windows Settings", "ms-settings:", new string[] { "settings", "system settings" });
            AddSettings(list, seen, "Wi-Fi Settings", "ms-settings:network-wifi", new string[] { "wifi", "wi-fi", "wifi settings", "network" });
            AddSettings(list, seen, "Bluetooth Settings", "ms-settings:bluetooth", new string[] { "bluetooth", "bluetooth settings" });
            AddSettings(list, seen, "Display Settings", "ms-settings:display", new string[] { "display", "display settings", "brightness", "screen settings" });
            AddSettings(list, seen, "Sound Settings", "ms-settings:sound", new string[] { "sound", "audio settings", "volume settings" });
            AddSettings(list, seen, "Battery Settings", "ms-settings:powersleep", new string[] { "battery", "power settings", "sleep settings" });
            AddSettings(list, seen, "Installed Apps Settings", "ms-settings:appsfeatures", new string[] { "installed apps", "apps and features", "uninstall" });
            AddSettings(list, seen, "Windows Update", "ms-settings:windowsupdate", new string[] { "windows update", "updates" });
        }

        private static void AddBuiltIn(List<AppEntry> list, HashSet<string> seen, string name, string target, string[] aliases)
        {
            if (target.Contains("\\") && !File.Exists(target)) return;
            AddEntry(list, seen, new AppEntry
            {
                Name = name,
                Kind = "builtin",
                Target = target,
                Aliases = new List<string>(aliases)
            });
        }

        private static void AddSettings(List<AppEntry> list, HashSet<string> seen, string name, string uri, string[] aliases)
        {
            AddEntry(list, seen, new AppEntry
            {
                Name = name,
                Kind = "settings",
                Target = uri,
                Aliases = new List<string>(aliases)
            });
        }

        private static void ScanRegistryAppPaths(List<AppEntry> list, HashSet<string> seen)
        {
            RegistryKey[] roots = new RegistryKey[] { Registry.LocalMachine, Registry.CurrentUser };
            for (int r = 0; r < roots.Length; r++)
            {
                try
                {
                    using (RegistryKey baseKey = roots[r].OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths"))
                    {
                        if (baseKey == null) continue;
                        string[] subNames = baseKey.GetSubKeyNames();
                        for (int i = 0; i < subNames.Length; i++)
                        {
                            try
                            {
                                using (RegistryKey sub = baseKey.OpenSubKey(subNames[i]))
                                {
                                    if (sub == null) continue;
                                    string exePath = sub.GetValue(null) as string;
                                    if (string.IsNullOrWhiteSpace(exePath)) continue;
                                    exePath = exePath.Trim().Trim('"');
                                    exePath = Environment.ExpandEnvironmentVariables(exePath);
                                    if (!File.Exists(exePath)) continue;

                                    string friendly = Path.GetFileNameWithoutExtension(subNames[i]);
                                    AddEntry(list, seen, new AppEntry
                                    {
                                        Name = friendly,
                                        Kind = "registry",
                                        Target = exePath,
                                        WorkingDirectory = Path.GetDirectoryName(exePath),
                                        Aliases = new List<string> { friendly.ToLowerInvariant(), subNames[i].ToLowerInvariant() }
                                    });
                                }
                            }
                            catch { }
                        }
                    }
                }
                catch { }
            }
        }

        private static void ScanStartMenuShortcuts(List<AppEntry> list, HashSet<string> seen)
        {
            string[] dirs = new string[]
            {
                Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu),
                Environment.GetFolderPath(Environment.SpecialFolder.StartMenu)
            };

            for (int d = 0; d < dirs.Length; d++)
            {
                string dir = dirs[d];
                if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) continue;
                try
                {
                    string[] lnks = Directory.GetFiles(dir, "*.lnk", SearchOption.AllDirectories);
                    for (int i = 0; i < lnks.Length; i++)
                    {
                        string lnk = lnks[i];
                        string name = Path.GetFileNameWithoutExtension(lnk);
                        string lower = name.ToLowerInvariant();
                        if (lower.Contains("uninstall") || lower.Contains("readme") || lower.Contains("help") || lower.Contains("website"))
                            continue;

                        AddEntry(list, seen, new AppEntry
                        {
                            Name = name,
                            Kind = "shortcut",
                            Target = lnk,
                            Aliases = new List<string> { lower }
                        });
                    }
                }
                catch { }
            }
        }

        private static void ScanStartAppsUwp(List<AppEntry> list, HashSet<string> seen)
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -NonInteractive -Command \"Get-StartApps | ForEach-Object { $_.Name + '|' + $_.AppID }\"",
                    RedirectStandardOutput = true,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    StandardOutputEncoding = Encoding.UTF8
                };
                using (var proc = Process.Start(psi))
                {
                    if (proc == null) return;
                    string output = proc.StandardOutput.ReadToEnd();
                    proc.WaitForExit(6000);
                    string[] lines = output.Split(new char[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                    for (int i = 0; i < lines.Length; i++)
                    {
                        int sep = lines[i].IndexOf('|');
                        if (sep <= 0) continue;
                        string name = lines[i].Substring(0, sep).Trim();
                        string appId = lines[i].Substring(sep + 1).Trim();
                        if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(appId)) continue;

                        AddEntry(list, seen, new AppEntry
                        {
                            Name = name,
                            Kind = "uwp",
                            Target = "shell:AppsFolder\\" + appId,
                            Aliases = new List<string> { name.ToLowerInvariant() }
                        });
                    }
                }
            }
            catch { }
        }
    }
}
