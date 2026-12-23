using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace SnapAppSteps
{
    /// <summary>
    /// Keeps the app from the website current (the Microsoft Store updates its own). Once a day it asks snapapp.im for the
    /// newest version, and after the window closes it installs a file only if SnapApp's own release key signed it. The
    /// private half of that key is not on the website: a changed page or a changed file installs nothing.
    /// </summary>
    internal static class Updater
    {
        private const string Address = "https://snapapp.im/download/steps-recorder-windows.json";
        private const string Modulus = "2UlqBDnbzQfVKDtodO+ujV0zQe4L0QZJdIHfDDMzBPw1NfMwRb6JuMrBhmbP3QTUPCG+BpEZu0YSOgSSI+1Byns5le/4P+07APXXzBzKzpXx1yPEz2UMVcNEWC6CxGa00SbCKy/yClss7BhK/LuAkrdqkxe663PtTac6yp4nMsyoKJigq98FpLISJRg8iwvpbwUdFk9lb3XWHQ80yfOVTTE1FHiAUE4GQCQR6FwKvN39rxqOFSZTEmNSQgl6j6v4BwJ2HsCpBkzV22KZ9jgq3TviQv/AYcIlAD+S0lvJVdEPhzTXP1yMysk7gK9S7xNFNJy5l4kFvfrUoQ1DkMqpqJBtMLGHEjFsuAWLMveVp12Apg3VuHsQ1fMBJGydDDjcnxRXEzoeFeH4M6nc+umBfFB/AEAti1/r24Z8610wnzXOBceK/fsiHjH903IT3mPnoYWvxfM/zDl1UjQgIx14NE/wtHlnqBPDTycrkTWFDBfn96P8SWfgIAoWWNAY9DyP";
        private static readonly string Kept = Path.Combine(Log.Folder, "update.txt");

        public static bool IsStore => Program.Folder.IndexOf("\\WindowsApps\\", StringComparison.OrdinalIgnoreCase) >= 0;

        /// <summary>The newer version's checked installer, on this PC, or null.</summary>
        public static async Task<string> Look()
        {
            if (IsStore || Environment.GetEnvironmentVariable("SNAPAPP_STEPS_HOME") != null) return null;
            try
            {
                if (File.Exists(Kept) && DateTime.UtcNow - File.GetLastWriteTimeUtc(Kept) < TimeSpan.FromHours(20)) return null;
                Directory.CreateDirectory(Log.Folder); File.WriteAllText(Kept, Program.Version);
                using (var http = new HttpClient { Timeout = TimeSpan.FromMinutes(5) })
                {
                    http.DefaultRequestHeaders.UserAgent.ParseAdd("SnapAppSteps/" + Program.Version);
                    var release = Json.Read(await http.GetStringAsync(Address).ConfigureAwait(false));
                    string version = Json.Text(release, "version"), url = Json.Text(release, "url"), sha = Json.Text(release, "sha256");
                    if (version == null || url == null || sha == null || !Newer(version, Program.Version) || !url.StartsWith("https://", StringComparison.Ordinal)) return null;
                    if (!Signed(version, sha, Json.Text(release, "signature"))) { Log.Write("update " + version + ": not signed by SnapApp, left alone"); return null; }
                    var bytes = await http.GetByteArrayAsync(url).ConfigureAwait(false);
                    if (Hash(bytes) != sha.ToLowerInvariant()) { Log.Write("update " + version + ": the file is not the signed one, left alone"); return null; }
                    var file = Path.Combine(Path.GetTempPath(), "SnapApp-Steps-Recorder-Setup-" + version + ".exe");
                    File.WriteAllBytes(file, bytes);
                    return file;
                }
            }
            catch (Exception e) { Log.Write("update check: " + e.GetType().Name); return null; }
        }

        public static void Install(Task<string> update)
        {
            if (update.Status != TaskStatus.RanToCompletion || update.Result == null) return;
            try { Process.Start(new ProcessStartInfo(update.Result, "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART") { UseShellExecute = false }); }
            catch (Exception e) { Log.Write("update: " + e.GetType().Name); }
        }

        internal static bool Newer(string a, string b) => System.Version.TryParse(a, out var x) && System.Version.TryParse(b, out var y) && x > y;
        private static string Hash(byte[] bytes) { using (var sha = SHA256.Create()) return string.Concat(sha.ComputeHash(bytes).Select(x => x.ToString("x2"))); }

        internal static bool Signed(string version, string sha256, string signature)
        {
            if (string.IsNullOrEmpty(signature)) return false;
            try
            {
                using (var rsa = new RSACng())
                {
                    rsa.ImportParameters(new RSAParameters { Modulus = Convert.FromBase64String(Modulus), Exponent = new byte[] { 1, 0, 1 } });
                    return rsa.VerifyData(Encoding.UTF8.GetBytes(version + "\n" + sha256.ToLowerInvariant()), Convert.FromBase64String(signature), HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
                }
            }
            catch (Exception) { return false; }
        }
    }
}
