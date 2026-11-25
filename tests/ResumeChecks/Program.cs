using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;
using webAI.Data;
using webAI.Services;

void Check(bool ok, string message) { if (!ok) throw new Exception(message); }
var draft = new ResumeDraft { FullName = "Nguyễn An & <QA>", Title = "Backend .NET", Email = "qa@example.test", Experience = "Dòng 1\nDòng 2", Skills = "C#, ASP.NET Core, SQL Server" };
var text = DocxPreviewText.Read(CandidateResumeService.BuildDocx(draft));
Check(text.Contains(draft.FullName) && text.Contains("Dòng 2") && text.Contains(draft.Skills), "DOCX roundtrip loses content or XML escaping");
var job = new JobPosting { Id = 1, Skills = "C#, C, ASP.NET Core, SQL Server, Java, SQL Server" };
var match = CandidateResumeService.MatchSkills(text, job);
Check(match.MatchedSkills.SequenceEqual(new[] { "C#", "ASP.NET Core", "SQL Server" }) && match.RequiredSkillCount == 5, "Skill matching boundaries or duplicates incorrect");
Check(CandidateResumeService.MatchSkills("JavaScript C++", new() { Skills = "Java,C" }).MatchedSkills.Length == 0, "Partial language match accepted");
Check(CandidateResumeService.MatchSkills("", job).MatchedSkills.Length == 0, "Empty CV matches jobs");
draft.Experience = new string('x', 6001);
Check(!Validator.TryValidateObject(draft, new ValidationContext(draft), [], true), "Oversized draft accepted");
var options = new DbContextOptionsBuilder<RecruitmentDbContext>().UseSqlServer("Server=(localdb)\\MSSQLLocalDB;Database=AIRecruitmentDb;Integrated Security=true;TrustServerCertificate=true;Connect Timeout=5").Options;
await using var db = new RecruitmentDbContext(options);
var service = new CandidateResumeService(db, new PrivateDocumentStore(db), new FakeParser());
Check(service.Owned("owner").Where(r => r.IsPrimary).ToQueryString().Contains("Subject"), "Ownership query not translated");
var index = db.Model.FindEntityType(typeof(Resume))!.GetIndexes().Single(i => i.GetDatabaseName() == "UX_Resumes_Primary");
Check(index.IsUnique && index.GetFilter() == "[IsPrimary] = 1", "Primary CV uniqueness missing");
Console.WriteLine("PASS: DOCX roundtrip, input limits, skill boundaries, ownership SQL and primary index.");
if (!args.Contains("--sql")) { Console.WriteLine("SQL integration skipped (run with --sql)."); return; }
await PrimaryResumeSetup.InitializeAsync(db);
var subject = "resume-check-" + Guid.NewGuid().ToString("N");
var candidate = new CandidateProfile { Subject = subject, FullName = "TEST ONLY" };
db.Candidates.Add(candidate); await db.SaveChangesAsync();
try {
    var a = new Resume { CandidateId = candidate.Id, Name = "A" };
    var b = new Resume { CandidateId = candidate.Id, Name = "B" };
    db.Resumes.AddRange(a, b); await db.SaveChangesAsync();
    Check(!await service.SetPrimaryAsync("another-owner", a.Id, default), "Other account selected this CV");
    Check(await service.SetPrimaryAsync(subject, a.Id, default), "First primary rejected");
    Check(!await service.SetPrimaryAsync(subject, int.MaxValue, default), "Missing CV accepted");
    Check(await db.Resumes.AsNoTracking().AnyAsync(r => r.Id == a.Id && r.IsPrimary), "Failed selection cleared primary");
    Check(await service.SetPrimaryAsync(subject, b.Id, default), "Switch failed");
    Check(await db.Resumes.CountAsync(r => r.CandidateId == candidate.Id && r.IsPrimary) == 1, "Multiple primary CVs");
    await db.Resumes.Where(r => r.Id == b.Id).ExecuteDeleteAsync();
    Check(!await service.Owned(subject).AnyAsync(r => r.IsPrimary), "Deleted primary still referenced");
    Console.WriteLine("PASS: SQL ownership, primary switching, rollback on missing CV and primary deletion.");
} finally {
    await db.Resumes.Where(r => r.CandidateId == candidate.Id).ExecuteDeleteAsync();
    await db.Candidates.Where(c => c.Id == candidate.Id).ExecuteDeleteAsync();
}
class FakeParser : IInterviewAiClient
{
    public Task<InterviewAiStatus> StatusAsync(CancellationToken ct) => throw new NotSupportedException();
    public Task<string> ParseAsync(byte[] bytes, string filename, CancellationToken ct) => throw new NotSupportedException();
    public Task<string> ReplyAsync(string cvContext, string targetRole, string focus, string language, IReadOnlyList<InterviewTurn> turns, CancellationToken ct, string jobs = "") => throw new NotSupportedException();
}
