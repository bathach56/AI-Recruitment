using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using webAI.Controllers;
using webAI.Data;
using webAI.Services;

void Check(bool condition, string message) { if (!condition) throw new Exception(message); }
var options = new DbContextOptionsBuilder<RecruitmentDbContext>().UseSqlServer(
    Environment.GetEnvironmentVariable("ConnectionStrings__Recruitment") ?? "Server=(localdb)\\MSSQLLocalDB;Database=AIRecruitmentDb;Integrated Security=true;TrustServerCertificate=true;Connect Timeout=5").Options;
await using var db = new RecruitmentDbContext(options);
var service = new ApplicationChatService(db);
// Translation checks do not connect to SQL. Fail here if a projection drops the ownership predicate.
foreach (var role in new[] { "Candidate", "Recruiter", "Admin" }) {
    var sql = service.OwnedThreads("chat-test", role).Where(t => t.ApplicationId == 42).ToQueryString();
    Check(sql.Contains("WHERE") && (role == "Admin" ? sql.Contains("0 = 1") : sql.Contains("42")), "Application ownership predicate incorrect for " + role + ": " + sql);
    var inbox = service.Summaries("chat-test", role, 100).ToQueryString();
    Check(inbox.Contains("TOP") && inbox.Contains("ApplicationMessages"), "Inbox unread/history query failed to translate");
}
foreach (var value in new[] { "", new string('x', 2001) }) {
    var request = new SendMessageRequest { Content = value, ClientMessageId = Guid.NewGuid() };
    Check(!Validator.TryValidateObject(request, new ValidationContext(request), [], true), "Invalid message passed DTO validation");
}
Console.WriteLine("PASS: SQL query translation for 3 roles, ownership filters, inbox paging and message length validation.");
if (!args.Contains("--sql")) { Console.WriteLine("SQL integration skipped. Use --sql against the development database."); return; }
await ApplicationMessageSetup.InitializeAsync(db);
await using var tx = await db.Database.BeginTransactionAsync();
try {
    var key = "chat-test-" + Guid.NewGuid().ToString("N");
    var candidate = new CandidateProfile { Subject = key + "-candidate", FullName = "Chat fixture", Email = "chat@example.test" };
    var company = new Company { OwnerSubject = key + "-recruiter", Name = "Chat fixture" };
    db.Candidates.Add(candidate); db.Companies.Add(company); await db.SaveChangesAsync();
    var job = new JobPosting { CompanyId = company.Id, Title = "Chat fixture", Deadline = DateTimeOffset.UtcNow.AddDays(1) };
    var resume = new Resume { CandidateId = candidate.Id, Name = "Chat fixture" };
    db.Jobs.Add(job); db.Resumes.Add(resume); await db.SaveChangesAsync();
    var application = new JobApplication { CandidateId = candidate.Id, JobId = job.Id, ResumeId = resume.Id };
    db.Applications.Add(application); await db.SaveChangesAsync();
    var ct = CancellationToken.None;
    Check(await service.CanAccessAsync(application.Id, candidate.Subject, "Candidate", ct), "Owner candidate denied");
    Check(await service.CanAccessAsync(application.Id, company.OwnerSubject, "Recruiter", ct), "Owner recruiter denied");
    foreach (var role in new[] { "Candidate", "Recruiter", "Admin" }) {
        var controller = new MessagesController(service) { ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext {
            User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, "outsider"), new Claim(ClaimTypes.Role, role)], "test")) } } };
        Check(await controller.Detail(application.Id, null, ct) is NotFoundResult, "Foreign read allowed");
        Check(await controller.Send(application.Id, new SendMessageRequest { Content = "intrusion", ClientMessageId = Guid.NewGuid() }, ct) is NotFoundResult, "Foreign send allowed");
        Check(await controller.Read(application.Id, new ReadMessagesRequest { ThroughId = long.MaxValue }, ct) is NotFoundResult, "Foreign read-receipt update allowed");
    }
    var id = Guid.NewGuid();
    var first = await service.SendAsync(application.Id, candidate.Subject, id, "Xin chào <script>alert(1)</script>", ct);
    var retry = await service.SendAsync(application.Id, candidate.Subject, id, "Xin chào <script>alert(1)</script>", ct);
    Check(first.Id == retry.Id && await db.ApplicationMessages.CountAsync(m => m.ApplicationId == application.Id) == 1, "Retry duplicated message");
    var reply = await service.SendAsync(application.Id, company.OwnerSubject, Guid.NewGuid(), "Chào bạn", ct);
    await service.ReadAsync(application.Id, company.OwnerSubject, reply.Id, ct);
    var messages = await service.MessagesAsync(application.Id, candidate.Subject, null, ct);
    Check(messages.Single(m => m.Id == first.Id).ReadAt != null && messages.Single(m => m.Id == reply.Id).ReadAt == null, "Read receipts changed sender's own messages");
    Check((await service.Summaries(candidate.Subject, "Candidate", null).SingleAsync()).Unread == 1, "Unread count wrong");
    for (var i = 0; i < 51; i++) await service.SendAsync(application.Id, candidate.Subject, Guid.NewGuid(), "History " + i, ct);
    var latest = await service.MessagesAsync(application.Id, candidate.Subject, null, ct);
    var older = await service.MessagesAsync(application.Id, candidate.Subject, latest.Min(m => m.Id), ct);
    Check(latest.Length == 50 && older.Length == 3 && !latest.Select(m => m.Id).Intersect(older.Select(m => m.Id)).Any(), "History pagination skipped or duplicated messages");
    Console.WriteLine("PASS: SQL participant authorization, denied cross-account reads/sends/read receipts, retry deduplication, unread counts, read receipts and history paging (rollback).");
} finally { await tx.RollbackAsync(); }
