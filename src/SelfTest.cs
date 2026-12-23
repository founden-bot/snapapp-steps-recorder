using System;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;

namespace SnapAppSteps
{
    /// <summary>The rules, checked on every build: `SnapApp Steps Recorder.exe --self-test report.txt` (exit code 0: all right).</summary>
    internal static class SelfTest
    {
        public static int Run(string file)
        {
            var report = new StringBuilder(); int passed = 0, failed = 0;
            void Is(string what, object got, object want) { if (Equals(got, want)) passed++; else { failed++; report.AppendLine("FAILED " + what + ": got <" + got + ">, want <" + want + ">"); } }

            Is("a menu's shortcut goes", Eyes.Clean("Save As...\tCtrl+Shift+S"), "Save As...");
            Is("a browser button's shortcut goes", Eyes.Clean("Settings and more (Alt+F)"), "Settings and more");
            Is("a function key too", Eyes.Clean("Refresh (F5)"), "Refresh");
            Is("brackets of its own stay", Eyes.Clean("Total (USD)"), "Total (USD)");
            Is("the taskbar's own words go", Eyes.Clean("Notepad - 1 running window pinned"), "Notepad");
            Is("pinned", Eyes.Clean("Microsoft Edge pinned"), "Microsoft Edge");
            Is("one line", Eyes.Clean("  Two\r\n lines "), "Two lines");
            Is("a long one is cut", Eyes.Clean(new string('a', 90)).Length, 58);
            Is("nothing", Eyes.Clean(null), "");
            Is("program exe suffix goes", Programs.CleanName("Notepad.exe"), "Notepad");
            Is("program name stays", Programs.CleanName("Microsoft Edge"), "Microsoft Edge");

            var have = new[] { "en", "de", "pt_BR", "pt_PT", "zh_CN", "zh_TW", "no" }.ToList();
            foreach (var (culture, want) in new[] { ("de-AT", "de"), ("pt-BR", "pt_BR"), ("pt-PT", "pt_PT"), ("zh-Hant-TW", "zh_TW"), ("zh-TW", "zh_TW"), ("zh-CN", "zh_CN"), ("nb-NO", "no"), ("ar-SA", "en"), ("en-GB", "en") })
                Is("language of " + culture, Words.Pick(CultureInfo.GetCultureInfo(culture), have), want);
            Words.Load(Path.Combine(Program.Folder, "web"));
            var all = Json.Read(File.ReadAllText(Path.Combine(Program.Folder, "web", "words.json")));
            foreach (var key in new[] { "appShort", "administrator", "paused", "pause", "resume", "barHint", "oneStep", "manySteps", "done" })
                foreach (var language in all) Is(language.Key + " has " + key, ((System.Collections.Generic.Dictionary<string, object>)language.Value).ContainsKey(key), true);

            Is("newer", Updater.Newer("1.0.10", "1.0.9"), true); Is("not newer", Updater.Newer("1.0.9", "1.0.9"), false);
            const string sha = "2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881", signature = "ouM/KZPYgP4StFGouIcWxkCZ/2/4j5292DIkzHrlTqQD22JtBCDUdmeCwU8KalaYIf8c8TteWrvHhnP3jBfE55i8dUb8LONZuLyiEkRWmeMDSQCrHNhXxVAF7btS1tZp9JaSC23+wwemLoyV364SbCadbVCtyYmaVbl3VjH856+ZDvOGTamShBahI+N9dFmnmbNRRWnwqN2oVelGauVCBJKJasBA/K2MIj9F9nV0U23kKN4PvFN4LHRoDkLHNLnwpdZOV8efilGvi3ugJJgeXHOgjscoMwvbLwyXdu6Nf1cBa/cYuW+np7XctDkErFPvzhgKFM/0DrCKTeYy2HkwMOGXwZaIu2xVET09qhMdoKOCoYIjHBFoBAFj8O8UvcAA8ga57SSpSEq3GKFiDM34aSeRHjMNbdIwFU0dRMc7W70nkYRT1Px8y6wAJuJxL8hEAYigZtVCVMGLWqHt47DvEBw3eMd1aLnUGsaud/WgZf+odG8aaX+SeWv6pCyiHgOa";
            Is("a signed update", Updater.Signed("9.9.9", sha, signature), true);
            Is("another version under that signature", Updater.Signed("9.9.8", sha, signature), false);
            Is("no signature", Updater.Signed("9.9.9", sha, ""), false);

            report.Insert(0, passed + " of " + (passed + failed) + " rules passed" + Environment.NewLine);
            File.WriteAllText(file, report.ToString());
            return failed == 0 ? 0 : 1;
        }
    }
}
