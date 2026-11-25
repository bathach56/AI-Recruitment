using System.ComponentModel.DataAnnotations;
using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using webAI.Controllers;
using webAI.Data;
using webAI.Services;

void Check(bool condition, string label) { if (!condition) throw new Exception(label); }
var options = new DbContextOptionsBuilder<RecruitmentDbContext>().UseSqlServer(
    Environment.GetEnvironmentVariable("ConnectionStrings__Recruitment") ?? "Server=(localdb)\\MSSQLLocalDB;Database=AIRecruitmentDb;Integrated Security=true;TrustServerCertificate=true;Connect Timeout=5").Options;
await using var db = new RecruitmentDbContext(options);
var fake = new FixtureAi();
var service = new InterviewService(db, new PrivateDocumentStore(db), fake);
Check(service.Owned("candidate-only").Where(s => s.Id == Guid.Empty).ToQueryString().Contains("Subject"), "Session ownership query did not translate");
var oversized = new InterviewReplyRequest { RequestId = Guid.NewGuid(), Content = new string('x', 2001) };
Check(!Validator.TryValidateObject(oversized, new ValidationContext(oversized), [], true), "Oversized answer accepted");
var consentController = new InterviewController(service, fake, Microsoft.Extensions.Logging.Abstractions.NullLogger<InterviewController>.Instance);
var denied = await consentController.Reply(Guid.NewGuid(), new InterviewReplyRequest { RequestId = Guid.NewGuid(), Content = "test", ShareWithGemini = false }, default);
Check(denied is Microsoft.AspNetCore.Mvc.BadRequestObjectResult && fake.Calls == 0, "Missing Gemini consent reached AI");
var requestId = Guid.NewGuid();
var sample = new InterviewSession { TranscriptJson = JsonSerializer.Serialize(new[] { new InterviewTurn("user", "TEST FIXTURE", requestId) }, InterviewService.Json) };
Check(InterviewService.ReadTurns(sample).Single().RequestId == requestId, "Retry identifier lost during transcript serialization");
var handler = new FixtureHandler();
var http = new InterviewAiClient(new HttpClient(handler), new ConfigurationBuilder().Build());
Check(!(await http.StatusAsync(CancellationToken.None)).Ready, "Unavailable local model became ready");
Check(await http.ParseAsync([1, 2], "Hồ sơ.docx", CancellationToken.None) == "TEST CV", "Parse contract changed");
Check(await http.ReplyAsync("TEST CV", "Backend", "", "vi", [new("user", "Bắt đầu", requestId)], CancellationToken.None) == "TEST ANSWER", "Coach response contract changed");
handler.InvalidReply = true;
try { await http.ReplyAsync("TEST CV", "Backend", "", "vi", [new("user", "Bắt đầu", requestId)], CancellationToken.None); throw new Exception("Empty AI reply accepted"); }
catch (HttpRequestException) { }
Console.WriteLine("PASS: ownership SQL translation, answer limits, transcript IDs, parser transport and missing/invalid AI response contracts.");
if (!args.Contains("--sql")) { Console.WriteLine("SQL integration skipped; use --sql on the development database."); return; }
await InterviewSessionSetup.InitializeAsync(db);
await using var tx = await db.Database.BeginTransactionAsync();
try {
    var subject = "interview-test-" + Guid.NewGuid().ToString("N");
    var candidate = new CandidateProfile { Subject = subject, FullName = "Rollback fixture" };
    db.Candidates.Add(candidate); await db.SaveChangesAsync();
    var company = new Company { OwnerSubject = subject, Name = "QA career company" };
    db.Companies.Add(company); await db.SaveChangesAsync();
    var live = new JobPosting { CompanyId = company.Id, Title = "UniqueCareerTestSkill", Skills = "UniqueCareerTestSkill", Deadline = DateTimeOffset.UtcNow.AddDays(1) };
    var draft = new JobPosting { CompanyId = company.Id, Title = "UniqueCareerTestSkill", Status = "Draft", Deadline = DateTimeOffset.UtcNow.AddDays(1) };
    var expired = new JobPosting { CompanyId = company.Id, Title = "UniqueCareerTestSkill", Deadline = DateTimeOffset.UtcNow.AddDays(-1) };
    var demo = new JobPosting { CompanyId = company.Id, Title = "UniqueCareerTestSkill", IsDemo = true, Deadline = DateTimeOffset.UtcNow.AddDays(1) };
    db.Jobs.AddRange(live, draft, expired, demo); await db.SaveChangesAsync();
    var sources = JsonSerializer.Deserialize<List<CareerJobSource>>(await service.JobContextAsync("UniqueCareerTestSkill", default), InterviewService.Json)!;
    Check(sources.Any(s => s.Id == live.Id) && !sources.Any(s => s.Id == draft.Id || s.Id == expired.Id || s.Id == demo.Id), "Invalid job recommended");
    var general = await service.CreateAsync(subject, 0, "General advice", "", "vi", default);
    Check(general != null && general.ResumeId == 0, "General chat requires a CV");
    await service.DeleteAsync(subject, general!.Id, default);
    var key = Guid.NewGuid().ToString("N") + ".docx";
    db.Documents.Add(new StoredDocument { StorageKey = key, Data = [1, 2], Sha256 = "fixture" });
    var resume = new Resume { CandidateId = candidate.Id, Name = "fixture.docx", StorageKey = key };
    db.Resumes.Add(resume); await db.SaveChangesAsync();
    Check(await service.CreateAsync("outsider", resume.Id, "Backend", "", "vi", default) == null, "Foreign CV accepted");
    var created = (await service.CreateAsync(subject, resume.Id, "Backend", "", "vi", default))!;
    Check(await service.ReplyAsync("outsider", created.Id, requestId, "hello", default) == null, "Foreign interview accessible");
    var turns = (await service.ReplyAsync(subject, created.Id, requestId, "Bắt đầu", default))!;
    Check(turns.Count == 2 && fake.Calls == 1, "Practice turn not persisted");
    await service.ReplyAsync(subject, created.Id, requestId, "Bắt đầu", default);
    Check(fake.Calls == 1, "Retry generated another AI answer");
    fake.Fail = true;
    try { await service.ReplyAsync(subject, created.Id, Guid.NewGuid(), "Câu trả lời", default); throw new Exception("AI failure hidden"); }
    catch (HttpRequestException) { }
    var stored = await service.Owned(subject).SingleAsync();
    Check(InterviewService.ReadTurns(stored).Count == 2 && stored.ActiveLeaseId == null, "AI failure saved a fake answer or retained lease");
    Check(await service.DeleteAsync("outsider", created.Id, default) == 0, "Foreign session deletion allowed");
    Check(await service.DeleteAsync(subject, created.Id, default) == 1 && await db.Resumes.AnyAsync(r => r.Id == resume.Id), "Session deletion removed original CV");
    Console.WriteLine("PASS: SQL CV/session ownership, saved history, retry deduplication, error recovery and private deletion (rollback).");
} finally { await tx.RollbackAsync(); }

class FixtureAi : IInterviewAiClient
{
    public int Calls; public bool Fail;
    public Task<InterviewAiStatus> StatusAsync(CancellationToken ct) => Task.FromResult(new InterviewAiStatus(true, "test-only"));
    public Task<string> ParseAsync(byte[] bytes, string filename, CancellationToken ct) => Task.FromResult("TEST FIXTURE CV");
    public Task<string> ReplyAsync(string cv, string role, string focus, string language, IReadOnlyList<InterviewTurn> turns, CancellationToken ct, string jobs = "")
    { Calls++; return Fail ? Task.FromException<string>(new HttpRequestException("fixture unavailable")) : Task.FromResult("TEST FIXTURE ONLY"); }
}
class FixtureHandler : HttpMessageHandler
{
    public bool InvalidReply;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        var path = request.RequestUri!.AbsolutePath;
        if (path.EndsWith("status")) return new(HttpStatusCode.ServiceUnavailable);
        if (path.EndsWith("parse-cv")) {
            var body = await request.Content!.ReadAsStringAsync(ct);
            if (!body.Contains("cv.docx") || body.Contains("Hồ sơ")) throw new Exception("Unicode transport filename regression");
            return new(HttpStatusCode.OK) { Content = new StringContent("{\"raw_text\":\"TEST CV\"}") };
        }
        return new(HttpStatusCode.OK) { Content = new StringContent(InvalidReply ? "{\"reply\":\"\"}" : "{\"reply\":\"TEST ANSWER\"}") };
    }
}
