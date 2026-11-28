using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;

// A tiny .scr shim: Windows launches this with /s, and it forwards that to the
// real 邦布屏保 executable whose path sits in "<this file>.path".
internal static class ScreensaverLauncher
{
    private static int Main(string[] args)
    {
        try
        {
            string self = Assembly.GetExecutingAssembly().Location;
            string[] candidates = { self + ".path", Path.ChangeExtension(self, ".path") };

            string target = null;
            foreach (string candidate in candidates)
            {
                if (File.Exists(candidate))
                {
                    target = File.ReadAllText(candidate).Trim().Trim('"');
                    if (target.Length > 0) break;
                }
            }

            if (string.IsNullOrEmpty(target) || !File.Exists(target)) return 1;

            string forwarded = args != null && args.Length > 0 ? string.Join(" ", args) : "/s";
            var info = new ProcessStartInfo(target, forwarded)
            {
                UseShellExecute = false,
                WorkingDirectory = Path.GetDirectoryName(target),
            };
            Process.Start(info);
            return 0;
        }
        catch
        {
            return 1;
        }
    }
}
