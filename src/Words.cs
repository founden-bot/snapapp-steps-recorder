using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Web.Script.Serialization;

namespace SnapAppSteps
{
    internal static class Json
    {
        private static readonly JavaScriptSerializer tool = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        public static Dictionary<string, object> Read(string text) => tool.Deserialize<Dictionary<string, object>>(text) ?? new Dictionary<string, object>();
        public static string Write(object value) => tool.Serialize(value);
        public static string Text(Dictionary<string, object> from, string key) => from.TryGetValue(key, out var value) ? value as string : null;
    }

    /// <summary>The recorder's words in the language of this Windows, from the same file the guide page reads (web/words.json).</summary>
    internal static class Words
    {
        private static Dictionary<string, object> chosen, english;
        public static string Language { get; private set; } = "en";

        public static void Load(string folder)
        {
            var all = Json.Read(File.ReadAllText(Path.Combine(folder, "words.json")));
            english = (Dictionary<string, object>)all["en"];
            var culture = Environment.GetEnvironmentVariable("SNAPAPP_STEPS_LANGUAGE") is string asked && asked != "" ? CultureInfo.GetCultureInfo(asked) : CultureInfo.CurrentUICulture;
            Language = Pick(culture, all.Keys.ToList());
            chosen = (Dictionary<string, object>)all[Language];
        }

        internal static string Pick(CultureInfo culture, List<string> have)
        {
            var name = culture.Name.Replace('-', '_');
            if (have.Contains(name)) return name;
            var two = culture.TwoLetterISOLanguageName;
            if (two == "zh") return name.Contains("Hant") || name.EndsWith("TW") || name.EndsWith("HK") || name.EndsWith("MO") ? "zh_TW" : "zh_CN";
            if (two == "nb" || two == "nn") two = "no";
            if (two == "pt") return "pt_PT";
            return have.Contains(two) ? two : "en";
        }

        public static string Get(string key, params object[] values)
        {
            var text = (chosen.TryGetValue(key, out var own) ? own : english[key]) as string;
            for (int i = 0; i < values.Length; i++) text = text.Replace("$" + (i + 1), Convert.ToString(values[i]));
            return text;
        }
    }

    internal static class Log
    {
        private static readonly object door = new object();
        public static string Folder = Environment.GetEnvironmentVariable("SNAPAPP_STEPS_HOME") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SnapApp Steps Recorder");

        /// <summary>What went wrong, for this PC only: never a name, a click or a word from a guide.</summary>
        public static void Write(string line)
        {
            try
            {
                lock (door)
                {
                    Directory.CreateDirectory(Folder);
                    var file = Path.Combine(Folder, "log.txt");
                    if (File.Exists(file) && new FileInfo(file).Length > 200_000) File.Delete(file);
                    File.AppendAllText(file, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ", CultureInfo.InvariantCulture) + line + Environment.NewLine);
                }
            }
            catch (Exception) { }
        }
    }
}
