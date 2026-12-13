using System;
using System.Collections.Generic;
using System.Web.Script.Serialization;

namespace Sandhya
{
    public class AppEntry
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string Kind { get; set; } // "uwp", "shortcut", "registry", "builtin", "settings", "file"
        public string Target { get; set; }
        public string Arguments { get; set; }
        public string WorkingDirectory { get; set; }
        public List<string> Aliases { get; set; }
    }

    public class WindowInfo
    {
        public long Handle { get; set; }
        public string Title { get; set; }
        public string ProcessName { get; set; }
        public int ProcessId { get; set; }
        public string Status { get; set; } // "Normal", "Minimized", "Maximized"
        public bool IsForeground { get; set; }
        public bool IsBrowser { get; set; }
    }

    public class UiElementInfo
    {
        public int Index { get; set; }
        public string Name { get; set; }
        public string AutomationId { get; set; }
        public string ControlType { get; set; }
        public string Value { get; set; }
        public bool IsEnabled { get; set; }
        public bool CanInvoke { get; set; }
        public bool CanSetValue { get; set; }
        public int Left { get; set; }
        public int Top { get; set; }
        public int Width { get; set; }
        public int Height { get; set; }
    }

    public class AgentStepLog
    {
        public string Agent { get; set; }      // "Boss", "Discovery", "UIA", "Verifier", "VoiceLock"
        public string Strategy { get; set; }
        public string Action { get; set; }
        public string Status { get; set; }     // "running", "success", "retry", "failed"
        public string Detail { get; set; }
        public long TimestampMs { get; set; }
    }

    public class TaskExecutionResult
    {
        public bool Success { get; set; }
        public string Transcript { get; set; }
        public string SpokenResponse { get; set; }
        public string Summary { get; set; }
        public string ActiveApp { get; set; }
        public string AnimationAction { get; set; }
        public bool NeedsClarification { get; set; }
        public string ClarificationPrompt { get; set; }
        public List<AgentStepLog> Steps { get; set; }
    }

    public class VoiceProfileRecord
    {
        public bool Enrolled { get; set; }
        public string OwnerName { get; set; }
        public string CreatedAt { get; set; }
        public double Strictness { get; set; }
        public double[] NeuralEmbedding { get; set; }
        public double[][] SampleEmbeddings { get; set; }
        public double[] AcousticVector { get; set; }
        public double[][] SampleAcousticVectors { get; set; }
        public double PitchMedianHz { get; set; }
        public double PitchStdHz { get; set; }
    }

    public class SandhyaConfig
    {
        public string SelectedVoice { get; set; }
        public string VoicePitch { get; set; }
        public string VoiceRate { get; set; }
        public double LockStrictness { get; set; }
        public string LlmProvider { get; set; } // "auto", "builtin", "ollama", "gemini", "openai"
        public string OllamaUrl { get; set; }
        public string OllamaModel { get; set; }
        public string ApiKey { get; set; }
        public string ApiModel { get; set; }
    }

    public static class JsonHelper
    {
        private static readonly JavaScriptSerializer Serializer = new JavaScriptSerializer
        {
            MaxJsonLength = 32 * 1024 * 1024
        };

        public static string Serialize(object obj)
        {
            return Serializer.Serialize(obj);
        }

        public static T Deserialize<T>(string json)
        {
            return Serializer.Deserialize<T>(json);
        }

        public static Dictionary<string, object> DeserializeDict(string json)
        {
            if (string.IsNullOrEmpty(json)) return new Dictionary<string, object>();
            return Serializer.Deserialize<Dictionary<string, object>>(json) ?? new Dictionary<string, object>();
        }
    }
}
