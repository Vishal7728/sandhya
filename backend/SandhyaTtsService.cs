using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.WebSockets;
using System.Security;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Sandhya
{
    public class FemaleVoiceOption
    {
        public string Id { get; set; }
        public string Label { get; set; }
        public string Locale { get; set; }
        public string DefaultPitch { get; set; }
        public string DefaultRate { get; set; }
        public string Description { get; set; }
    }

    public class TtsAudioResult
    {
        public byte[] AudioBytes { get; set; }
        public string ContentType { get; set; }
        public string Engine { get; set; }
        public string VoiceUsed { get; set; }
        public string DebugError { get; set; }
    }

    /// <summary>
    /// Synthesizes Sandhya's mature (~30-year-old) female voice using Edge Neural TTS
    /// with automatic Windows SAPI female-only offline fallback.
    /// </summary>
    public class SandhyaTtsService
    {
        private const string BaseUrl = "speech.platform.bing.com/consumer/speech/synthesize/readaloud";
        private readonly ConcurrentDictionary<string, TtsAudioResult> _cache = new ConcurrentDictionary<string, TtsAudioResult>();

        public static readonly FemaleVoiceOption[] CuratedFemaleVoices = new FemaleVoiceOption[]
        {
            new FemaleVoiceOption
            {
                Id = "hi-IN-SwaraNeural",
                Label = "Sandhya (Warm Mature Bilingual Hindi & English)",
                Locale = "hi-IN",
                DefaultPitch = "-6Hz",
                DefaultRate = "-2%",
                Description = "Single authentic 30-year-old Indian woman voice speaking both Hindi and English seamlessly (Default)."
            },
            new FemaleVoiceOption
            {
                Id = "en-US-AvaMultilingualNeural",
                Label = "Ava (Warm Multilingual Mature Female)",
                Locale = "en-US",
                DefaultPitch = "-8Hz",
                DefaultRate = "-2%",
                Description = "Calm, natural multilingual mature female tone (supports English & Hindi)."
            },
            new FemaleVoiceOption
            {
                Id = "en-IN-NeerjaNeural",
                Label = "Neerja (Warm Indian-English Mature Female)",
                Locale = "en-IN",
                DefaultPitch = "-8Hz",
                DefaultRate = "-3%",
                Description = "Warm, poised Indian-English 30s woman voice."
            },
            new FemaleVoiceOption
            {
                Id = "en-IN-NeerjaExpressiveNeural",
                Label = "Neerja Expressive (Conversational)",
                Locale = "en-IN",
                DefaultPitch = "-6Hz",
                DefaultRate = "-2%",
                Description = "Expressive, empathetic mature female voice."
            },
            new FemaleVoiceOption
            {
                Id = "en-US-JennyNeural",
                Label = "Jenny (Calm & Grounded Female)",
                Locale = "en-US",
                DefaultPitch = "-10Hz",
                DefaultRate = "-3%",
                Description = "Steady, reassuring 30s female assistant voice."
            },
            new FemaleVoiceOption
            {
                Id = "en-GB-SoniaNeural",
                Label = "Sonia (Poised British Mature Female)",
                Locale = "en-GB",
                DefaultPitch = "-8Hz",
                DefaultRate = "-3%",
                Description = "Composed, refined British mature female voice."
            }
        };

        private static bool ContainsDevanagari(string s)
        {
            if (string.IsNullOrEmpty(s)) return false;
            for (int i = 0; i < s.Length; i++)
            {
                if (s[i] >= '\u0900' && s[i] <= '\u097F') return true;
            }
            return false;
        }

        public static string EnforceFemaleVoice(string requestedVoice)
        {
            if (!string.IsNullOrWhiteSpace(requestedVoice))
            {
                for (int i = 0; i < CuratedFemaleVoices.Length; i++)
                {
                    if (string.Equals(CuratedFemaleVoices[i].Id, requestedVoice.Trim(), StringComparison.OrdinalIgnoreCase))
                    {
                        return CuratedFemaleVoices[i].Id;
                    }
                }
            }
            return CuratedFemaleVoices[0].Id;
        }

        public static FemaleVoiceOption GetVoiceOption(string voiceId)
        {
            string safeId = EnforceFemaleVoice(voiceId);
            for (int i = 0; i < CuratedFemaleVoices.Length; i++)
            {
                if (CuratedFemaleVoices[i].Id == safeId) return CuratedFemaleVoices[i];
            }
            return CuratedFemaleVoices[0];
        }

        public async Task<TtsAudioResult> SynthesizeAsync(string text, string voiceId, string pitchOverride, string rateOverride)
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                return new TtsAudioResult
                {
                    AudioBytes = new byte[0],
                    ContentType = "audio/mpeg",
                    Engine = "none",
                    VoiceUsed = "none"
                };
            }

            FemaleVoiceOption opt = GetVoiceOption(voiceId);
            // If Hindi Devanagari script is spoken and user had an English-only voice selected,
            // seamlessly use Sandhya's bilingual voice without breaking pronunciation.
            if (ContainsDevanagari(text) && !opt.Id.StartsWith("hi-IN-", StringComparison.OrdinalIgnoreCase) && opt.Id.IndexOf("Multilingual", StringComparison.OrdinalIgnoreCase) < 0)
            {
                opt = CuratedFemaleVoices[0];
            }
            string pitch = string.IsNullOrWhiteSpace(pitchOverride) || !pitchOverride.EndsWith("Hz") ? opt.DefaultPitch : pitchOverride;
            string rate = string.IsNullOrWhiteSpace(rateOverride) ? opt.DefaultRate : rateOverride;
            string cleanText = text.Trim();

            string cacheKey = opt.Id + "|" + pitch + "|" + rate + "|" + cleanText;
            TtsAudioResult cached;
            if (_cache.TryGetValue(cacheKey, out cached))
            {
                return cached;
            }

            string edgeError = "";
            try
            {
                byte[] mp3 = await SynthesizeEdgeNeuralAsync(cleanText, opt, pitch, rate).ConfigureAwait(false);
                if (mp3 != null && mp3.Length > 256)
                {
                    var res = new TtsAudioResult
                    {
                        AudioBytes = mp3,
                        ContentType = "audio/mpeg",
                        Engine = "edge-neural",
                        VoiceUsed = opt.Id
                    };
                    if (_cache.Count < 120) _cache.TryAdd(cacheKey, res);
                    return res;
                }
                edgeError = "Empty audio returned from Edge Neural";
            }
            catch (Exception ex)
            {
                edgeError = ex.GetBaseException().Message;
            }

            string sapiError = "";
            try
            {
                byte[] wav = SynthesizeWindowsSapiFemaleWav(cleanText);
                if (wav != null && wav.Length > 100)
                {
                    var res = new TtsAudioResult
                    {
                        AudioBytes = wav,
                        ContentType = "audio/wav",
                        Engine = "sapi-female",
                        VoiceUsed = "Windows Female SAPI",
                        DebugError = edgeError
                    };
                    return res;
                }
                sapiError = "Empty WAV from SAPI";
            }
            catch (Exception ex)
            {
                sapiError = ex.GetBaseException().Message;
            }

            return new TtsAudioResult
            {
                AudioBytes = new byte[0],
                ContentType = "application/octet-stream",
                Engine = "browser-fallback",
                VoiceUsed = opt.Id,
                DebugError = edgeError + " | " + sapiError
            };
        }

        private async Task<byte[]> SynthesizeEdgeNeuralAsync(string text, FemaleVoiceOption voiceOpt, string pitch, string rate)
        {
            return await Task.Run(delegate
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                const string host = "speech.platform.bing.com";
                string connId = Guid.NewGuid().ToString("N");
                string gec = EdgeTtsDrm.GenerateSecMsGec();
                string pathAndQuery = string.Format(
                    "/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken={0}&ConnectionId={1}&Sec-MS-GEC={2}&Sec-MS-GEC-Version={3}",
                    EdgeTtsDrm.TrustedClientToken,
                    connId,
                    gec,
                    EdgeTtsDrm.SecMsGecVersion
                );

                byte[] keyBytes = new byte[16];
                new Random().NextBytes(keyBytes);
                string wsKey = Convert.ToBase64String(keyBytes);

                using (var tcp = new System.Net.Sockets.TcpClient())
                {
                    tcp.ReceiveTimeout = 15000;
                    tcp.SendTimeout = 15000;
                    tcp.Connect(host, 443);

                    using (var ssl = new System.Net.Security.SslStream(tcp.GetStream(), false))
                    {
                        ssl.AuthenticateAsClient(host);

                        string handshake = string.Format(
                            "GET {0} HTTP/1.1\r\n" +
                            "Host: {1}\r\n" +
                            "Upgrade: websocket\r\n" +
                            "Connection: Upgrade\r\n" +
                            "Sec-WebSocket-Key: {2}\r\n" +
                            "Sec-WebSocket-Version: 13\r\n" +
                            "Pragma: no-cache\r\n" +
                            "Cache-Control: no-cache\r\n" +
                            "Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold\r\n" +
                            "Accept-Language: en-US,en;q=0.9\r\n" +
                            "Cookie: muid={3};\r\n" +
                            "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0\r\n\r\n",
                            pathAndQuery,
                            host,
                            wsKey,
                            EdgeTtsDrm.GenerateMuid()
                        );
                        byte[] hsBytes = Encoding.ASCII.GetBytes(handshake);
                        ssl.Write(hsBytes, 0, hsBytes.Length);
                        ssl.Flush();

                        string respHead = ReadHttpHeader(ssl);
                        if (respHead.IndexOf("101", StringComparison.Ordinal) < 0)
                        {
                            string firstLine = respHead.Split(new char[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries)[0];
                            throw new Exception("Edge TTS handshake failed: " + firstLine);
                        }

                        string timestamp = DateTime.UtcNow.ToString("ddd MMM dd yyyy HH:mm:ss 'GMT+0000 (Coordinated Universal Time)'", CultureInfo.InvariantCulture);
                        string configMsg = string.Format(
                            "X-Timestamp:{0}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n" +
                            "{{\"context\":{{\"synthesis\":{{\"audio\":{{\"metadataoptions\":{{\"sentenceBoundaryEnabled\":\"true\",\"wordBoundaryEnabled\":\"false\"}},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}}}}}\r\n",
                            timestamp
                        );
                        SendWsTextFrame(ssl, configMsg);

                        string escapedText = SecurityElement.Escape(text) ?? text;
                        string shortName = voiceOpt.Id;
                        int firstDash = shortName.IndexOf('-');
                        int secondDash = firstDash > 0 ? shortName.IndexOf('-', firstDash + 1) : -1;
                        string ssmlVoice = (secondDash > 0)
                            ? string.Format("Microsoft Server Speech Text to Speech Voice ({0}, {1})", shortName.Substring(0, secondDash), shortName.Substring(secondDash + 1))
                            : shortName;
                        string ssml = string.Format(
                            "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>" +
                            "<voice name='{0}'>" +
                            "<prosody pitch='{1}' rate='{2}' volume='+0%'>{3}</prosody>" +
                            "</voice></speak>",
                            ssmlVoice,
                            pitch,
                            rate,
                            escapedText
                        );

                        string ssmlMsg = string.Format(
                            "X-RequestId:{0}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:{1}Z\r\nPath:ssml\r\n\r\n{2}",
                            Guid.NewGuid().ToString("N"),
                            timestamp,
                            ssml
                        );
                        SendWsTextFrame(ssl, ssmlMsg);

                        using (var audioStream = new MemoryStream())
                        {
                            while (true)
                            {
                                int opcode;
                                byte[] payload = ReadWsMessage(ssl, out opcode);
                                if (opcode == 8 || payload == null) break; // Close
                                if (opcode == 9) // Ping -> Pong
                                {
                                    SendWsFrame(ssl, 10, payload);
                                    continue;
                                }
                                if (opcode == 1) // Text
                                {
                                    string txt = Encoding.UTF8.GetString(payload);
                                    if (txt.IndexOf("Path:turn.end", StringComparison.OrdinalIgnoreCase) >= 0)
                                    {
                                        break;
                                    }
                                }
                                else if (opcode == 2 && payload.Length > 2) // Binary
                                {
                                    int headerLen = ((int)payload[0] << 8) | payload[1];
                                    int dataOffset = headerLen + 2;
                                    if (headerLen > 0 && dataOffset < payload.Length)
                                    {
                                        string hdr = Encoding.UTF8.GetString(payload, 2, headerLen);
                                        if (hdr.IndexOf("Path:audio", StringComparison.OrdinalIgnoreCase) >= 0)
                                        {
                                            audioStream.Write(payload, dataOffset, payload.Length - dataOffset);
                                        }
                                    }
                                }
                            }
                            return audioStream.ToArray();
                        }
                    }
                }
            }).ConfigureAwait(false);
        }

        private static string ReadHttpHeader(Stream stream)
        {
            var buf = new List<byte>();
            int b;
            while ((b = stream.ReadByte()) != -1)
            {
                buf.Add((byte)b);
                int n = buf.Count;
                if (n >= 4 && buf[n - 4] == '\r' && buf[n - 3] == '\n' && buf[n - 2] == '\r' && buf[n - 1] == '\n')
                {
                    break;
                }
                if (n > 16384) break;
            }
            return Encoding.ASCII.GetString(buf.ToArray());
        }

        private static void SendWsTextFrame(Stream stream, string text)
        {
            SendWsFrame(stream, 1, Encoding.UTF8.GetBytes(text));
        }

        private static void SendWsFrame(Stream stream, int opcode, byte[] payload)
        {
            byte[] mask = new byte[4];
            new Random().NextBytes(mask);
            using (var ms = new MemoryStream())
            {
                ms.WriteByte((byte)(0x80 | (opcode & 0x0F)));
                long len = payload.LongLength;
                if (len < 126)
                {
                    ms.WriteByte((byte)(0x80 | len));
                }
                else if (len <= 65535)
                {
                    ms.WriteByte(0x80 | 126);
                    ms.WriteByte((byte)((len >> 8) & 0xFF));
                    ms.WriteByte((byte)(len & 0xFF));
                }
                else
                {
                    ms.WriteByte(0x80 | 127);
                    for (int s = 56; s >= 0; s -= 8) ms.WriteByte((byte)((len >> s) & 0xFF));
                }
                ms.Write(mask, 0, 4);
                byte[] masked = new byte[payload.Length];
                for (int i = 0; i < payload.Length; i++) masked[i] = (byte)(payload[i] ^ mask[i % 4]);
                ms.Write(masked, 0, masked.Length);
                byte[] frame = ms.ToArray();
                stream.Write(frame, 0, frame.Length);
                stream.Flush();
            }
        }

        private static byte[] ReadWsMessage(Stream stream, out int firstOpcode)
        {
            firstOpcode = 8;
            using (var msg = new MemoryStream())
            {
                bool first = true;
                while (true)
                {
                    int b1 = stream.ReadByte();
                    int b2 = stream.ReadByte();
                    if (b1 < 0 || b2 < 0) return null;

                    bool fin = (b1 & 0x80) != 0;
                    int op = b1 & 0x0F;
                    if (first) { firstOpcode = op; first = false; }

                    bool masked = (b2 & 0x80) != 0;
                    long len = b2 & 0x7F;
                    if (len == 126)
                    {
                        byte[] lb = ReadExact(stream, 2);
                        if (lb == null) return null;
                        len = ((long)lb[0] << 8) | lb[1];
                    }
                    else if (len == 127)
                    {
                        byte[] lb = ReadExact(stream, 8);
                        if (lb == null) return null;
                        len = 0;
                        for (int i = 0; i < 8; i++) len = (len << 8) | lb[i];
                    }

                    byte[] mask = masked ? ReadExact(stream, 4) : null;
                    byte[] data = len > 0 ? ReadExact(stream, (int)len) : new byte[0];
                    if (data == null) return null;
                    if (masked && mask != null)
                    {
                        for (int i = 0; i < data.Length; i++) data[i] ^= mask[i % 4];
                    }
                    msg.Write(data, 0, data.Length);
                    if (fin) break;
                }
                return msg.ToArray();
            }
        }

        private static byte[] ReadExact(Stream stream, int count)
        {
            byte[] buf = new byte[count];
            int read = 0;
            while (read < count)
            {
                int r = stream.Read(buf, read, count - read);
                if (r <= 0) return null;
                read += r;
            }
            return buf;
        }

        private static byte[] SynthesizeWindowsSapiFemaleWav(string text)
        {
            string tempWav = Path.Combine(Path.GetTempPath(), "sandhya_tts_" + Guid.NewGuid().ToString("N") + ".wav");
            try
            {
                string escaped = text.Replace("'", "''");
                string psScript = string.Format(
                    "$sp = New-Object -ComObject SAPI.SpVoice; " +
                    "$voices = $sp.GetVoices('Gender=Female'); " +
                    "if ($voices.Count -gt 0) {{ $sp.Voice = $voices.Item(0) }}; " +
                    "$sp.Rate = -1; " +
                    "$fs = New-Object -ComObject SAPI.SpFileStream; " +
                    "$fs.Open('{0}', 3, $false); " +
                    "$sp.AudioOutputStream = $fs; " +
                    "$xml = '<pitch absmiddle=\"-2\">' + [System.Security.SecurityElement]::Escape('{1}') + '</pitch>'; " +
                    "$sp.Speak($xml, 8); " +
                    "$fs.Close();",
                    tempWav.Replace("'", "''"),
                    escaped
                );

                string encoded = Convert.ToBase64String(Encoding.Unicode.GetBytes(psScript));
                var psi = new System.Diagnostics.ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand " + encoded,
                    CreateNoWindow = true,
                    UseShellExecute = false
                };
                using (var proc = System.Diagnostics.Process.Start(psi))
                {
                    if (proc != null)
                    {
                        proc.WaitForExit(10000);
                    }
                }

                if (File.Exists(tempWav))
                {
                    return File.ReadAllBytes(tempWav);
                }
            }
            finally
            {
                try { if (File.Exists(tempWav)) File.Delete(tempWav); } catch { }
            }
            return new byte[0];
        }
    }
}
