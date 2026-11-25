using System.Text;
using webAI.Services;

void Check(bool ok, string label) { if (!ok) throw new Exception(label); }
foreach (var prefix in new[] { "", "\n", " \t\r\n\f" })
    Check(PdfSignature.HasHeader(Encoding.ASCII.GetBytes(prefix + "%PDF-1.7\n")), "PDF exporter prefix rejected");
foreach (var prefix in new[] { "MZ", "<html>", "\0", new string(' ', 1024) })
    Check(!PdfSignature.HasHeader(Encoding.ASCII.GetBytes(prefix + "%PDF-1.7\n")), "Non-whitespace or excessive prefix accepted");
Check(!PdfSignature.HasHeader([]) && !PdfSignature.HasHeader("%PD"u8), "Truncated header accepted");
if (args.Length > 0) {
    var paths = Directory.GetFiles(args[0], "*.pdf");
    var oldRejected = 0;
    foreach (var path in paths) {
        var bytes = File.ReadAllBytes(path);
        if (!bytes.AsSpan().StartsWith("%PDF-"u8)) oldRejected++;
        Check(bytes.Length <= 10485760 && PdfSignature.HasHeader(bytes) && Encoding.ASCII.GetString(bytes.AsSpan(Math.Max(0, bytes.Length - 1024))).Contains("%%EOF"), "Storage gate rejected " + Path.GetFileName(path));
    }
    Console.WriteLine($"PASS: {paths.Length} sample PDFs pass storage format/size gate; {oldRejected} rejected by old header check.");
}
Console.WriteLine("PASS: PDF header boundaries, allowed whitespace and disguised-file rejection.");
