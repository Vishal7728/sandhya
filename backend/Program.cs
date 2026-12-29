using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Sandhya
{
    public class Program
    {
        private static string _baseDir;
        private static string _webDir;
        private static string _dataDir;
        private static SandhyaTtsService _tts;
        private static AppDiscoveryAgent _discovery;
        private static UiaAutomationAgent _uia;
        private static WindowsSttEngine _stt;
        private static BossPlannerAgent _boss;
        private static readonly ConcurrentBag<StreamWriter> _sseClients = new ConcurrentBag<StreamWriter>();
        private static readonly object _sseLock = new object();
        private static readonly List<StreamWriter> _activeSse = new List<StreamWriter>();

        private static HttpListener _listener;
        private static volatile bool _running = false;

        public static void SetRootPaths(string rootDir)
        {
            if (!string.IsNullOrWhiteSpace(rootDir) && Directory.Exists(rootDir))
            {
                _baseDir = rootDir;
                _webDir = Path.Combine(rootDir, "web");
                _dataDir = Path.Combine(rootDir, "data");
            }
        }

        public static void StartServer(int port, bool blockForever)
        {
            if (string.IsNullOrEmpty(_webDir) || !Directory.Exists(_webDir))
            {
                _baseDir = AppDomain.CurrentDomain.BaseDirectory;
                if (Directory.Exists(Path.Combine(_baseDir, "web")))
                {
                    _webDir = Path.Combine(_baseDir, "web");
                    _dataDir = Path.Combine(_baseDir, "data");
                }
                else
                {
                    string parent = Directory.GetParent(_baseDir.TrimEnd('\\')).FullName;
                    _webDir = Path.Combine(parent, "web");
                    _dataDir = Path.Combine(parent, "data");
                }
            }
            Directory.CreateDirectory(_dataDir);

            _tts = new SandhyaTtsService();
            _discovery = new AppDiscoveryAgent();
            _uia = new UiaAutomationAgent();
            _stt = new WindowsSttEngine(_discovery);
            _boss = new BossPlannerAgent(_discovery, _uia, BroadcastStepEvent);

            // Warm app index in background
            Task.Run(delegate { _discovery.GetAllApps(true); });

            _listener = new HttpListener();
            string prefix = string.Format("http://localhost:{0}/", port);
            _listener.Prefixes.Add(prefix);
            _listener.Start();
            _running = true;

            Console.WriteLine("Sandhya Agentic Server listening at " + prefix);
            Console.WriteLine("Web directory: " + _webDir);

            Thread acceptThread = new Thread(delegate()
            {
                while (_running)
                {
                    try
                    {
                        HttpListenerContext ctx = _listener.GetContext();
                        ThreadPool.QueueUserWorkItem(delegate { HandleRequest(ctx); });
                    }
                    catch (Exception ex)
                    {
                        if (_running) Console.WriteLine("Listener error: " + ex.Message);
                    }
                }
            });
            acceptThread.IsBackground = !blockForever;
            acceptThread.Start();

            if (blockForever)
            {
                acceptThread.Join();
            }
        }

        public static void StopServer()
        {
            _running = false;
            try { if (_listener != null) _listener.Stop(); } catch { }
        }

        public static string GetDesktopNamePublic()
        {
            return _uia != null ? _uia.GetDesktopName() : "Default";
        }

        public static void Main(string[] args)
        {
            int port = 8765;
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--port" && i + 1 < args.Length)
                {
                    int.TryParse(args[i + 1], out port);
                }
            }
            StartServer(port, true);
        }

        private static void BroadcastStepEvent(AgentStepLog log)
        {
            string json = "data: " + JsonHelper.Serialize(log) + "\n\n";
            byte[] bytes = Encoding.UTF8.GetBytes(json);
            lock (_sseLock)
            {
                for (int i = _activeSse.Count - 1; i >= 0; i--)
                {
                    try
                    {
                        Stream s = _activeSse[i].BaseStream;
                        s.Write(bytes, 0, bytes.Length);
                        s.Flush();
                    }
                    catch
                    {
                        try { _activeSse[i].Dispose(); } catch { }
                        _activeSse.RemoveAt(i);
                    }
                }
            }
        }

        private static void HandleRequest(HttpListenerContext ctx)
        {
            HttpListenerRequest req = ctx.Request;
            HttpListenerResponse resp = ctx.Response;
            resp.Headers["Access-Control-Allow-Origin"] = "*";
            resp.Headers["Access-Control-Allow-Headers"] = "Content-Type, X-Voice-Verified, X-Voice-Similarity";
            resp.Headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS";

            if (req.HttpMethod == "OPTIONS")
            {
                resp.StatusCode = 204;
                resp.Close();
                return;
            }

            string path = (req.Url.AbsolutePath ?? "/").ToLowerInvariant();
            try
            {
                if (path == "/api/health")
                {
                    string desk = _uia.GetDesktopName();
                    WriteJson(resp, 200, new
                    {
                        ok = true,
                        name = "Sandhya",
                        appsIndexed = _discovery.GetAllApps(false).Count,
                        openWindows = _uia.GetOpenWindows().Count,
                        desktop = desk,
                        isolatedDesktop = !string.Equals(desk, "Default", StringComparison.OrdinalIgnoreCase)
                    });
                    return;
                }

                if (path == "/api/events")
                {
                    resp.ContentType = "text/event-stream";
                    resp.Headers["Cache-Control"] = "no-cache";
                    resp.SendChunked = true;
                    var sw = new StreamWriter(resp.OutputStream, Encoding.UTF8);
                    byte[] hello = Encoding.UTF8.GetBytes("data: {\"agent\":\"Boss\",\"status\":\"connected\",\"detail\":\"Telemetry live\"}\n\n");
                    resp.OutputStream.Write(hello, 0, hello.Length);
                    resp.OutputStream.Flush();
                    lock (_sseLock) { _activeSse.Add(sw); }
                    return;
                }

                if (path == "/api/voices")
                {
                    WriteJson(resp, 200, new { voices = SandhyaTtsService.CuratedFemaleVoices });
                    return;
                }

                if (path == "/api/apps")
                {
                    bool refresh = req.QueryString["refresh"] == "1";
                    List<AppEntry> apps = _discovery.GetAllApps(refresh);
                    WriteJson(resp, 200, new { count = apps.Count, apps = apps });
                    return;
                }

                if (path == "/api/windows")
                {
                    WriteJson(resp, 200, new { windows = _uia.GetOpenWindows() });
                    return;
                }

                if (path == "/api/autostart")
                {
                    string startupLnk = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.Startup),
                        "SandhyaVoiceAssistant.lnk"
                    );
                    if (req.HttpMethod == "GET")
                    {
                        WriteJson(resp, 200, new { enabled = File.Exists(startupLnk), path = startupLnk });
                        return;
                    }
                    if (req.HttpMethod == "POST")
                    {
                        Dictionary<string, object> body = ReadJsonBody(req);
                        bool enable = body.ContainsKey("enabled") && Convert.ToBoolean(body["enabled"]);
                        if (enable)
                        {
                            string batPath = Path.Combine(_baseDir, "Start-Sandhya.bat");
                            string psCmd = string.Format(
                                "$s = (New-Object -ComObject WScript.Shell).CreateShortcut('{0}'); " +
                                "$s.TargetPath = '{1}'; $s.WorkingDirectory = '{2}'; $s.WindowStyle = 7; $s.Save();",
                                startupLnk.Replace("'", "''"),
                                batPath.Replace("'", "''"),
                                _baseDir.Replace("'", "''")
                            );
                            _uia.RunPowerShell(psCmd, 4000);
                        }
                        else if (File.Exists(startupLnk))
                        {
                            File.Delete(startupLnk);
                        }
                        WriteJson(resp, 200, new { enabled = File.Exists(startupLnk) });
                        return;
                    }
                }

                if (path == "/api/screenshot")
                {
                    byte[] png = _uia.CaptureScreenPng(720);
                    resp.ContentType = "image/png";
                    resp.ContentLength64 = png.Length;
                    resp.OutputStream.Write(png, 0, png.Length);
                    resp.Close();
                    return;
                }

                if (path == "/api/tts" && req.HttpMethod == "POST")
                {
                    Dictionary<string, object> body = ReadJsonBody(req);
                    string text = body.ContainsKey("text") ? Convert.ToString(body["text"]) : "";
                    SandhyaConfig cfg = LoadConfig();
                    string voice = body.ContainsKey("voice") && !string.IsNullOrWhiteSpace(Convert.ToString(body["voice"]))
                        ? Convert.ToString(body["voice"])
                        : cfg.SelectedVoice;
                    string pitch = body.ContainsKey("pitch") ? Convert.ToString(body["pitch"]) : cfg.VoicePitch;
                    string rate = body.ContainsKey("rate") ? Convert.ToString(body["rate"]) : cfg.VoiceRate;

                    TtsAudioResult audio = _tts.SynthesizeAsync(text, voice, pitch, rate).GetAwaiter().GetResult();
                    if (audio.AudioBytes != null && audio.AudioBytes.Length > 0)
                    {
                        resp.ContentType = audio.ContentType;
                        resp.Headers["X-Sandhya-Tts-Engine"] = audio.Engine;
                        resp.Headers["X-Sandhya-Tts-Voice"] = audio.VoiceUsed;
                        if (!string.IsNullOrEmpty(audio.DebugError)) resp.Headers["X-Sandhya-Tts-Note"] = audio.DebugError.Replace("\r", " ").Replace("\n", " ");
                        resp.ContentLength64 = audio.AudioBytes.Length;
                        resp.OutputStream.Write(audio.AudioBytes, 0, audio.AudioBytes.Length);
                        resp.Close();
                    }
                    else
                    {
                        WriteJson(resp, 200, new { fallback = "browser", voice = audio.VoiceUsed, debug = audio.DebugError });
                    }
                    return;
                }

                if (path == "/api/voiceprint")
                {
                    string profilePath = Path.Combine(_dataDir, "voiceprint.json");
                    if (req.HttpMethod == "GET")
                    {
                        if (File.Exists(profilePath))
                        {
                            WriteRawJson(resp, 200, File.ReadAllText(profilePath, Encoding.UTF8));
                        }
                        else
                        {
                            WriteJson(resp, 200, new VoiceProfileRecord { Enrolled = false, Strictness = 0.62 });
                        }
                        return;
                    }
                    if (req.HttpMethod == "POST")
                    {
                        string rawBody = ReadRawBody(req);
                        File.WriteAllText(profilePath, rawBody, Encoding.UTF8);
                        WriteJson(resp, 200, new { saved = true });
                        return;
                    }
                    if (req.HttpMethod == "DELETE")
                    {
                        if (File.Exists(profilePath)) File.Delete(profilePath);
                        WriteJson(resp, 200, new { deleted = true });
                        return;
                    }
                }

                if (path == "/api/config")
                {
                    if (req.HttpMethod == "GET")
                    {
                        SandhyaConfig cfg = LoadConfig();
                        // Never expose raw API key back in plain GET
                        string masked = string.IsNullOrWhiteSpace(cfg.ApiKey) ? "" : "***configured***";
                        WriteJson(resp, 200, new
                        {
                            selectedVoice = cfg.SelectedVoice,
                            voicePitch = cfg.VoicePitch,
                            voiceRate = cfg.VoiceRate,
                            lockStrictness = cfg.LockStrictness,
                            llmProvider = cfg.LlmProvider,
                            ollamaUrl = cfg.OllamaUrl,
                            ollamaModel = cfg.OllamaModel,
                            apiModel = cfg.ApiModel,
                            apiKeyMasked = masked
                        });
                        return;
                    }
                    if (req.HttpMethod == "POST")
                    {
                        Dictionary<string, object> body = ReadJsonBody(req);
                        SandhyaConfig cfg = LoadConfig();
                        if (body.ContainsKey("selectedVoice")) cfg.SelectedVoice = SandhyaTtsService.EnforceFemaleVoice(Convert.ToString(body["selectedVoice"]));
                        if (body.ContainsKey("voicePitch")) cfg.VoicePitch = Convert.ToString(body["voicePitch"]);
                        if (body.ContainsKey("voiceRate")) cfg.VoiceRate = Convert.ToString(body["voiceRate"]);
                        if (body.ContainsKey("lockStrictness")) cfg.LockStrictness = Convert.ToDouble(body["lockStrictness"]);
                        if (body.ContainsKey("llmProvider")) cfg.LlmProvider = Convert.ToString(body["llmProvider"]);
                        if (body.ContainsKey("ollamaUrl")) cfg.OllamaUrl = Convert.ToString(body["ollamaUrl"]);
                        if (body.ContainsKey("ollamaModel")) cfg.OllamaModel = Convert.ToString(body["ollamaModel"]);
                        if (body.ContainsKey("apiModel")) cfg.ApiModel = Convert.ToString(body["apiModel"]);
                        if (body.ContainsKey("apiKey"))
                        {
                            string k = Convert.ToString(body["apiKey"]);
                            if (k != "***configured***") cfg.ApiKey = k;
                        }
                        SaveConfig(cfg);
                        WriteJson(resp, 200, new { saved = true });
                        return;
                    }
                }

                if (path == "/api/task" && req.HttpMethod == "POST")
                {
                    Dictionary<string, object> body = ReadJsonBody(req);
                    bool voiceVerified = body.ContainsKey("voiceVerified") && Convert.ToBoolean(body["voiceVerified"]);
                    double similarity = body.ContainsKey("similarity") ? Convert.ToDouble(body["similarity"]) : 0.0;
                    string transcript = body.ContainsKey("transcript") ? Convert.ToString(body["transcript"]) : "";

                    if (!voiceVerified)
                    {
                        WriteJson(resp, 403, new
                        {
                            success = false,
                            locked = true,
                            spokenResponse = "Voice texture mismatch. I am locked exclusively to my owner's voice and cannot execute this task.",
                            summary = "Rejected by Voice Texture Lock (score " + similarity.ToString("0.00") + ")"
                        });
                        return;
                    }

                    SandhyaConfig cfg = LoadConfig();
                    TaskExecutionResult res = _boss.ExecuteVoiceTask(transcript, cfg);
                    WriteJson(resp, 200, res);
                    return;
                }

                if (path == "/api/stt-task" && req.HttpMethod == "POST")
                {
                    bool voiceVerified = string.Equals(req.Headers["X-Voice-Verified"], "true", StringComparison.OrdinalIgnoreCase);
                    double similarity = 0.0;
                    double.TryParse(req.Headers["X-Voice-Similarity"] ?? "0", out similarity);

                    if (!voiceVerified)
                    {
                        WriteJson(resp, 403, new
                        {
                            success = false,
                            locked = true,
                            spokenResponse = "Voice texture mismatch. I am locked exclusively to my owner's voice and cannot execute this task."
                        });
                        return;
                    }

                    byte[] wavBytes = ReadRawBytes(req);
                    double conf;
                    string sttNote;
                    string transcript = _stt.TranscribeWav(wavBytes, out conf, out sttNote);
                    Console.WriteLine(string.Format("[STT] conf={0:0.00} text=\"{1}\" note={2}", conf, transcript, sttNote));

                    if (string.IsNullOrWhiteSpace(transcript))
                    {
                        WriteJson(resp, 200, new TaskExecutionResult
                        {
                            Success = false,
                            Transcript = "",
                            SpokenResponse = "I heard your voice, but I could not catch the words clearly. Please speak your task again.",
                            Summary = "No speech recognized",
                            Steps = new List<AgentStepLog>()
                        });
                        return;
                    }

                    SandhyaConfig cfg = LoadConfig();
                    TaskExecutionResult res = _boss.ExecuteVoiceTask(transcript, cfg);
                    WriteJson(resp, 200, res);
                    return;
                }

                ServeStaticFile(path, req.HttpMethod, resp);
            }
            catch (Exception ex)
            {
                try { WriteJson(resp, 500, new { error = ex.Message }); } catch { }
            }
        }

        private static SandhyaConfig LoadConfig()
        {
            string path = Path.Combine(_dataDir, "config.json");
            if (File.Exists(path))
            {
                try
                {
                    var cfg = JsonHelper.Deserialize<SandhyaConfig>(File.ReadAllText(path, Encoding.UTF8));
                    if (cfg != null)
                    {
                        cfg.SelectedVoice = SandhyaTtsService.EnforceFemaleVoice(cfg.SelectedVoice);
                        return cfg;
                    }
                }
                catch { }
            }
            return new SandhyaConfig
            {
                SelectedVoice = "hi-IN-SwaraNeural",
                VoicePitch = "-6Hz",
                VoiceRate = "-2%",
                LockStrictness = 0.56,
                LlmProvider = "auto",
                OllamaUrl = "http://localhost:11434",
                OllamaModel = "llama3.2",
                ApiKey = "",
                ApiModel = "gemini-2.5-flash"
            };
        }

        private static void SaveConfig(SandhyaConfig cfg)
        {
            string path = Path.Combine(_dataDir, "config.json");
            File.WriteAllText(path, JsonHelper.Serialize(cfg), Encoding.UTF8);
        }

        private static void ServeStaticFile(string reqPath, string httpMethod, HttpListenerResponse resp)
        {
            string rel = reqPath == "/" ? "index.html" : reqPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            string full = Path.GetFullPath(Path.Combine(_webDir, rel));
            string webRoot = Path.GetFullPath(_webDir);
            if (!full.StartsWith(webRoot, StringComparison.OrdinalIgnoreCase) || !File.Exists(full))
            {
                resp.StatusCode = 404;
                resp.Close();
                return;
            }

            string ext = Path.GetExtension(full).ToLowerInvariant();
            resp.ContentType = GetMimeType(ext);
            if (string.Equals(httpMethod, "HEAD", StringComparison.OrdinalIgnoreCase))
            {
                resp.ContentLength64 = new FileInfo(full).Length;
                resp.Close();
                return;
            }
            byte[] bytes = File.ReadAllBytes(full);
            resp.ContentLength64 = bytes.Length;
            resp.OutputStream.Write(bytes, 0, bytes.Length);
            resp.Close();
        }

        private static string GetMimeType(string ext)
        {
            switch (ext)
            {
                case ".html": return "text/html; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".js": return "application/javascript; charset=utf-8";
                case ".mjs": return "application/javascript; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".wasm": return "application/wasm";
                case ".onnx": return "application/octet-stream";
                case ".glb": return "model/gltf-binary";
                case ".gltf": return "model/gltf+json";
                case ".fbx": return "application/octet-stream";
                case ".txt": return "text/plain; charset=utf-8";
                case ".png": return "image/png";
                case ".jpg": return "image/jpeg";
                case ".jpeg": return "image/jpeg";
                case ".svg": return "image/svg+xml";
                default: return "application/octet-stream";
            }
        }

        private static byte[] ReadRawBytes(HttpListenerRequest req)
        {
            using (var ms = new MemoryStream())
            {
                req.InputStream.CopyTo(ms);
                return ms.ToArray();
            }
        }

        private static string ReadRawBody(HttpListenerRequest req)
        {
            using (var sr = new StreamReader(req.InputStream, Encoding.UTF8))
            {
                return sr.ReadToEnd();
            }
        }

        private static Dictionary<string, object> ReadJsonBody(HttpListenerRequest req)
        {
            return JsonHelper.DeserializeDict(ReadRawBody(req));
        }

        private static void WriteJson(HttpListenerResponse resp, int status, object payload)
        {
            WriteRawJson(resp, status, JsonHelper.Serialize(payload));
        }

        private static void WriteRawJson(HttpListenerResponse resp, int status, string json)
        {
            byte[] bytes = Encoding.UTF8.GetBytes(json);
            resp.StatusCode = status;
            resp.ContentType = "application/json; charset=utf-8";
            resp.ContentLength64 = bytes.Length;
            resp.OutputStream.Write(bytes, 0, bytes.Length);
            resp.Close();
        }
    }
}
