using System;

namespace SnapAppWindows
{
    /// <summary>What sets this app apart from SnapApp's others for Windows. They share the code in shared/.</summary>
    internal static class App
    {
        /// <summary>Its name, which its folder in %LOCALAPPDATA% has too.</summary>
        public const string Name = "SnapApp Steps Recorder";
        /// <summary>How it names itself to snapapp.im, with its version.</summary>
        public const string Agent = "SnapAppSteps";
        /// <summary>Where its newest version stands, and what that installer's name begins with.</summary>
        public const string Feed = "https://snapapp.im/download/steps-recorder-windows.json", Setup = "SnapApp-Steps-Recorder-Setup-";
        /// <summary>What a release's signature begins with. Nothing here: 1.0.1 and older check it without.</summary>
        public const string Seal = "";
        /// <summary>The address its page has inside the app, which exists nowhere else.</summary>
        public const string Origin = "https://steps.snapapp.example";
        /// <summary>What only the tests set.</summary>
        public static string Setting(string name) => Environment.GetEnvironmentVariable("SNAPAPP_STEPS_" + name);
    }
}
