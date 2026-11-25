using Microsoft.EntityFrameworkCore;
using webAI.Data;

namespace webAI.Services;

public class ChatThread
{
    public int ApplicationId { get; init; }
    public string JobTitle { get; init; } = "";
    public string CandidateName { get; init; } = "";
    public string CompanyName { get; init; } = "";
    public string CandidateSubject { get; init; } = "";
    public string RecruiterSubject { get; init; } = "";
    public DateTimeOffset SubmittedAt { get; init; }
}
public record ChatMessageDto(long Id, string Content, bool IsMine, DateTimeOffset CreatedAt, DateTimeOffset? ReadAt, Guid ClientMessageId);
public record ChatSummary(int ApplicationId, string JobTitle, string PeerName, int Unread, string? LastMessage);

public class ApplicationChatService(RecruitmentDbContext db)
{
    public IQueryable<ChatSummary> Summaries(string subject, string role, int? before) =>
        OwnedThreads(subject, role).Where(t => !before.HasValue || t.ApplicationId < before.Value)
            .OrderByDescending(t => t.ApplicationId).Take(50)
            .Select(t => new ChatSummary(t.ApplicationId, t.JobTitle, role == "Candidate" ? t.CompanyName : t.CandidateName,
                db.ApplicationMessages.Count(m => m.ApplicationId == t.ApplicationId && m.SenderSubject != subject && m.ReadAt == null),
                db.ApplicationMessages.Where(m => m.ApplicationId == t.ApplicationId).OrderByDescending(m => m.Id).Select(m => m.Content).FirstOrDefault()));

    public IQueryable<ChatThread> OwnedThreads(string subject, string role) =>
        from a in db.Applications.AsNoTracking()
        join c in db.Candidates on a.CandidateId equals c.Id
        join j in db.Jobs on a.JobId equals j.Id
        join company in db.Companies on j.CompanyId equals company.Id
        where (role == "Candidate" && c.Subject == subject) || (role == "Recruiter" && company.OwnerSubject == subject)
        select new ChatThread { ApplicationId = a.Id, JobTitle = j.Title, CandidateName = c.FullName,
            CompanyName = company.Name, CandidateSubject = c.Subject, RecruiterSubject = company.OwnerSubject, SubmittedAt = a.SubmittedAt };

    public async Task<bool> CanAccessAsync(int applicationId, string subject, string role, CancellationToken ct) =>
        await OwnedThreads(subject, role).AnyAsync(t => t.ApplicationId == applicationId, ct);

    public Task<ChatMessageDto[]> MessagesAsync(int applicationId, string subject, long? before, CancellationToken ct) =>
        db.ApplicationMessages.AsNoTracking().Where(m => m.ApplicationId == applicationId && (!before.HasValue || m.Id < before.Value))
            .OrderByDescending(m => m.Id).Take(50)
            .Select(m => new ChatMessageDto(m.Id, m.Content, m.SenderSubject == subject, m.CreatedAt, m.ReadAt, m.ClientMessageId)).ToArrayAsync(ct);

    public async Task<ChatMessageDto> SendAsync(int applicationId, string subject, Guid clientId, string content, CancellationToken ct)
    {
        var previous = await db.ApplicationMessages.AsNoTracking().SingleOrDefaultAsync(m => m.ApplicationId == applicationId && m.SenderSubject == subject && m.ClientMessageId == clientId, ct);
        if (previous != null) return ToDto(previous);
        var message = new ApplicationMessage { ApplicationId = applicationId, SenderSubject = subject, ClientMessageId = clientId, Content = content.Trim() };
        db.ApplicationMessages.Add(message);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) when (ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 }) {
            db.Entry(message).State = EntityState.Detached;
            previous = await db.ApplicationMessages.AsNoTracking().SingleAsync(m => m.ApplicationId == applicationId && m.SenderSubject == subject && m.ClientMessageId == clientId, ct);
            return ToDto(previous);
        }
        return ToDto(message);
    }

    private static ChatMessageDto ToDto(ApplicationMessage m) => new(m.Id, m.Content, true, m.CreatedAt, m.ReadAt, m.ClientMessageId);

    public Task<int> ReadAsync(int applicationId, string subject, long throughId, CancellationToken ct) =>
        db.ApplicationMessages.Where(m => m.ApplicationId == applicationId && m.SenderSubject != subject && m.Id <= throughId && m.ReadAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.ReadAt, DateTimeOffset.UtcNow), ct);
}
