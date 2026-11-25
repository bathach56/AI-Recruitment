using System.ComponentModel.DataAnnotations;
using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.EntityFrameworkCore;
using webAI.Data;

namespace webAI.Services;

public class ResumeDraft
{
    [Required, StringLength(150)] public string FullName { get; set; } = "";
    [Required, StringLength(200)] public string Title { get; set; } = "";
    [Required, EmailAddress, StringLength(150)] public string Email { get; set; } = "";
    [StringLength(30)] public string Phone { get; set; } = "";
    [StringLength(2000)] public string Summary { get; set; } = "";
    [StringLength(6000)] public string Experience { get; set; } = "";
    [StringLength(3000)] public string Education { get; set; } = "";
    [StringLength(2000)] public string Skills { get; set; } = "";
}

public record ResumeJobMatch(int JobId, string[] MatchedSkills, int RequiredSkillCount);

public class CandidateResumeService(RecruitmentDbContext db, PrivateDocumentStore files, IInterviewAiClient parser)
{
    public IQueryable<Resume> Owned(string subject) => from r in db.Resumes.AsNoTracking()
        join c in db.Candidates on r.CandidateId equals c.Id where c.Subject == subject select r;

    public async Task<bool> SetPrimaryAsync(string subject, int id, CancellationToken ct)
    {
        var candidateId = await db.Candidates.Where(c => c.Subject == subject).Select(c => (int?)c.Id).SingleOrDefaultAsync(ct);
        if (candidateId == null) return false;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        // Serialize primary changes for this candidate, including requests from multiple tabs.
        await db.Candidates.Where(c => c.Id == candidateId).ExecuteUpdateAsync(s => s.SetProperty(c => c.Summary, c => c.Summary), ct);
        if (!await Owned(subject).AnyAsync(r => r.Id == id, ct)) return false;
        await db.Resumes.Where(r => r.CandidateId == candidateId && r.IsPrimary).ExecuteUpdateAsync(s => s.SetProperty(r => r.IsPrimary, false), ct);
        var changed = await db.Resumes.Where(r => r.CandidateId == candidateId && r.Id == id).ExecuteUpdateAsync(s => s.SetProperty(r => r.IsPrimary, true), ct);
        if (changed != 1) return false;
        await transaction.CommitAsync(ct);
        return true;
    }

    public async Task<string> TextAsync(Resume resume, CancellationToken ct)
    {
        var bytes = await files.ReadAsync(resume.StorageKey, ct) ?? throw new ArgumentException("Không tìm thấy tệp CV đã lưu.");
        var text = resume.StorageKey.EndsWith(".docx", StringComparison.OrdinalIgnoreCase)
            ? DocxPreviewText.Read(bytes) : await parser.ParseAsync(bytes, resume.Name, ct);
        if (string.IsNullOrWhiteSpace(text)) throw new ArgumentException("CV không có văn bản đọc được. Hãy dùng PDF có văn bản hoặc Word (.docx).");
        return text;
    }

    public async Task<Resume> CreateAsync(string subject, ResumeDraft draft, CancellationToken ct)
    {
        var candidate = await db.Candidates.SingleAsync(c => c.Subject == subject, ct);
        using var stream = new MemoryStream(BuildDocx(draft));
        var file = new FormFile(stream, 0, stream.Length, "file", "CV.docx");
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var key = await files.SaveAsync(file);
        var resume = new Resume { CandidateId = candidate.Id, Name = $"CV - {draft.FullName.Trim()} - {draft.Title.Trim()}.docx",
            StorageKey = key, ContentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Size = stream.Length };
        db.Resumes.Add(resume); await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct);
        return resume;
    }

    public static byte[] BuildDocx(ResumeDraft draft)
    {
        XNamespace w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        XElement Paragraph(string text, bool heading = false) => new(w + "p",
            new XElement(w + "r", heading ? new XElement(w + "rPr", new XElement(w + "b")) : null,
                new XElement(w + "t", new XAttribute(XNamespace.Xml + "space", "preserve"), text)));
        var body = new XElement(w + "body", Paragraph(draft.FullName.Trim(), true), Paragraph(draft.Title.Trim()), Paragraph(draft.Email + " · " + draft.Phone));
        foreach (var (title, value) in new[] { ("Giới thiệu", draft.Summary), ("Kinh nghiệm làm việc", draft.Experience), ("Học vấn", draft.Education), ("Kỹ năng", draft.Skills) }) {
            if (string.IsNullOrWhiteSpace(value)) continue;
            body.Add(Paragraph(title, true));
            foreach (var line in value.Replace("\r", "").Split('\n')) body.Add(Paragraph(line));
        }
        using var output = new MemoryStream();
        using (var zip = new ZipArchive(output, ZipArchiveMode.Create, true)) {
            void Write(string path, string text) { using var writer = new StreamWriter(zip.CreateEntry(path).Open(), new UTF8Encoding(false)); writer.Write(text); }
            Write("[Content_Types].xml", "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>");
            Write("_rels/.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>");
            Write("word/document.xml", new XDocument(new XElement(w + "document", new XAttribute(XNamespace.Xmlns + "w", w), body)).ToString());
        }
        return output.ToArray();
    }

    public static ResumeJobMatch MatchSkills(string text, JobPosting job)
    {
        var skills = job.Skills.Split([',', ';', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var matched = skills.Where(skill => Regex.IsMatch(text.Normalize(), @"(?<![\p{L}\p{N}_+#])" + Regex.Escape(skill.Normalize()).Replace("\\ ", @"\s+") + @"(?![\p{L}\p{N}_+#])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(200))).ToArray();
        return new(job.Id, matched, skills.Length);
    }
}
