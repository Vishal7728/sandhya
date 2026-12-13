using System;
using System.Collections.Generic;
using System.IO;
using System.Speech.Recognition;

namespace Sandhya
{
    /// <summary>
    /// Offline Windows Speech-to-Text engine backed by System.Speech.Recognition
    /// using both a high-precision laptop command grammar and free-form DictationGrammar.
    /// </summary>
    public class WindowsSttEngine
    {
        private readonly object _sttLock = new object();
        private readonly AppDiscoveryAgent _discovery;

        public WindowsSttEngine(AppDiscoveryAgent discovery)
        {
            _discovery = discovery;
        }

        public string TranscribeWav(byte[] wavBytes, out double confidence, out string engineNote)
        {
            confidence = 0.0;
            engineNote = "";
            if (wavBytes == null || wavBytes.Length < 100) return "";

            lock (_sttLock)
            {
                try
                {
                    // Stage 1: High-precision desktop Command Grammar first
                    Grammar cmdGrammar = BuildCommandGrammar();
                    string cmdText;
                    double cmdConf;
                    string cmdInfo;
                    if (RunRecognizer(wavBytes, cmdGrammar, out cmdText, out cmdConf, out cmdInfo) && cmdConf >= 0.45 && !string.IsNullOrWhiteSpace(cmdText))
                    {
                        confidence = cmdConf;
                        engineNote = cmdInfo + " [cmd]";
                        return cmdText;
                    }

                    // Stage 2: Combined Command + Dictation fallback for free-form requests
                    using (var rec = new SpeechRecognitionEngine())
                    {
                        try
                        {
                            Grammar g = BuildCommandGrammar();
                            g.Weight = 0.85f;
                            rec.LoadGrammar(g);
                        }
                        catch { }
                        try
                        {
                            var dictation = new DictationGrammar();
                            dictation.Weight = 0.25f;
                            rec.LoadGrammar(dictation);
                        }
                        catch { }

                        using (var ms = new MemoryStream(wavBytes))
                        {
                            rec.SetInputToWaveStream(ms);
                            var bestParts = new List<string>();
                            double confSum = 0;
                            int count = 0;
                            while (true)
                            {
                                RecognitionResult res = rec.Recognize();
                                if (res == null) break;
                                string t = (res.Text ?? "").Trim();
                                if (!string.IsNullOrEmpty(t))
                                {
                                    bestParts.Add(t);
                                    confSum += res.Confidence;
                                    count++;
                                }
                            }
                            if (count > 0)
                            {
                                confidence = confSum / count;
                                engineNote = (rec.RecognizerInfo != null ? rec.RecognizerInfo.Name : "Windows-STT") + " [dict]";
                                return string.Join(" ", bestParts.ToArray()).Trim();
                            }
                        }
                    }
                }
                catch (Exception ex)
                {
                    engineNote = ex.Message;
                }
            }
            return "";
        }

        private static bool RunRecognizer(byte[] wavBytes, Grammar grammar, out string text, out double conf, out string info)
        {
            text = "";
            conf = 0;
            info = "";
            using (var rec = new SpeechRecognitionEngine())
            {
                rec.LoadGrammar(grammar);
                using (var ms = new MemoryStream(wavBytes))
                {
                    rec.SetInputToWaveStream(ms);
                    var parts = new List<string>();
                    double sum = 0;
                    int cnt = 0;
                    while (true)
                    {
                        RecognitionResult res = rec.Recognize();
                        if (res == null) break;
                        string t = (res.Text ?? "").Trim();
                        if (!string.IsNullOrEmpty(t))
                        {
                            parts.Add(t);
                            sum += res.Confidence;
                            cnt++;
                        }
                    }
                    if (cnt > 0)
                    {
                        text = string.Join(" ", parts.ToArray()).Trim();
                        conf = sum / cnt;
                        info = rec.RecognizerInfo != null ? rec.RecognizerInfo.Name : "Windows-STT";
                        return true;
                    }
                }
            }
            return false;
        }

        private Grammar BuildCommandGrammar()
        {
            var appChoices = new Choices();
            var commonApps = new string[]
            {
                "notepad", "calculator", "paint", "word", "microsoft word", "excel", "powerpoint",
                "edge", "microsoft edge", "firefox", "browser", "vlc", "settings", "wifi settings",
                "bluetooth settings", "display settings", "sound settings", "file explorer", "explorer",
                "downloads", "desktop", "documents", "pictures", "videos", "task manager",
                "command prompt", "powershell", "control panel", "youtube", "google", "github", "gmail",
                "libreoffice", "steam", "onenote", "it", "this window"
            };
            appChoices.Add(commonApps);

            if (_discovery != null)
            {
                List<AppEntry> apps = _discovery.GetAllApps(false);
                int added = 0;
                for (int i = 0; i < apps.Count && added < 120; i++)
                {
                    string name = (apps[i].Name ?? "").Trim();
                    if (name.Length >= 2 && name.Length <= 32)
                    {
                        try { appChoices.Add(name); added++; } catch { }
                    }
                }
            }

            var openVerbs = new Choices("open", "launch", "start", "close", "minimize", "maximize", "switch to", "focus");
            var openBuilder = new GrammarBuilder();
            openBuilder.Append(openVerbs);
            openBuilder.Append(appChoices);

            var fixedCommands = new Choices(
                "what is the time",
                "what time is it",
                "what is the date",
                "check battery",
                "system status",
                "take a screenshot",
                "capture screen",
                "which apps are open",
                "what is on my screen",
                "minimize all",
                "show desktop",
                "volume up",
                "increase volume",
                "volume down",
                "decrease volume",
                "mute",
                "unmute",
                "pause",
                "play music",
                "next track",
                "previous track",
                "organize downloads",
                "who are you",
                "what can you do",
                "help me",
                "explain how you work"
            );

            var rootChoices = new Choices();
            rootChoices.Add(openBuilder);
            rootChoices.Add(fixedCommands);
            return new Grammar(rootChoices);
        }
    }
}
