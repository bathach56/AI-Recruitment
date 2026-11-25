namespace webAI.Services;

public static class PdfSignature
{
    public static bool HasHeader(ReadOnlySpan<byte> bytes)
    {
        // Some exporters prepend a blank line. Accept only bounded whitespace,
        // not arbitrary embedded PDF signatures. Keep original bytes/xref offsets.
        var header = bytes[..Math.Min(bytes.Length, 1024)];
        var offset = 0;
        while (offset < header.Length && header[offset] is 9 or 10 or 12 or 13 or 32) offset++;
        return header[offset..].StartsWith("%PDF-"u8);
    }
}
