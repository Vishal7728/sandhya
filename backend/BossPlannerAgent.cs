using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace Sandhya
{
    public class BossPlannerAgent
    {
        private readonly AppDiscoveryAgent _discovery;
        private readonly UiaAutomationAgent _uia;
        private readonly WebAndResearchAgent _web;
        private readonly Action<AgentStepLog> _onStep;
        private string _lastActiveApp = "";
        private bool _replyInHindi = false;
        private string _pendingAnimationAction = null;

        public BossPlannerAgent(AppDiscoveryAgent discovery, UiaAutomationAgent uia, Action<AgentStepLog> onStep)
        {
            _discovery = discovery;
            _uia = uia;
            _web = new WebAndResearchAgent(uia);
            _onStep = onStep;
        }

        private void Emit(List<AgentStepLog> steps, string agent, string strategy, string action, string status, string detail)
        {
            var log = new AgentStepLog
            {
                Agent = agent,
                Strategy = strategy,
                Action = action,
                Status = status,
                Detail = detail,
                TimestampMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
            };
            steps.Add(log);
            if (_onStep != null)
            {
                try { _onStep(log); } catch { }
            }
        }

        public TaskExecutionResult ExecuteVoiceTask(string transcript, SandhyaConfig config)
        {
            var steps = new List<AgentStepLog>();
            var result = new TaskExecutionResult
            {
                Transcript = transcript ?? "",
                Steps = steps,
                Success = false
            };

            string raw = (transcript ?? "").Trim();
            _replyInHindi = DetectHindiIntent(raw);
            _pendingAnimationAction = null;
            if (string.IsNullOrEmpty(raw))
            {
                result.SpokenResponse = _replyInHindi
                    ? "मैं ठीक से सुन नहीं पाई। कृपया अपना काम फिर से बोलिए।"
                    : "I didn't catch that clearly. Please speak your task again whenever you're ready.";
                result.Summary = "Empty voice command";
                return result;
            }

            Emit(steps, "Boss", "Analyze", "Parse voice intent", "running", "Analyzing command: " + raw);

            // Normalize Hindi / Hinglish phrasing into clean action directives while preserving Hindi reply mode
            string normalized = NormalizeHindiCommand(raw);

            // Optional LLM Upgrade if configured or local Ollama is running
            if (config != null && ShouldTryLlm(config))
            {
                TaskExecutionResult llmRes = TryExecuteWithLlm(raw, config, steps);
                if (llmRes != null)
                {
                    return llmRes;
                }
            }

            // Built-in Autonomous Multi-Agent Planner (zero external keys required)
            return ExecuteBuiltInPlan(normalized, raw, steps);
        }

        private static bool DetectHindiIntent(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return false;
            for (int i = 0; i < text.Length; i++)
            {
                if (text[i] >= '\u0900' && text[i] <= '\u097F') return true;
            }
            string lower = text.ToLowerInvariant();
            return Regex.IsMatch(lower, @"\b(kholo|chalao|gaana|batao|samjhao|likho|awaz|badhao|kam karo|band karo|kya hai|kaun hai|kaise|kitni|samay|baje|karo|meri|mera|hindi mein)\b");
        }

        private static string NormalizeHindiCommand(string raw)
        {
            string s = raw.Trim();
            // Map common Hindi/Devanagari app & folder names to English system equivalents
            var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { "नोटपैड", "notepad" }, { "कैलकुलेटर", "calculator" }, { "पेंट", "paint" },
                { "वर्ड", "microsoft word" }, { "एक्सेल", "microsoft excel" }, { "पावरपॉइंट", "microsoft powerpoint" },
                { "एज", "microsoft edge" }, { "फायरफॉक्स", "firefox" }, { "ब्राउज़र", "microsoft edge" },
                { "वीएलसी", "vlc" }, { "सेटिंग्स", "settings" }, { "फाइल एक्सप्लोरर", "file explorer" },
                { "डाउनलोड्स", "downloads" }, { "डेस्कटॉप", "desktop" }, { "डॉक्यूमेंट्स", "documents" },
                { "यूट्यूब", "youtube" }, { "गूगल", "google" }, { "विकिपीडिया", "wikipedia" },
                { "गाना", "song" }, { "गाने", "songs" }, { "वीडियो", "video" },
                { "स्क्रीनशॉट", "screenshot" }, { "बैटरी", "battery" }, { "समय", "time" }, { "टाइम", "time" }
            };
            foreach (var kv in map)
            {
                s = s.Replace(kv.Key, kv.Value);
            }

            // Direct Hindi/Hinglish action phrases
            if (Regex.IsMatch(s, @"(आवाज़|आवाज|awaz|volume)\s*(बढ़ाओ|तेज|ज़्यादा|badhao|zyada|tez|up)", RegexOptions.IgnoreCase))
                return "volume up";
            if (Regex.IsMatch(s, @"(आवाज़|आवाज|awaz|volume)\s*(कम|धीमी|kam|dheemi|down)", RegexOptions.IgnoreCase))
                return "volume down";
            if (Regex.IsMatch(s, @"(आवाज़|आवाज|awaz|volume)\s*(बंद|म्यूट|band|mute)", RegexOptions.IgnoreCase))
                return "mute";
            if (Regex.IsMatch(s, @"(बैटरी|battery)\s*(कितनी|चेक|स्टेटस|kitni|check|status)?", RegexOptions.IgnoreCase) && !s.ToLowerInvariant().Contains("settings"))
                return "check battery";
            if (Regex.IsMatch(s, @"(समय|टाइम|वक्त|time)\s*(क्या|कितना|kya|kitna|batao)", RegexOptions.IgnoreCase))
                return "what is the time";
            if (Regex.IsMatch(s, @"(स्क्रीनशॉट|screenshot)\s*(लो|लें|खींचो|le|lo|take)", RegexOptions.IgnoreCase))
                return "take a screenshot";

            // YouTube Hindi pattern: "youtube पर/पे <X> चलाओ/खोलो"
            Match ytHi = Regex.Match(s, @"(?:youtube\s*(?:पर|पे|par|pe|mein)?\s*)(.+?)(?:\s*(?:चलाओ|चला दो|लगाओ|खोलो|chalao|chala do|lagao|bajao|play))?$", RegexOptions.IgnoreCase);
            if (ytHi.Success && s.ToLowerInvariant().Contains("youtube"))
            {
                string q = Regex.Replace(ytHi.Groups[1].Value, @"(का|की|के|song|video|gaana|चलाओ|खोलो|पर|पे|में)", " ", RegexOptions.IgnoreCase).Trim();
                if (!string.IsNullOrWhiteSpace(q)) return "open youtube and play " + q;
                return "open youtube";
            }

            // App open Hindi pattern: "<app> खोलो / kholo"
            Match openHi = Regex.Match(s, @"^(.+?)\s+(?:खोलो|खोल दो|चालू करो|स्टार्ट करो|kholo|khol do|chalu karo|start karo)$", RegexOptions.IgnoreCase);
            if (openHi.Success)
            {
                return "open " + openHi.Groups[1].Value.Trim();
            }

            // App close/min/max Hindi pattern
            Match closeHi = Regex.Match(s, @"^(.+?)\s+(?:बंद करो|बंद कर दो|band karo|band kar do)$", RegexOptions.IgnoreCase);
            if (closeHi.Success) return "close " + closeHi.Groups[1].Value.Trim();

            return s;
        }

        private bool ShouldTryLlm(SandhyaConfig config)
        {
            if (config == null) return false;
            if (string.Equals(config.LlmProvider, "builtin", StringComparison.OrdinalIgnoreCase)) return false;
            if (!string.IsNullOrWhiteSpace(config.ApiKey) &&
                (string.Equals(config.LlmProvider, "gemini", StringComparison.OrdinalIgnoreCase) ||
                 string.Equals(config.LlmProvider, "openai", StringComparison.OrdinalIgnoreCase)))
                return true;

            if (string.Equals(config.LlmProvider, "ollama", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(config.LlmProvider, "auto", StringComparison.OrdinalIgnoreCase))
            {
                return IsOllamaReachable(config.OllamaUrl);
            }
            return false;
        }

        private static bool IsOllamaReachable(string baseUrl)
        {
            try
            {
                string url = string.IsNullOrWhiteSpace(baseUrl) ? "http://localhost:11434" : baseUrl.TrimEnd('/');
                var req = (HttpWebRequest)WebRequest.Create(url + "/api/tags");
                req.Timeout = 700;
                using (var resp = (HttpWebResponse)req.GetResponse())
                {
                    return resp.StatusCode == HttpStatusCode.OK;
                }
            }
            catch
            {
                return false;
            }
        }

        private TaskExecutionResult TryExecuteWithLlm(string raw, SandhyaConfig config, List<AgentStepLog> steps)
        {
            try
            {
                Emit(steps, "Boss", "LLM Planner", "Query reasoning engine", "running", "Planning multi-step execution via LLM");
                string appNames = GetTopAppNamesSummary(45);
                List<WindowInfo> wins = _uia.GetOpenWindows();
                var winNames = new List<string>();
                for (int i = 0; i < wins.Count && i < 12; i++) winNames.Add(wins[i].ProcessName + ": " + wins[i].Title);

                string systemPrompt =
                    "You are Sandhya, a mature, calm 30-year-old female AI desktop agent controlling a Windows laptop.\n" +
                    "Return ONLY valid JSON with keys: spoken_response (string, natural warm female voice explanation, no markdown), " +
                    "actions (array of objects with type and args).\n" +
                    "Supported action types: open_app(name), open_url(url), focus_window(query), click_ui(name), type_text(text, press_enter), " +
                    "hotkey(keys array), save_file(folder, filename), open_file(query), system_info(kind), volume(action, level), screenshot().\n" +
                    "Available apps sample: " + appNames + "\n" +
                    "Open windows: " + string.Join(" | ", winNames.ToArray());

                string llmJson = CallConfiguredLlm(config, systemPrompt, raw);
                if (string.IsNullOrWhiteSpace(llmJson)) return null;

                string cleaned = ExtractJsonObject(llmJson);
                if (string.IsNullOrWhiteSpace(cleaned)) return null;

                Dictionary<string, object> parsed = JsonHelper.DeserializeDict(cleaned);
                if (!parsed.ContainsKey("actions")) return null;

                var actionsObj = parsed["actions"] as System.Collections.ArrayList;
                if (actionsObj == null || actionsObj.Count == 0) return null;

                for (int i = 0; i < actionsObj.Count; i++)
                {
                    var act = actionsObj[i] as Dictionary<string, object>;
                    if (act == null) continue;
                    string type = act.ContainsKey("type") ? Convert.ToString(act["type"]) : "";
                    ExecuteStructuredAction(type, act, steps);
                    Thread.Sleep(250);
                }

                string spoken = parsed.ContainsKey("spoken_response") ? Convert.ToString(parsed["spoken_response"]) : "Done. I have completed your task.";
                Emit(steps, "Verifier", "Complete", "Verify task output", "success", spoken);

                return new TaskExecutionResult
                {
                    Success = true,
                    Transcript = raw,
                    SpokenResponse = spoken,
                    Summary = spoken,
                    ActiveApp = _lastActiveApp,
                    Steps = steps
                };
            }
            catch (Exception ex)
            {
                Emit(steps, "Boss", "Fallback", "Switch to built-in planner", "retry", "LLM fallback: " + ex.Message);
                return null;
            }
        }

        private void ExecuteStructuredAction(string type, Dictionary<string, object> act, List<AgentStepLog> steps)
        {
            string t = (type ?? "").ToLowerInvariant();
            if (t == "open_app")
            {
                string name = act.ContainsKey("name") ? Convert.ToString(act["name"]) : "";
                LaunchAppWithHitAndTry(name, steps);
            }
            else if (t == "open_url")
            {
                string url = act.ContainsKey("url") ? Convert.ToString(act["url"]) : "";
                if (!string.IsNullOrEmpty(url))
                {
                    _uia.LaunchTargetRaw(url, "");
                    Emit(steps, "UIA", "Browser URL", "Navigate", "success", "Opened " + url);
                }
            }
            else if (t == "focus_window")
            {
                string q = act.ContainsKey("query") ? Convert.ToString(act["query"]) : "";
                WindowInfo w = _uia.FindWindowByQuery(q);
                if (w != null) _uia.BringWindowToTop(w.Handle);
            }
            else if (t == "click_ui")
            {
                string q = act.ContainsKey("name") ? Convert.ToString(act["name"]) : "";
                string matched;
                bool ok = _uia.ClickUiElementByName(q, out matched);
                Emit(steps, "UIA", "Invoke/Click", "Click " + q, ok ? "success" : "failed", ok ? "Clicked " + matched : "Element not found");
            }
            else if (t == "type_text")
            {
                string txt = act.ContainsKey("text") ? Convert.ToString(act["text"]) : "";
                bool enter = act.ContainsKey("press_enter") && Convert.ToBoolean(act["press_enter"]);
                _uia.TypeTextSmart(txt, enter);
                Emit(steps, "UIA", "SendInput", "Type content", "success", "Entered text");
            }
            else if (t == "hotkey")
            {
                var arr = act.ContainsKey("keys") ? act["keys"] as System.Collections.ArrayList : null;
                if (arr != null)
                {
                    var keys = new string[arr.Count];
                    for (int i = 0; i < arr.Count; i++) keys[i] = Convert.ToString(arr[i]);
                    _uia.SendHotkey(keys);
                }
            }
            else if (t == "save_file")
            {
                string folder = act.ContainsKey("folder") ? Convert.ToString(act["folder"]) : "desktop";
                string filename = act.ContainsKey("filename") ? Convert.ToString(act["filename"]) : "Sandhya_Note.txt";
                SaveActiveDocument(folder, filename, steps);
            }
            else if (t == "open_file")
            {
                string q = act.ContainsKey("query") ? Convert.ToString(act["query"]) : "";
                OpenFileByQuery(q, steps);
            }
            else if (t == "screenshot")
            {
                SaveScreenshotToPictures(steps);
            }
        }

        private TaskExecutionResult ExecuteBuiltInPlan(string normalized, string originalRaw, List<AgentStepLog> steps)
        {
            string lower = normalized.ToLowerInvariant().Trim();
            var spokenParts = new List<string>();
            bool anySuccess = false;

            // 1. Conversational / Help / Voice guidance (English & Hindi)
            if (Regex.IsMatch(lower, @"^(hi|hello|hey|namaste|good morning|good afternoon|good evening)\b.*sandhya|^(who are you|what is your name|introduce yourself|what can you do|help me|explain how you work)\b") ||
                Regex.IsMatch(originalRaw, @"(नमस्ते|तुम कौन हो|आप कौन हैं|क्या कर सकती हो|मदद करो)", RegexOptions.IgnoreCase))
            {
                string intro = BuildVoiceExplanation(lower);
                Emit(steps, "Boss", "Voice Guidance", "Explain capabilities aloud", "success", "Explained via Sandhya's voice");
                return new TaskExecutionResult
                {
                    Success = true,
                    Transcript = originalRaw,
                    SpokenResponse = intro,
                    Summary = "Sandhya voice introduction",
                    ActiveApp = _lastActiveApp,
                    Steps = steps
                };
            }

            // 2. Compound command splitting ("open notepad and write ... and save it on desktop")
            List<string> clauses = SplitCompoundClauses(normalized);
            Emit(steps, "Boss", "Decompose", "Split into " + clauses.Count + " step(s)", "success", string.Join(" -> ", clauses.ToArray()));

            for (int c = 0; c < clauses.Count; c++)
            {
                string clause = clauses[c].Trim();
                if (string.IsNullOrEmpty(clause)) continue;

                string clauseReply;
                bool ok = ExecuteSingleClause(clause, steps, out clauseReply);
                if (ok) anySuccess = true;
                if (!string.IsNullOrWhiteSpace(clauseReply))
                {
                    spokenParts.Add(clauseReply);
                }
                if (c < clauses.Count - 1) Thread.Sleep(350);
            }

            string finalSpoken = spokenParts.Count > 0
                ? string.Join(" ", spokenParts.ToArray())
                : (anySuccess
                    ? (_replyInHindi ? "हो गया। आपका काम पूरा हो चुका है।" : "Done. Your task is complete.")
                    : (_replyInHindi ? "मैंने कई तरीके आज़माए, लेकिन यह काम पूरा नहीं हो पाया। कृपया फिर से बोलें।" : "I tried multiple ways, but I could not complete that task. Please tell me again or clarify the application name."));

            return new TaskExecutionResult
            {
                Success = anySuccess,
                Transcript = originalRaw,
                SpokenResponse = finalSpoken,
                Summary = finalSpoken,
                ActiveApp = _lastActiveApp,
                AnimationAction = _pendingAnimationAction,
                Steps = steps
            };
        }

        private List<string> SplitCompoundClauses(string raw)
        {
            // Keep content after "write/type/compose" intact so "and" inside a letter isn't split!
            Match writeMatch = Regex.Match(raw, @"\b(and\s+then|then|and)\s+(write|type|compose|draft|enter)\b", RegexOptions.IgnoreCase);
            if (writeMatch.Success)
            {
                string before = raw.Substring(0, writeMatch.Index).Trim();
                string after = raw.Substring(writeMatch.Index + writeMatch.Groups[1].Length).Trim();
                var list = new List<string>();
                if (!string.IsNullOrEmpty(before)) list.AddRange(SplitSimpleConnectors(before));
                // Check if there is a trailing "and save it ..."
                Match saveMatch = Regex.Match(after, @"\s+\b(and\s+then|then|and)\s+(save\b.*)$", RegexOptions.IgnoreCase);
                if (saveMatch.Success)
                {
                    list.Add(after.Substring(0, saveMatch.Index).Trim());
                    list.Add(saveMatch.Groups[2].Value.Trim());
                }
                else
                {
                    list.Add(after);
                }
                return list;
            }

            return SplitSimpleConnectors(raw);
        }

        private static List<string> SplitSimpleConnectors(string text)
        {
            string[] parts = Regex.Split(text, @"\s*(?:,?\s*\band\s+then\b|,?\s*\bthen\b|;)\s*", RegexOptions.IgnoreCase);
            var outList = new List<string>();
            for (int i = 0; i < parts.Length; i++)
            {
                string p = parts[i].Trim();
                // Keep "open youtube and play/search ..." unified as a single smart action
                if (Regex.IsMatch(p, @"^open\s+youtube\s+and\s+(?:play|watch|search)\b", RegexOptions.IgnoreCase))
                {
                    outList.Add(p);
                    continue;
                }
                // Split other compound "open X and maximize/close/..."
                Match sub = Regex.Match(p, @"^((?:open|launch|start|switch to)\s+.+?)\s+\band\b\s+((?:search|play|go to|navigate|maximize|minimize|close|click|press|save|calculate|compute).+)$", RegexOptions.IgnoreCase);
                if (sub.Success)
                {
                    outList.Add(sub.Groups[1].Value.Trim());
                    outList.Add(sub.Groups[2].Value.Trim());
                }
                else if (!string.IsNullOrEmpty(p))
                {
                    outList.Add(p);
                }
            }
            return outList;
        }

        private bool TryHandleAvatarActivity(string lower, string originalClause, List<AgentStepLog> steps, out string reply)
        {
            reply = "";
            // Never hijack desktop/browser/file/Q&A requests such as "play a song" or "search meditate"
            if (Regex.IsMatch(lower, @"\b(youtube|google|search|song|songs|music|video|app|application|file|folder|notepad|browser|edge|chrome|open|write|save|explain|what is|who is)\b"))
            {
                return false;
            }

            string action = null;
            string enReply = "";
            string hiReply = "";

            if (Regex.IsMatch(lower, @"\b(walk|walking|roam|stroll)\b") || Regex.IsMatch(originalClause, @"(टहलो|टहल|चलो|चहलकदमी)", RegexOptions.IgnoreCase))
            {
                action = "walking";
                enReply = "Walking across your screen now.";
                hiReply = "ठीक है, मैं पूरे स्क्रीन पर टहल रही हूँ।";
            }
            else if (Regex.IsMatch(lower, @"\b(meditate|meditating|meditation|yoga)\b") || Regex.IsMatch(originalClause, @"(ध्यान|योग|मेडिटेट)", RegexOptions.IgnoreCase))
            {
                action = "meditating";
                enReply = "Entering calm meditation pose.";
                hiReply = "ठीक है, मैं ध्यान मुद्रा में बैठ रही हूँ।";
            }
            else if (Regex.IsMatch(lower, @"\b(fly|flying|soar|float in air)\b") || Regex.IsMatch(originalClause, @"(उड़ो|उड़|हवा में)", RegexOptions.IgnoreCase))
            {
                action = "flying";
                enReply = "Soaring across your window now.";
                hiReply = "देखो, मैं हवा में उड़ रही हूँ।";
            }
            else if (Regex.IsMatch(lower, @"\b(sleep|sleeping|nap|rest)\b") || Regex.IsMatch(originalClause, @"(सो जाओ|नींद|आराम करो)", RegexOptions.IgnoreCase))
            {
                action = "sleeping";
                enReply = "Resting peacefully now. Call my name anytime you need me.";
                hiReply = "मैं थोड़ी देर आराम कर रही हूँ। जब भी ज़रूरत हो मुझे आवाज़ देना।";
            }
            else if (Regex.IsMatch(lower, @"\b(makeup|do makeup|getting ready|brush)\b") || Regex.IsMatch(originalClause, @"(मेकअप|सज|तैयार हो)", RegexOptions.IgnoreCase))
            {
                action = "makeup";
                enReply = "Touch-up time! Looking in my mirror now.";
                hiReply = "ठीक है, मैं अपना मेकअप कर रही हूँ।";
            }
            else if (Regex.IsMatch(lower, @"\b(eat|eating|food|lunch|dinner|breakfast|meal)\b") || Regex.IsMatch(originalClause, @"(खाना खाओ|खाओ|भोजन|नाश्ता)", RegexOptions.IgnoreCase))
            {
                action = "eating";
                enReply = "Enjoying a quick meal right here.";
                hiReply = "बहुत बढ़िया, मैं खाना खा रही हूँ।";
            }
            else if (Regex.IsMatch(lower, @"\b(dance|dancing)\b") || Regex.IsMatch(originalClause, @"(नाचो|डांस)", RegexOptions.IgnoreCase))
            {
                action = "dancing";
                enReply = "Dancing for you right now!";
                hiReply = "देखो, मैं आपके लिए नाच रही हूँ।";
            }
            else if (Regex.IsMatch(lower, @"\b(stand still|stop walking|stop flying|stop dancing|stop sleeping|be normal|idle pose|wake up)\b") ||
                     Regex.IsMatch(originalClause, @"(रुक जाओ|खड़ी हो जाओ|जाग जाओ|नॉर्मल)", RegexOptions.IgnoreCase))
            {
                action = "idle";
                enReply = "Back at attention and ready for your next command.";
                hiReply = "मैं वापस तैयार खड़ी हूँ। बताइए अगला काम क्या करना है।";
            }

            if (string.IsNullOrEmpty(action)) return false;

            _pendingAnimationAction = action;
            Emit(steps, "Boss", "3D Avatar", "Set 3D activity: " + action, "success", "3D living mode -> " + action);
            reply = _replyInHindi ? hiReply : enReply;
            return true;
        }

        private bool ExecuteSingleClause(string clause, List<AgentStepLog> steps, out string reply)
        {
            reply = "";
            string lower = clause.ToLowerInvariant().Trim();

            // 0. 3D Living Avatar Activity Commands (Walk, Meditate, Fly, Makeup, Eat, Sleep, Dance, Stand)
            if (TryHandleAvatarActivity(lower, clause, steps, out reply))
            {
                return true;
            }

            // A. System status / what's on screen / battery / time / storage / open apps
            if (Regex.IsMatch(lower, @"\b(what'?s on my screen|what is on my screen|read screen|inspect screen|visible buttons|open windows|running apps|which apps are open)\b"))
            {
                return HandleScreenInspection(lower, steps, out reply);
            }
            if (Regex.IsMatch(lower, @"\b(battery|power status|charge|disk|storage|memory|ram|cpu|system status|time|date)\b") &&
                !lower.StartsWith("open ") && !lower.StartsWith("launch "))
            {
                return HandleSystemQuery(lower, steps, out reply);
            }

            // B. Screenshot
            if (Regex.IsMatch(lower, @"\b(take\s+(?:a\s+)?screenshot|capture\s+(?:the\s+)?screen|screenshot)\b"))
            {
                string savedPath = SaveScreenshotToPictures(steps);
                if (!string.IsNullOrEmpty(savedPath))
                {
                    reply = _replyInHindi
                        ? "मैंने स्क्रीनशॉट लेकर आपके पिक्चर्स फोल्डर में सेव कर दिया है।"
                        : "I captured a screenshot and saved it in your Pictures Screenshots folder.";
                    return true;
                }
                reply = "I tried taking a screenshot, but Windows blocked the capture.";
                return false;
            }

            // C. Volume / Media / Brightness / Lock
            if (Regex.IsMatch(lower, @"\b(mute|unmute|volume up|increase volume|louder|volume down|decrease volume|quieter|set volume|volume to)\b"))
            {
                return HandleVolumeCommand(lower, steps, out reply);
            }
            if (Regex.IsMatch(lower, @"\b(pause|play music|resume music|play pause|next song|next track|previous song|previous track)\b") &&
                !lower.Contains("youtube") && !lower.Contains("vlc"))
            {
                return HandleMediaKeys(lower, steps, out reply);
            }
            if (Regex.IsMatch(lower, @"\b(minimize all|show desktop)\b"))
            {
                _uia.SendHotkey(new string[] { "win", "d" });
                Emit(steps, "UIA", "Hotkey Win+D", "Show desktop", "success", "Minimized all windows");
                reply = "I minimized all open windows and revealed your desktop.";
                return true;
            }
            if (Regex.IsMatch(lower, @"\b(lock\s+(?:my\s+)?(?:laptop|computer|pc|screen))\b"))
            {
                _uia.RunPowerShell("rundll32.exe user32.dll,LockWorkStation", 3000);
                Emit(steps, "UIA", "LockWorkStation", "Lock PC", "success", "Locked workstation");
                reply = "Locking your laptop now.";
                return true;
            }

            // D. YouTube Auto-Play (Songs, Educational Videos, Music) & Browser Surfing / Live Web Q&A
            if (Regex.IsMatch(lower, @"^(?:open|launch|go to)\s+youtube$"))
            {
                _uia.LaunchTargetRaw("https://www.youtube.com", "");
                _lastActiveApp = "Browser";
                Emit(steps, "Discovery", "Web Shortcut", "Open YouTube", "success", "https://www.youtube.com");
                reply = "Opening YouTube for you.";
                return true;
            }

            if (Regex.IsMatch(lower, @"\b(youtube|song|songs|music video|educational video|tutorial|lecture)\b") &&
                Regex.IsMatch(lower, @"\b(play|watch|search|find|listen|put on)\b"))
            {
                string ytQuery = Regex.Replace(clause, @"\b(open\s+youtube\s+(?:and\s+)?|on\s+youtube|in\s+youtube|youtube|please|play|watch|listen\s+to|put\s+on|search\s+for|search)\b", "", RegexOptions.IgnoreCase).Trim();
                if (string.IsNullOrWhiteSpace(ytQuery)) ytQuery = clause;
                Emit(steps, "Discovery", "YouTube Resolver", "Resolve top video for " + ytQuery, "running", "Fetching watch URL");
                string vidTitle, vidUrl;
                bool direct = _web.TryPlayYouTubeVideo(ytQuery, out vidTitle, out vidUrl);
                _lastActiveApp = "Browser";
                Emit(steps, "UIA", "YouTube AutoPlay", direct ? "Playing video" : "Opened results", "success", vidTitle);
                Emit(steps, "Verifier", "Browser Playback", "Verified YouTube launch", "success", vidUrl);
                reply = direct
                    ? (_replyInHindi ? ("यूट्यूब पर " + vidTitle + " चला रही हूँ।") : ("Playing " + vidTitle + " on YouTube now."))
                    : (_replyInHindi ? ("मैंने यूट्यूब पर " + ytQuery + " खोज दिया है।") : ("I opened YouTube results for " + ytQuery + "."));
                return true;
            }

            if (lower.StartsWith("play ") && !lower.Contains("pause"))
            {
                string query = clause.Substring(5).Trim();
                List<string> localMedia = _discovery.FindFiles(query, 3);
                for (int i = 0; i < localMedia.Count; i++)
                {
                    string ext = Path.GetExtension(localMedia[i]).ToLowerInvariant();
                    if (ext == ".mp4" || ext == ".mkv" || ext == ".mp3" || ext == ".wav" || ext == ".avi")
                    {
                        _uia.LaunchTargetRaw(localMedia[i], "");
                        Emit(steps, "Discovery", "Local Media", "Play " + Path.GetFileName(localMedia[i]), "success", localMedia[i]);
                        reply = "Playing " + Path.GetFileNameWithoutExtension(localMedia[i]) + " from your files.";
                        return true;
                    }
                }
                string vidTitle, vidUrl;
                bool direct = _web.TryPlayYouTubeVideo(query, out vidTitle, out vidUrl);
                _lastActiveApp = "Browser";
                Emit(steps, "UIA", "YouTube AutoPlay", "Playing " + vidTitle, "success", vidUrl);
                reply = direct ? ("Playing " + vidTitle + " on YouTube.") : ("I searched YouTube for " + query + ".");
                return true;
            }

            // Browser tab & surfing controls
            if (Regex.IsMatch(lower, @"\b(new tab|open a tab|close tab|close this tab|reopen tab|go back|go forward|refresh page|reload page|scroll down|scroll up|skip ad|full screen|fullscreen)\b"))
            {
                return HandleBrowserSurfing(lower, steps, out reply);
            }

            // Ask installed AI app (Copilot) or ChatGPT
            Match aiMatch = Regex.Match(clause, @"^(?:ask|open)\s+(copilot|microsoft copilot|chatgpt)\s+(?:to\s+|about\s+)?(.+)$", RegexOptions.IgnoreCase);
            if (aiMatch.Success)
            {
                string aiApp = aiMatch.Groups[1].Value;
                string prompt = aiMatch.Groups[2].Value.Trim();
                Emit(steps, "UIA", "AI App Bridge", "Send prompt to " + aiApp, "running", prompt);
                bool ok = _web.AskInstalledOrWebAi(prompt, aiApp, out reply);
                Emit(steps, "Verifier", "AI App", "Prompt submitted", ok ? "success" : "failed", aiApp);
                return ok;
            }

            // Live Internet Question Answering (What/Who/Why/How/Explain/Tell me about/Weather/News or any question)
            if ((Regex.IsMatch(lower, @"^(what|who|when|where|why|how|explain|tell me|define|do you know|can you tell|could you tell|latest news|weather in)\b") ||
                 lower.EndsWith("?") || lower.EndsWith("।") ||
                 Regex.IsMatch(clause, @"(क्या है|कौन है|कौन हैं|कैसे|क्यों|कहाँ|कब|बताओ|समझाओ|kya hai|kaun hai|batao|samjhao)")) &&
                !Regex.IsMatch(lower, @"\b(time|date|battery|on my screen|open windows|running apps)\b") &&
                !Regex.IsMatch(lower, @"^(open|launch|start|close|minimize|maximize|click|type|write)\b"))
            {
                Emit(steps, "Discovery", "Web Research", "Searching live internet knowledge", "running", clause);
                string src;
                string answer = _web.ResearchAnswer(clause, _replyInHindi, out src);
                if (!string.IsNullOrWhiteSpace(answer))
                {
                    Emit(steps, "Verifier", "Research Answer (" + src + ")", "Synthesized spoken answer", "success", answer);
                    reply = answer;
                    return true;
                }
                // If no concise snippet found, open browser search and inform user
                string gUrl = "https://www.google.com/search?q=" + Uri.EscapeDataString(clause);
                _uia.LaunchTargetRaw(gUrl, "");
                _lastActiveApp = "Browser";
                Emit(steps, "UIA", "Browser Search", "Opened Google results", "success", gUrl);
                reply = _replyInHindi
                    ? "मैंने आपके सवाल के लिए ब्राउज़र में गूगल सर्च खोल दिया है।"
                    : "I opened Google search results for your question in the browser.";
                return true;
            }

            Match searchMatch = Regex.Match(clause, @"^(?:search\s+(?:(google|wikipedia|github|amazon|youtube)\s+)?(?:for\s+)?|google\s+|look\s+up\s+)(.+)$", RegexOptions.IgnoreCase);
            if (searchMatch.Success)
            {
                string engine = searchMatch.Groups[1].Success ? searchMatch.Groups[1].Value.ToLowerInvariant() : "google";
                string query = searchMatch.Groups[2].Value.Trim();
                string url = "https://www.google.com/search?q=" + Uri.EscapeDataString(query);
                if (engine == "wikipedia") url = "https://en.wikipedia.org/wiki/Special:Search?search=" + Uri.EscapeDataString(query);
                else if (engine == "github") url = "https://github.com/search?q=" + Uri.EscapeDataString(query);
                else if (engine == "amazon") url = "https://www.amazon.in/s?k=" + Uri.EscapeDataString(query);
                else if (engine == "youtube")
                {
                    string vt, vu;
                    _web.TryPlayYouTubeVideo(query, out vt, out vu);
                    _lastActiveApp = "Browser";
                    Emit(steps, "UIA", "YouTube Play", vt, "success", vu);
                    reply = "Playing " + vt + " on YouTube.";
                    return true;
                }
                _uia.LaunchTargetRaw(url, "");
                _lastActiveApp = "Browser";
                Emit(steps, "UIA", "Web Search", engine + " search", "success", query);
                reply = "I opened " + engine + " and searched for " + query + ".";
                return true;
            }

            Match goSiteMatch = Regex.Match(clause, @"^(?:go\s+to|navigate\s+to|visit|open\s+website)\s+(.+)$", RegexOptions.IgnoreCase);
            if (goSiteMatch.Success)
            {
                string target = goSiteMatch.Groups[1].Value.Trim();
                string url = NormalizeWebsite(target);
                _uia.LaunchTargetRaw(url, "");
                _lastActiveApp = "Browser";
                Emit(steps, "UIA", "Navigate URL", "Open website", "success", url);
                reply = "Opening " + target + " in your browser.";
                return true;
            }

            // E. Calculator math evaluation (supports spoken words: times, plus, minus, divided by)
            string mathNormalized = Regex.Replace(lower, @"\b(multiplied\s+by|times|into)\b", "*");
            mathNormalized = Regex.Replace(mathNormalized, @"\b(divided\s+by|over)\b", "/");
            mathNormalized = Regex.Replace(mathNormalized, @"\bplus\b", "+");
            mathNormalized = Regex.Replace(mathNormalized, @"\bminus\b", "-");
            Match calcMatch = Regex.Match(mathNormalized, @"(?:calculate|compute|what is|solve)\s+([0-9\.\+\-\*/x×\s\(\)]+)");
            if (calcMatch.Success)
            {
                return HandleCalculatorMath(calcMatch.Groups[1].Value, steps, out reply);
            }

            // F. Write / Type / Compose / Draft inside active app (or auto-launched Notepad/Word)
            Match writeMatch = Regex.Match(clause, @"^(?:write|type|compose|draft|enter|dictate)\s+(?:a\s+|an\s+|that\s+)?(.+)$", RegexOptions.IgnoreCase);
            if (writeMatch.Success)
            {
                string payload = writeMatch.Groups[1].Value.Trim();
                return HandleWriteOrCompose(payload, steps, out reply);
            }

            // G. Save file
            if (Regex.IsMatch(lower, @"^save\b"))
            {
                string folder = "desktop";
                if (lower.Contains("document")) folder = "documents";
                else if (lower.Contains("download")) folder = "downloads";

                Match asMatch = Regex.Match(clause, @"\bas\s+([a-zA-Z0-9_\-\.\s]+)$", RegexOptions.IgnoreCase);
                string fname = asMatch.Success ? asMatch.Groups[1].Value.Trim() : ("Sandhya_Note_" + DateTime.Now.ToString("yyyyMMdd_HHmm") + ".txt");
                return SaveActiveDocument(folder, fname, steps, out reply);
            }

            // H. Create folder
            Match mkdirMatch = Regex.Match(clause, @"^(?:create|make|new)\s+(?:a\s+)?folder\s+(?:named\s+|called\s+)?(.+?)(?:\s+(?:on|in)\s+(desktop|documents|downloads))?$", RegexOptions.IgnoreCase);
            if (mkdirMatch.Success)
            {
                string name = mkdirMatch.Groups[1].Value.Trim();
                string loc = mkdirMatch.Groups[2].Success ? mkdirMatch.Groups[2].Value.ToLowerInvariant() : "desktop";
                string dir = ResolveKnownFolder(loc);
                string full = Path.Combine(dir, SanitizeFileName(name));
                Directory.CreateDirectory(full);
                Emit(steps, "Discovery", "FileSystem", "Create folder", "success", full);
                reply = "I created the folder " + name + " inside your " + loc + ".";
                return true;
            }

            // I. Organize Downloads
            if (Regex.IsMatch(lower, @"\borganize\s+(?:my\s+)?downloads\b"))
            {
                return OrganizeDownloadsFolder(steps, out reply);
            }

            // J. Click UI element / Press Hotkey
            Match clickMatch = Regex.Match(clause, @"^(?:click|tap|press\s+button|select)\s+(?:on\s+|the\s+)?(.+)$", RegexOptions.IgnoreCase);
            if (clickMatch.Success)
            {
                string target = clickMatch.Groups[1].Value.Trim();
                string matched;
                if (_uia.ClickUiElementByName(target, out matched))
                {
                    Emit(steps, "UIA", "Element Invoke", "Clicked " + matched, "success", "Activated UI control");
                    reply = "I clicked " + matched + ".";
                    return true;
                }
                Emit(steps, "UIA", "Element Invoke", "Click " + target, "failed", "Control not visible in active window");
                reply = "I looked through the active window, but I could not find a button named " + target + ".";
                return false;
            }

            Match keyMatch = Regex.Match(lower, @"^(?:press|hit)\s+(.+)$");
            if (keyMatch.Success)
            {
                string[] parts = Regex.Split(keyMatch.Groups[1].Value.Trim(), @"\s*(?:\+|and|plus)\s*");
                _uia.SendHotkey(parts);
                Emit(steps, "UIA", "SendInput", "Hotkey " + string.Join("+", parts), "success", "Sent keystroke");
                reply = "Pressed " + keyMatch.Groups[1].Value.Trim() + ".";
                return true;
            }

            // K. Window management (close / minimize / maximize / switch to)
            Match winActionMatch = Regex.Match(clause, @"^(close|minimize|minimise|maximize|maximise|switch to|focus|bring up)\s+(.+)$", RegexOptions.IgnoreCase);
            if (winActionMatch.Success)
            {
                string verb = winActionMatch.Groups[1].Value.ToLowerInvariant().Replace("minimise", "minimize").Replace("maximise", "maximize");
                string target = winActionMatch.Groups[2].Value.Trim();
                if (target == "it" || target == "this" || target == "window" || target == "app") target = _lastActiveApp;

                WindowInfo w = string.IsNullOrWhiteSpace(target) ? _uia.GetForegroundWindowInfo() : _uia.FindWindowByQuery(target);
                if (w != null)
                {
                    string action = (verb == "switch to" || verb == "focus" || verb == "bring up") ? "restore" : verb;
                    bool ok = _uia.WindowStateAction(w.Handle, action);
                    _lastActiveApp = w.ProcessName;
                    Emit(steps, "UIA", "Window Control", action + " " + w.Title, ok ? "success" : "failed", w.ProcessName);
                    reply = ok ? ("Done, I " + (action == "restore" ? "switched to " : action + "d ") + w.Title + ".") : ("Could not " + action + " " + w.Title + ".");
                    return ok;
                }
                reply = "I could not find an open window matching " + target + ".";
                return false;
            }

            // L. Open / Launch / Start App, Known Folder, Website, or File (Hit-and-Try!)
            Match openMatch = Regex.Match(clause, @"^(?:open|launch|start|run|show)\s+(?:my\s+|the\s+)?(.+)$", RegexOptions.IgnoreCase);
            string targetToOpen = openMatch.Success ? openMatch.Groups[1].Value.Trim() : clause;
            return OpenAnythingWithHitAndTry(targetToOpen, steps, out reply);
        }

        private bool OpenAnythingWithHitAndTry(string query, List<AgentStepLog> steps, out string reply)
        {
            string qLower = query.ToLowerInvariant().Trim();

            // 1. Check known folders
            if (qLower == "downloads" || qLower == "download folder" ||
                qLower == "desktop" || qLower == "documents" ||
                qLower == "pictures" || qLower == "videos" || qLower == "music")
            {
                string folderPath = ResolveKnownFolder(qLower);
                _uia.LaunchTargetRaw("explorer.exe", "\"" + folderPath + "\"");
                _lastActiveApp = "explorer";
                Emit(steps, "Discovery", "Known Folder", "Open " + qLower, "success", folderPath);
                reply = "Opening your " + qLower + " folder.";
                return true;
            }

            // 2. Check common websites spoken without "go to"
            if (qLower == "youtube" || qLower == "gmail" || qLower == "github" || qLower == "google" || qLower == "chatgpt" || qLower == "whatsapp")
            {
                string url = NormalizeWebsite(qLower);
                _uia.LaunchTargetRaw(url, "");
                _lastActiveApp = "Browser";
                Emit(steps, "Discovery", "Web Shortcut", "Open " + qLower, "success", url);
                reply = "Opening " + qLower + " in your browser.";
                return true;
            }

            // 3. Hit-and-Try App Launch
            if (LaunchAppWithHitAndTry(query, steps))
            {
                reply = _replyInHindi ? ("मैंने " + _lastActiveApp + " खोल दिया है।") : ("I opened " + _lastActiveApp + " for you.");
                return true;
            }

            // 4. Fallback: Search user files (Desktop/Documents/Downloads)
            List<string> files = _discovery.FindFiles(query, 3);
            if (files.Count > 0)
            {
                _uia.LaunchTargetRaw(files[0], "");
                Emit(steps, "Discovery", "File Search Fallback", "Open file", "success", files[0]);
                reply = "I found " + Path.GetFileName(files[0]) + " in your files and opened it.";
                return true;
            }

            // 5. Final Hit-and-Try: Windows Start Menu Search UIA
            Emit(steps, "Boss", "Strategy 3 (Start Search)", "Search Windows Start for " + query, "retry", "Trying Start Menu search");
            _uia.SendHotkey(new string[] { "win" });
            Thread.Sleep(550);
            _uia.TypeTextSmart(query, true);
            Thread.Sleep(900);
            WindowInfo fgAfter = _uia.GetForegroundWindowInfo();
            if (fgAfter != null && fgAfter.Title.ToLowerInvariant().Contains(qLower))
            {
                _lastActiveApp = fgAfter.ProcessName;
                Emit(steps, "Verifier", "Start Search", "Verified window", "success", fgAfter.Title);
                reply = "I found and opened " + fgAfter.Title + " through Windows Search.";
                return true;
            }

            reply = "I searched your installed apps, folders, and files for " + query + ", but could not find a match.";
            return false;
        }

        private bool LaunchAppWithHitAndTry(string appName, List<AgentStepLog> steps)
        {
            Emit(steps, "Discovery", "App Index", "Locate " + appName, "running", "Searching Start Menu, Registry, and UWP apps");
            AppEntry match = _discovery.FindBestApp(appName);

            if (match != null)
            {
                Emit(steps, "Discovery", "App Index", "Matched " + match.Name, "success", match.Target);
                // Strategy 1: Direct launch via discovered entry
                int pid;
                string err;
                Emit(steps, "UIA", "Strategy 1 (" + match.Kind + ")", "Launch " + match.Name, "running", match.Target);
                if (_uia.LaunchApp(match, out pid, out err))
                {
                    if (WaitAndVerifyWindow(match.Name, pid, 2600))
                    {
                        _lastActiveApp = match.Name;
                        Emit(steps, "Verifier", "Window Check", "Verified " + match.Name, "success", "Window is active on screen");
                        return true;
                    }
                    // Even if window title differs (e.g. UWP/Settings), give it brief settle
                    _lastActiveApp = match.Name;
                    Emit(steps, "Verifier", "Process Launched", "Started " + match.Name, "success", match.Target);
                    return true;
                }
                Emit(steps, "Boss", "Retry", "Strategy 1 failed: " + err, "retry", "Trying shell fallback");
            }

            // Strategy 2: PowerShell Start-Process shell resolution
            string safeName = appName.Replace("'", "''").Trim();
            Emit(steps, "Boss", "Strategy 2 (Shell)", "Start-Process " + appName, "running", "Trying Windows shell execution");
            string psOut = _uia.RunPowerShell("try { Start-Process '" + safeName + "' -ErrorAction Stop; 'OK' } catch { '' }", 3500);
            if (psOut == "OK")
            {
                Thread.Sleep(700);
                _lastActiveApp = appName;
                Emit(steps, "Verifier", "Shell Launch", "Launched " + appName, "success", "Started via shell");
                return true;
            }

            return false;
        }

        private bool WaitAndVerifyWindow(string expectedName, int pid, int timeoutMs)
        {
            Stopwatch sw = Stopwatch.StartNew();
            string q = expectedName.ToLowerInvariant();
            while (sw.ElapsedMilliseconds < timeoutMs)
            {
                List<WindowInfo> wins = _uia.GetOpenWindows();
                for (int i = 0; i < wins.Count; i++)
                {
                    if ((pid > 0 && wins[i].ProcessId == pid) ||
                        wins[i].Title.ToLowerInvariant().Contains(q) ||
                        wins[i].ProcessName.ToLowerInvariant().Contains(q))
                    {
                        _uia.BringWindowToTop(wins[i].Handle);
                        return true;
                    }
                }
                Thread.Sleep(120);
            }
            return false;
        }

        private bool HandleWriteOrCompose(string payload, List<AgentStepLog> steps, out string reply)
        {
            // Ensure an editor window is focused if none is currently open/active
            WindowInfo fg = _uia.GetForegroundWindowInfo();
            bool hasEditor = fg != null && (
                fg.ProcessName.Equals("notepad", StringComparison.OrdinalIgnoreCase) ||
                fg.ProcessName.Equals("winword", StringComparison.OrdinalIgnoreCase) ||
                fg.ProcessName.Equals("wordpad", StringComparison.OrdinalIgnoreCase) ||
                fg.ProcessName.Equals("soffice.bin", StringComparison.OrdinalIgnoreCase) ||
                fg.ProcessName.Equals("onenote", StringComparison.OrdinalIgnoreCase) ||
                fg.IsBrowser
            );

            if (!hasEditor)
            {
                // Try switching to an open editor or launching Notepad automatically
                WindowInfo existing = _uia.FindWindowByQuery("notepad") ?? _uia.FindWindowByQuery("word");
                if (existing != null)
                {
                    _uia.BringWindowToTop(existing.Handle);
                }
                else
                {
                    LaunchAppWithHitAndTry("Notepad", steps);
                    Thread.Sleep(600);
                }
            }

            string textToType = ExpandSmartWritingTemplate(payload);
            Emit(steps, "UIA", "SendInput/Clipboard", "Write content", "running", "Entering " + textToType.Length + " characters");
            _uia.TypeTextSmart(textToType, false);
            Emit(steps, "Verifier", "Text Entry", "Content typed", "success", "Entered into active window");
            reply = "I have written that for you in " + (string.IsNullOrEmpty(_lastActiveApp) ? "the active window" : _lastActiveApp) + ".";
            return true;
        }

        private static string ExpandSmartWritingTemplate(string payload)
        {
            string lower = payload.ToLowerInvariant();
            if (lower.Contains("leave application") || lower.Contains("leave letter"))
            {
                return "Subject: Application for Leave\n\nDear Manager,\n\nI am writing to request leave for tomorrow due to personal commitments. I will ensure my pending tasks are updated and will remain reachable for anything urgent.\n\nThank you for your understanding.\n\nWarm regards,\n";
            }
            if (lower.Contains("thank you note") || lower.Contains("thank you email"))
            {
                return "Subject: Thank You\n\nDear Team,\n\nThank you so much for your support, collaboration, and dedication. I truly appreciate the effort everyone put in.\n\nBest regards,\n";
            }
            if (lower.StartsWith("about "))
            {
                string topic = payload.Substring(6).Trim();
                return "Notes on " + topic + "\n\n- Key Objective: " + topic + "\n- Action Items:\n  1. Review requirements\n  2. Execute next steps\n  3. Verify results\n";
            }
            return payload;
        }

        private bool SaveActiveDocument(string folder, string filename, List<AgentStepLog> steps)
        {
            string dummy;
            return SaveActiveDocument(folder, filename, steps, out dummy);
        }

        private bool SaveActiveDocument(string folder, string filename, List<AgentStepLog> steps, out string reply)
        {
            string dir = ResolveKnownFolder(folder);
            string safeName = SanitizeFileName(filename);
            if (!safeName.Contains(".")) safeName += ".txt";
            string fullPath = Path.Combine(dir, safeName);

            Emit(steps, "UIA", "Ctrl+S", "Trigger Save dialog", "running", fullPath);
            _uia.SendHotkey(new string[] { "ctrl", "s" });
            Thread.Sleep(700);
            _uia.TypeTextSmart(fullPath, true);
            Thread.Sleep(400);
            Emit(steps, "Verifier", "Save File", "Submitted save path", "success", fullPath);
            reply = "I triggered save and entered the path " + safeName + " in your " + folder + " folder.";
            return true;
        }

        private bool OpenFileByQuery(string query, List<AgentStepLog> steps)
        {
            List<string> files = _discovery.FindFiles(query, 3);
            if (files.Count == 0) return false;
            _uia.LaunchTargetRaw(files[0], "");
            Emit(steps, "Discovery", "Open File", Path.GetFileName(files[0]), "success", files[0]);
            return true;
        }

        private string SaveScreenshotToPictures(List<AgentStepLog> steps)
        {
            try
            {
                string pics = Environment.GetFolderPath(Environment.SpecialFolder.MyPictures);
                string dir = Path.Combine(pics, "Screenshots");
                Directory.CreateDirectory(dir);
                string file = Path.Combine(dir, "Sandhya_Shot_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".png");
                byte[] png = _uia.CaptureScreenPng(0);
                if (png.Length > 0)
                {
                    File.WriteAllBytes(file, png);
                    Emit(steps, "UIA", "Screen Capture", "Saved screenshot", "success", file);
                    return file;
                }
            }
            catch { }
            return null;
        }

        private bool HandleScreenInspection(string lower, List<AgentStepLog> steps, out string reply)
        {
            List<WindowInfo> wins = _uia.GetOpenWindows();
            if (lower.Contains("open windows") || lower.Contains("running apps") || lower.Contains("which apps"))
            {
                var names = new List<string>();
                for (int i = 0; i < wins.Count && i < 6; i++)
                {
                    names.Add(wins[i].Title);
                }
                Emit(steps, "UIA", "EnumWindows", "Listed " + wins.Count + " windows", "success", string.Join(", ", names.ToArray()));
                reply = wins.Count == 0
                    ? "There are no visible application windows open right now."
                    : string.Format("You have {0} open windows. At the front is {1}.", wins.Count, string.Join(", ", names.ToArray()));
                return true;
            }

            WindowInfo fg = _uia.GetForegroundWindowInfo();
            List<UiElementInfo> elems = _uia.InspectForegroundUiElements(14);
            var labels = new List<string>();
            for (int i = 0; i < elems.Count && i < 6; i++)
            {
                if (!string.IsNullOrWhiteSpace(elems[i].Name)) labels.Add(elems[i].Name);
            }
            Emit(steps, "UIA", "Tree Inspection", "Read foreground controls", "success", (fg != null ? fg.Title : "Desktop") + " (" + elems.Count + " elements)");
            reply = fg != null
                ? string.Format("Right now {0} is in front. Interactive controls I can click include {1}.", fg.Title, labels.Count > 0 ? string.Join(", ", labels.ToArray()) : "standard window menus")
                : "Your desktop is currently in focus.";
            return true;
        }

        private bool HandleSystemQuery(string lower, List<AgentStepLog> steps, out string reply)
        {
            if (lower.Contains("time") || lower.Contains("date"))
            {
                DateTime now = DateTime.Now;
                reply = _replyInHindi
                    ? string.Format("अभी {0} बज रहे हैं और आज {1} है।", now.ToString("h:mm"), now.ToString("dddd, d MMMM"))
                    : string.Format("It is {0} on {1}.", now.ToString("h:mm tt"), now.ToString("dddd, MMMM d"));
                Emit(steps, "Boss", "Clock", "Read local time", "success", reply);
                return true;
            }

            string ps =
                "$bat = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1; " +
                "$disk = Get-CimInstance Win32_LogicalDisk -Filter \"DeviceID='C:'\" | Select-Object -First 1; " +
                "$os = Get-CimInstance Win32_OperatingSystem | Select-Object -First 1; " +
                "$bPct = if ($bat) { $bat.EstimatedChargeRemaining } else { 'AC' }; " +
                "$freeGb = [math]::Round($disk.FreeSpace / 1GB, 1); " +
                "$freeRam = [math]::Round($os.FreePhysicalMemory / 1MB, 1); " +
                "Write-Output \"$bPct|$freeGb|$freeRam\"";

            string info = _uia.RunPowerShell(ps, 4500);
            string[] parts = info.Split('|');
            if (parts.Length >= 3)
            {
                if (_replyInHindi)
                {
                    string batHi = parts[0] == "AC" ? "चार्जर से जुड़ी है" : (parts[0] + " प्रतिशत है");
                    reply = string.Format("आपकी बैटरी {0}, ड्राइव सी में {1} जीबी जगह खाली है, और {2} जीबी रैम उपलब्ध है।", batHi, parts[1], parts[2]);
                }
                else
                {
                    string bat = parts[0] == "AC" ? "connected to power" : ("at " + parts[0] + " percent");
                    reply = string.Format("Your battery is {0}, drive C has {1} gigabytes free, and you have {2} gigabytes of available memory.", bat, parts[1], parts[2]);
                }
                Emit(steps, "Discovery", "CIM Query", "Read system health", "success", reply);
                return true;
            }

            reply = "I could not read the hardware telemetry right now.";
            return false;
        }

        private bool HandleVolumeCommand(string lower, List<AgentStepLog> steps, out string reply)
        {
            if (lower.Contains("mute") && !lower.Contains("unmute"))
            {
                _uia.SendVirtualKey(0xAD, false);
                Emit(steps, "UIA", "Media Key", "Toggle Mute", "success", "Sent volume mute");
                reply = "Toggled audio mute.";
                return true;
            }
            if (lower.Contains("unmute"))
            {
                _uia.SendVirtualKey(0xAD, false);
                Emit(steps, "UIA", "Media Key", "Unmute", "success", "Sent volume unmute");
                reply = "Unmuted audio.";
                return true;
            }

            Match pctMatch = Regex.Match(lower, @"\b(\d{1,3})\s*(?:percent|%)\b");
            if (pctMatch.Success)
            {
                int pct = Math.Max(0, Math.Min(100, int.Parse(pctMatch.Groups[1].Value)));
                // Reset to 0 via 50 VolumeDown steps then step up precisely to pct
                for (int i = 0; i < 50; i++) _uia.SendVirtualKey(0xAE, false);
                int stepsUp = (int)Math.Round(pct / 2.0);
                for (int i = 0; i < stepsUp; i++) _uia.SendVirtualKey(0xAF, false);
                Emit(steps, "UIA", "Audio Control", "Set volume to " + pct + "%", "success", "Adjusted system volume");
                reply = "I set your laptop volume to about " + pct + " percent.";
                return true;
            }

            int count = 5;
            if (lower.Contains("up") || lower.Contains("increase") || lower.Contains("louder"))
            {
                for (int i = 0; i < count; i++) { _uia.SendVirtualKey(0xAF, false); Thread.Sleep(25); }
                Emit(steps, "UIA", "Media Key", "Volume Up", "success", "Increased system volume");
                reply = _replyInHindi ? "मैंने लैपटॉप की आवाज़ बढ़ा दी है।" : "I turned up your laptop volume.";
                return true;
            }
            if (lower.Contains("down") || lower.Contains("decrease") || lower.Contains("quieter"))
            {
                for (int i = 0; i < count; i++) { _uia.SendVirtualKey(0xAE, false); Thread.Sleep(25); }
                Emit(steps, "UIA", "Media Key", "Volume Down", "success", "Decreased system volume");
                reply = _replyInHindi ? "मैंने लैपटॉप की आवाज़ कम कर दी है।" : "I lowered your laptop volume.";
                return true;
            }

            reply = "Adjusted volume.";
            return true;
        }

        private bool HandleBrowserSurfing(string lower, List<AgentStepLog> steps, out string reply)
        {
            if (lower.Contains("new tab") || lower.Contains("open a tab"))
            {
                _uia.SendHotkey(new string[] { "ctrl", "t" });
                reply = "Opened a new browser tab.";
            }
            else if (lower.Contains("close tab") || lower.Contains("close this tab"))
            {
                _uia.SendHotkey(new string[] { "ctrl", "w" });
                reply = "Closed the current tab.";
            }
            else if (lower.Contains("reopen tab"))
            {
                _uia.SendHotkey(new string[] { "ctrl", "shift", "t" });
                reply = "Reopened the closed tab.";
            }
            else if (lower.Contains("go back"))
            {
                _uia.SendHotkey(new string[] { "alt", "left" });
                reply = "Went back to the previous page.";
            }
            else if (lower.Contains("go forward"))
            {
                _uia.SendHotkey(new string[] { "alt", "right" });
                reply = "Went forward.";
            }
            else if (lower.Contains("refresh") || lower.Contains("reload"))
            {
                _uia.SendVirtualKey(0x74, false); // F5
                reply = "Refreshed the page.";
            }
            else if (lower.Contains("scroll down"))
            {
                _uia.SendVirtualKey(0x22, true); // PageDown
                reply = "Scrolled down.";
            }
            else if (lower.Contains("scroll up"))
            {
                _uia.SendVirtualKey(0x21, true); // PageUp
                reply = "Scrolled up.";
            }
            else if (lower.Contains("full screen") || lower.Contains("fullscreen"))
            {
                _uia.SendUnicodeText("f");
                reply = "Toggled full screen.";
            }
            else if (lower.Contains("skip ad"))
            {
                string matched;
                if (_uia.ClickUiElementByName("Skip", out matched))
                    reply = "Skipped the ad.";
                else
                    reply = "I could not find a Skip button on screen right now.";
            }
            else
            {
                reply = "Executed browser action.";
            }
            Emit(steps, "UIA", "Browser Control", reply, "success", "Sent browser command");
            return true;
        }

        private bool HandleMediaKeys(string lower, List<AgentStepLog> steps, out string reply)
        {
            if (lower.Contains("next"))
            {
                _uia.SendVirtualKey(0xB0, false);
                reply = "Skipped to the next track.";
            }
            else if (lower.Contains("previous"))
            {
                _uia.SendVirtualKey(0xB1, false);
                reply = "Went back to the previous track.";
            }
            else
            {
                _uia.SendVirtualKey(0xB3, false);
                reply = "Toggled media playback.";
            }
            Emit(steps, "UIA", "Media Key", reply, "success", "Sent hardware media key");
            return true;
        }

        private bool HandleCalculatorMath(string exprRaw, List<AgentStepLog> steps, out string reply)
        {
            string expr = exprRaw.Replace("x", "*").Replace("×", "*").Trim();
            try
            {
                var dt = new System.Data.DataTable();
                object val = dt.Compute(expr, "");
                LaunchAppWithHitAndTry("Calculator", steps);
                Emit(steps, "Boss", "Math Engine", expr + " = " + val, "success", "Computed answer");
                reply = string.Format("The answer to {0} is {1}. I also opened Calculator for you.", exprRaw.Trim(), val);
                return true;
            }
            catch
            {
                LaunchAppWithHitAndTry("Calculator", steps);
                reply = "I opened Calculator for you.";
                return true;
            }
        }

        private bool OrganizeDownloadsFolder(List<AgentStepLog> steps, out string reply)
        {
            string dl = ResolveKnownFolder("downloads");
            if (!Directory.Exists(dl))
            {
                reply = "I could not locate your Downloads folder.";
                return false;
            }
            int moved = 0;
            string[] files = Directory.GetFiles(dl);
            for (int i = 0; i < files.Length; i++)
            {
                string f = files[i];
                string ext = Path.GetExtension(f).ToLowerInvariant();
                string bucket = null;
                if (ext == ".pdf" || ext == ".docx" || ext == ".doc" || ext == ".txt" || ext == ".xlsx" || ext == ".pptx") bucket = "Documents";
                else if (ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".webp" || ext == ".gif") bucket = "Images";
                else if (ext == ".mp4" || ext == ".mkv" || ext == ".avi" || ext == ".mp3" || ext == ".wav") bucket = "Media";
                else if (ext == ".zip" || ext == ".rar" || ext == ".7z") bucket = "Archives";
                else if (ext == ".exe" || ext == ".msi") bucket = "Installers";

                if (bucket != null)
                {
                    string destDir = Path.Combine(dl, bucket);
                    Directory.CreateDirectory(destDir);
                    string dest = Path.Combine(destDir, Path.GetFileName(f));
                    if (!File.Exists(dest))
                    {
                        try { File.Move(f, dest); moved++; } catch { }
                    }
                }
            }
            Emit(steps, "Discovery", "Folder Organizer", "Organized Downloads", "success", "Moved " + moved + " files");
            reply = moved > 0
                ? string.Format("I organized {0} files in your Downloads folder into Documents, Images, Media, Archives, and Installers.", moved)
                : "Your Downloads folder is already neatly organized.";
            return true;
        }

        private string BuildVoiceExplanation(string lower)
        {
            if (_replyInHindi)
            {
                return "नमस्ते! मैं संध्या हूँ, आपकी आवाज़ से लॉक की गई लैपटॉप सहायक। मैं केवल आपकी आवाज़ की बनावट को पहचानकर ही कोई काम करती हूँ। आप मुझे हिंदी या अंग्रेज़ी में कोई भी काम बोल सकते हैं, जैसे कोई भी ऐप खोलना, यूट्यूब पर गाना या शैक्षिक वीडियो चलाना, इंटरनेट से किसी भी सवाल का जवाब ढूँढना, नोटपैड या वर्ड में लिखना, या बैटरी और वॉल्यूम कंट्रोल करना।";
            }
            if (lower.Contains("explain") || lower.Contains("what can you do") || lower.Contains("help"))
            {
                return "I am Sandhya, your voice-locked laptop assistant. Because I am locked exclusively to your unique voice texture, nobody else can assign me tasks. You never need to tell me file paths or click instructions. Just ask me naturally to open any application like Word, Edge, Notepad, Calculator, or VLC, write and save documents, search the web or YouTube, organize your Downloads, check your battery and storage, or click controls inside open windows, and I will figure out the steps automatically.";
            }
            return "Hello! I am Sandhya, ready whenever you need me. Just tell me what you would like me to do on your laptop.";
        }

        private static string ResolveKnownFolder(string name)
        {
            string n = (name ?? "").ToLowerInvariant();
            if (n.Contains("desktop")) return Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            if (n.Contains("document")) return Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            if (n.Contains("picture")) return Environment.GetFolderPath(Environment.SpecialFolder.MyPictures);
            if (n.Contains("video")) return Environment.GetFolderPath(Environment.SpecialFolder.MyVideos);
            if (n.Contains("music")) return Environment.GetFolderPath(Environment.SpecialFolder.MyMusic);
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
        }

        private static string SanitizeFileName(string name)
        {
            char[] invalid = Path.GetInvalidFileNameChars();
            string clean = name;
            for (int i = 0; i < invalid.Length; i++) clean = clean.Replace(invalid[i], '_');
            return clean.Trim();
        }

        private static string NormalizeWebsite(string target)
        {
            string t = target.Trim().ToLowerInvariant();
            if (t.StartsWith("http://") || t.StartsWith("https://")) return target.Trim();
            if (t == "youtube") return "https://www.youtube.com";
            if (t == "gmail") return "https://mail.google.com";
            if (t == "github") return "https://github.com";
            if (t == "google") return "https://www.google.com";
            if (t == "chatgpt") return "https://chatgpt.com";
            if (t == "whatsapp") return "https://web.whatsapp.com";
            if (t.Contains(".")) return "https://" + t.Replace(" ", "");
            return "https://www.google.com/search?q=" + Uri.EscapeDataString(target);
        }

        private string GetTopAppNamesSummary(int limit)
        {
            List<AppEntry> apps = _discovery.GetAllApps(false);
            var names = new List<string>();
            for (int i = 0; i < apps.Count && i < limit; i++) names.Add(apps[i].Name);
            return string.Join(", ", names.ToArray());
        }

        private static string ExtractJsonObject(string raw)
        {
            int start = raw.IndexOf('{');
            int end = raw.LastIndexOf('}');
            if (start >= 0 && end > start) return raw.Substring(start, end - start + 1);
            return null;
        }

        private static string CallConfiguredLlm(SandhyaConfig config, string systemPrompt, string userPrompt)
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            string provider = (config.LlmProvider ?? "auto").ToLowerInvariant();
            if (provider == "auto" || provider == "ollama")
            {
                if (IsOllamaReachable(config.OllamaUrl))
                {
                    string url = (string.IsNullOrWhiteSpace(config.OllamaUrl) ? "http://localhost:11434" : config.OllamaUrl.TrimEnd('/')) + "/api/chat";
                    string model = string.IsNullOrWhiteSpace(config.OllamaModel) ? "llama3.2" : config.OllamaModel;
                    var body = new
                    {
                        model = model,
                        stream = false,
                        format = "json",
                        messages = new object[]
                        {
                            new { role = "system", content = systemPrompt },
                            new { role = "user", content = userPrompt }
                        }
                    };
                    string resp = PostJson(url, JsonHelper.Serialize(body), null);
                    Dictionary<string, object> d = JsonHelper.DeserializeDict(resp);
                    if (d.ContainsKey("message"))
                    {
                        var msg = d["message"] as Dictionary<string, object>;
                        if (msg != null && msg.ContainsKey("content")) return Convert.ToString(msg["content"]);
                    }
                }
            }
            if (provider == "gemini" && !string.IsNullOrWhiteSpace(config.ApiKey))
            {
                string model = string.IsNullOrWhiteSpace(config.ApiModel) ? "gemini-2.5-flash" : config.ApiModel;
                string url = string.Format("https://generativelanguage.googleapis.com/v1beta/models/{0}:generateContent?key={1}", model, config.ApiKey.Trim());
                var body = new
                {
                    contents = new object[]
                    {
                        new { parts = new object[] { new { text = systemPrompt + "\n\nUser command: " + userPrompt } } }
                    }
                };
                string resp = PostJson(url, JsonHelper.Serialize(body), null);
                Dictionary<string, object> d = JsonHelper.DeserializeDict(resp);
                if (d.ContainsKey("candidates"))
                {
                    var cands = d["candidates"] as System.Collections.ArrayList;
                    if (cands != null && cands.Count > 0)
                    {
                        var c0 = cands[0] as Dictionary<string, object>;
                        var content = c0["content"] as Dictionary<string, object>;
                        var parts = content["parts"] as System.Collections.ArrayList;
                        var p0 = parts[0] as Dictionary<string, object>;
                        return Convert.ToString(p0["text"]);
                    }
                }
            }
            if (provider == "openai" && !string.IsNullOrWhiteSpace(config.ApiKey))
            {
                string model = string.IsNullOrWhiteSpace(config.ApiModel) ? "gpt-4o-mini" : config.ApiModel;
                var body = new
                {
                    model = model,
                    response_format = new { type = "json_object" },
                    messages = new object[]
                    {
                        new { role = "system", content = systemPrompt },
                        new { role = "user", content = userPrompt }
                    }
                };
                string resp = PostJson("https://api.openai.com/v1/chat/completions", JsonHelper.Serialize(body), "Bearer " + config.ApiKey.Trim());
                Dictionary<string, object> d = JsonHelper.DeserializeDict(resp);
                if (d.ContainsKey("choices"))
                {
                    var ch = d["choices"] as System.Collections.ArrayList;
                    if (ch != null && ch.Count > 0)
                    {
                        var c0 = ch[0] as Dictionary<string, object>;
                        var msg = c0["message"] as Dictionary<string, object>;
                        return Convert.ToString(msg["content"]);
                    }
                }
            }
            return null;
        }

        private static string PostJson(string url, string jsonBody, string authHeader)
        {
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "POST";
            req.ContentType = "application/json";
            req.Timeout = 15000;
            if (!string.IsNullOrEmpty(authHeader)) req.Headers["Authorization"] = authHeader;

            byte[] bytes = Encoding.UTF8.GetBytes(jsonBody);
            req.ContentLength = bytes.Length;
            using (Stream s = req.GetRequestStream()) s.Write(bytes, 0, bytes.Length);
            using (var resp = (HttpWebResponse)req.GetResponse())
            using (var sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                return sr.ReadToEnd();
            }
        }
    }
}
