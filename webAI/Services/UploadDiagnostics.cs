using System.Diagnostics;

namespace webAI.Services;

// Local development diagnostics only; never record filenames, bodies or credentials.
public static class UploadDiagnostics
{
    public static void Configure(WebApplication app)
    {
        if (!app.Environment.IsDevelopment()) return;
        var directory = Path.Combine(app.Environment.ContentRootPath, "App_Data", "diagnostics");
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, $"web-{DateTime.UtcNow:yyyyMMdd-HHmmss}-{Environment.ProcessId}.log");
        var gate = new object();
        void Write(string text)
        {
            try { lock (gate) File.AppendAllText(path, $"{DateTimeOffset.UtcNow:O} {text}{Environment.NewLine}"); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) {
                app.Logger.LogWarning(ex, "Cannot write local upload diagnostics");
            }
        }
        Write($"START pid={Environment.ProcessId} debugger={Debugger.IsAttached}");
        app.Lifetime.ApplicationStopping.Register(() => Write("STOPPING: host received shutdown signal"));
        app.Lifetime.ApplicationStopped.Register(() => Write("STOPPED: host shutdown completed"));
        AppDomain.CurrentDomain.UnhandledException += (_, args) => Write("UNHANDLED: " + args.ExceptionObject);
        AppDomain.CurrentDomain.ProcessExit += (_, _) => Write($"PROCESS_EXIT code={Environment.ExitCode}");
        app.Logger.LogInformation("Local upload diagnostic log: {Path}", path);
        app.Use(async (context, next) => {
            if (!context.Request.HasFormContentType || !context.Request.Path.StartsWithSegments("/api")) {
                await next(); return;
            }
            var id = context.TraceIdentifier;
            var timer = Stopwatch.StartNew();
            Write($"UPLOAD_BEGIN id={id} path={context.Request.Path} bytes={context.Request.ContentLength}");
            try {
                await next();
                Write($"UPLOAD_END id={id} status={context.Response.StatusCode} ms={timer.ElapsedMilliseconds}");
            } catch (Exception ex) {
                Write($"UPLOAD_EXCEPTION id={id} {ex}");
                throw;
            }
        });
    }
}
