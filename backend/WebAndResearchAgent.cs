using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace Sandhya
{
    /// <summary>
    /// Handles YouTube auto-play video resolution, live internet Q&A research
    /// (Wikipedia + DuckDuckGo Instant Answer + Web Search), and browser surfing.
    /// </summary>
    public class WebAndResearchAgent
    {
        private readonly UiaAutomationAgent _uia;

        public WebAndResearchAgent(UiaAutomationAgent uia)
        {
            _uia = uia;
        }

        public bool TryPlayYouTubeVideo(string query, out string videoTitle, out string videoUrl)
        {
            videoTitle = query;
            videoUrl = "https://www.youtube.com/results?search_query=" + Uri.EscapeDataString(query);

            try
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                string searchUrl = "https://www.youtube.com/results?search_query=" + Uri.EscapeDataString(query);
                string html = HttpGet(searchUrl, 6000);
                if (!string.IsNullOrEmpty(html))
                {
                    Match m = Regex.Match(
                        html,
                        "\"videoRenderer\":\\{\"videoId\":\"([a-zA-Z0-9_-]{11})\".*?\"title\":\\{\"runs\":\\[\\{\"text\":\"((?:[^\"\\\\]|\\\\.)+)\"",
                        RegexOptions.Singleline
                    );
                    if (m.Success)
                    {
                        string vid = m.Groups[1].Value;
                        string rawTitle = DecodeJsonEscapes(m.Groups[2].Value);
                        if (!string.IsNullOrWhiteSpace(rawTitle)) videoTitle = rawTitle;
                        videoUrl = "https://www.youtube.com/watch?v=" + vid + "&autoplay=1";
                        _uia.LaunchTargetRaw(videoUrl, "");
                        return true;
                    }

                    Match fallbackId = Regex.Match(html, "\"videoId\":\"([a-zA-Z0-9_-]{11})\"");
                    if (fallbackId.Success)
                    {
                        string vid = fallbackId.Groups[1].Value;
                        videoUrl = "https://www.youtube.com/watch?v=" + vid + "&autoplay=1";
                        _uia.LaunchTargetRaw(videoUrl, "");
                        return true;
                    }
                }
            }
            catch { }

            _uia.LaunchTargetRaw(videoUrl, "");
            return false;
        }

        public string ResearchAnswer(string question, out string sourceLabel)
        {
            return ResearchAnswer(question, false, out sourceLabel);
        }

        public string ResearchAnswer(string question, bool preferHindi, out string sourceLabel)
        {
            sourceLabel = "";
            string cleanQ = CleanQuestionForSearch(question);
            if (string.IsNullOrWhiteSpace(cleanQ)) return "";

            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;

            // 0. If user spoke in Hindi, try Hindi Wikipedia first for natural Hindi explanation
            if (preferHindi)
            {
                string hiExtract = QueryWikipediaSummary("hi", cleanQ);
                if (!string.IsNullOrWhiteSpace(hiExtract))
                {
                    sourceLabel = "Wikipedia Hindi";
                    return TrimToSpokenSentences(hiExtract, 3);
                }
            }

            // 1. DuckDuckGo Instant Answer API (fast structured answer / definition)
            try
            {
                string ddgApi = "https://api.duckduckgo.com/?q=" + Uri.EscapeDataString(cleanQ) + "&format=json&no_html=1&skip_disambig=1";
                string json = HttpGet(ddgApi, 4500);
                if (!string.IsNullOrEmpty(json))
                {
                    Dictionary<string, object> d = JsonHelper.DeserializeDict(json);
                    string ans = d.ContainsKey("Answer") ? Convert.ToString(d["Answer"]) : "";
                    string abs = d.ContainsKey("AbstractText") ? Convert.ToString(d["AbstractText"]) : "";
                    string def = d.ContainsKey("Definition") ? Convert.ToString(d["Definition"]) : "";

                    string best = !string.IsNullOrWhiteSpace(ans) ? ans : (!string.IsNullOrWhiteSpace(abs) ? abs : def);
                    if (!string.IsNullOrWhiteSpace(best))
                    {
                        sourceLabel = "DuckDuckGo";
                        return TrimToSpokenSentences(best, 3);
                    }
                }
            }
            catch { }

            // 2. Wikipedia OpenSearch -> Summary REST API (great for educational/person/science/history topics)
            string enExtract = QueryWikipediaSummary("en", cleanQ);
            if (!string.IsNullOrWhiteSpace(enExtract))
            {
                sourceLabel = "Wikipedia";
                return TrimToSpokenSentences(enExtract, 3);
            }

            // 3. DuckDuckGo HTML snippets fallback (live web search results for news, weather, how-to)
            try
            {
                string htmlUrl = "https://html.duckduckgo.com/html/?q=" + Uri.EscapeDataString(question.Trim());
                string html = HttpGet(htmlUrl, 5500);
                if (!string.IsNullOrEmpty(html))
                {
                    MatchCollection matches = Regex.Matches(html, "class=\"result__snippet\"[^>]*>(.*?)</a>", RegexOptions.Singleline | RegexOptions.IgnoreCase);
                    var snippets = new List<string>();
                    for (int i = 0; i < matches.Count && snippets.Count < 2; i++)
                    {
                        string text = StripHtml(matches[i].Groups[1].Value);
                        if (text.Length > 25) snippets.Add(text);
                    }
                    if (snippets.Count > 0)
                    {
                        sourceLabel = "Web Search";
                        return TrimToSpokenSentences(string.Join(" ", snippets.ToArray()), 3);
                    }
                }
            }
            catch { }

            return "";
        }

        public bool AskInstalledOrWebAi(string prompt, string targetAi, out string reply)
        {
            string t = (targetAi ?? "").ToLowerInvariant();
            if (t.Contains("copilot"))
            {
                // Launch Microsoft Copilot installed on Windows and paste prompt
                _uia.LaunchTargetRaw("ms-copilot:", "");
                Thread.Sleep(1600);
                _uia.TypeTextSmart(prompt, true);
                reply = "I opened Microsoft Copilot and asked your question for you.";
                return true;
            }

            string chatUrl = "https://chatgpt.com/?q=" + Uri.EscapeDataString(prompt);
            _uia.LaunchTargetRaw(chatUrl, "");
            reply = "I opened ChatGPT in your browser with your question.";
            return true;
        }

        private static string QueryWikipediaSummary(string langCode, string query)
        {
            try
            {
                string title = "";
                string wikiSearch = string.Format("https://{0}.wikipedia.org/w/api.php?action=opensearch&search={1}&limit=1&namespace=0&format=json", langCode, Uri.EscapeDataString(query));
                string searchJson = HttpGet(wikiSearch, 4000);
                if (!string.IsNullOrEmpty(searchJson))
                {
                    var arr = JsonHelper.Deserialize<object[]>(searchJson);
                    if (arr != null && arr.Length >= 2)
                    {
                        var titles = arr[1] as System.Collections.ArrayList;
                        if (titles != null && titles.Count > 0) title = Convert.ToString(titles[0]);
                    }
                }

                if (string.IsNullOrWhiteSpace(title))
                {
                    string fuzzySearch = string.Format("https://{0}.wikipedia.org/w/api.php?action=query&list=search&srsearch={1}&srlimit=1&format=json", langCode, Uri.EscapeDataString(query));
                    string fJson = HttpGet(fuzzySearch, 4000);
                    Dictionary<string, object> fd = JsonHelper.DeserializeDict(fJson);
                    if (fd.ContainsKey("query"))
                    {
                        var qObj = fd["query"] as Dictionary<string, object>;
                        var sr = qObj != null && qObj.ContainsKey("search") ? qObj["search"] as System.Collections.ArrayList : null;
                        if (sr != null && sr.Count > 0)
                        {
                            var first = sr[0] as Dictionary<string, object>;
                            if (first != null && first.ContainsKey("title")) title = Convert.ToString(first["title"]);
                        }
                    }
                }

                if (!string.IsNullOrWhiteSpace(title))
                {
                    string sumUrl = string.Format("https://{0}.wikipedia.org/api/rest_v1/page/summary/{1}", langCode, Uri.EscapeDataString(title.Replace(" ", "_")));
                    string sumJson = HttpGet(sumUrl, 4000);
                    Dictionary<string, object> sumObj = JsonHelper.DeserializeDict(sumJson);
                    return sumObj.ContainsKey("extract") ? Convert.ToString(sumObj["extract"]) : "";
                }
            }
            catch { }
            return "";
        }

        private static string CleanQuestionForSearch(string q)
        {
            string s = (q ?? "").Trim();
            s = Regex.Replace(s, @"^(please\s+|can you\s+|could you\s+|sandhya\s+|tell me\s+|explain\s+|what is\s+the\s+|what is\s+|who is\s+the\s+|who is\s+|how does\s+|why does\s+|define\s+)", "", RegexOptions.IgnoreCase);
            s = Regex.Replace(s, @"(क्या है|कौन हैं|कौन है|क्या होता है|के बारे में बताओ|समझाओ|बताओ|kya hai|kaun hai|kaun hain|batao|samjhao)", "", RegexOptions.IgnoreCase);
            return s.Trim('?', '.', '!', '।', ' ');
        }

        private static string TrimToSpokenSentences(string text, int maxSentences)
        {
            string clean = Regex.Replace(text ?? "", @"\s+", " ").Trim();
            clean = Regex.Replace(clean, @"\([^\)]{40,}\)", "").Trim();
            string[] parts = Regex.Split(clean, @"(?<=[\.\!\?])\s+");
            var kept = new List<string>();
            int totalChars = 0;
            for (int i = 0; i < parts.Length && i < maxSentences; i++)
            {
                string p = parts[i].Trim();
                if (string.IsNullOrEmpty(p)) continue;
                kept.Add(p);
                totalChars += p.Length;
                if (totalChars > 360) break;
            }
            return kept.Count > 0 ? string.Join(" ", kept.ToArray()) : clean;
        }

        private static string StripHtml(string html)
        {
            string noTags = Regex.Replace(html ?? "", "<[^>]+>", " ");
            noTags = WebUtility.HtmlDecode(noTags);
            return Regex.Replace(noTags, @"\s+", " ").Trim();
        }

        private static string DecodeJsonEscapes(string s)
        {
            if (string.IsNullOrEmpty(s)) return s;
            return s.Replace("\\u0026", "&").Replace("\\\"", "\"").Replace("\\\\", "\\");
        }

        private static string HttpGet(string url, int timeoutMs)
        {
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "GET";
            req.Timeout = timeoutMs;
            req.ReadWriteTimeout = timeoutMs;
            req.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            req.UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
            req.Headers["Accept-Language"] = "en-US,en;q=0.9";
            using (var resp = (HttpWebResponse)req.GetResponse())
            using (var sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                return sr.ReadToEnd();
            }
        }
    }
}
