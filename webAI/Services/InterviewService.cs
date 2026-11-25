using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using webAI.Data;

namespace webAI.Services;

public class InterviewBusyException(string message) : Exception(message);

public class InterviewService(RecruitmentDbContext db, PrivateDocumentStore documents, IInterviewAiClient ai)
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public IQueryable<InterviewSession> Owned(string subject) =>
        from s in db.InterviewSessions.AsNoTracking()
        join c in db.Candidates on s.CandidateId equals c.Id
        where c.Subject == subject select s;

    public async Task<InterviewSession?> CreateAsync(string subject, int resumeId, string targetRole, string focus, string language, CancellationToken ct)
    {
        var candidate = await db.Candidates.AsNoTracking().SingleOrDefaultAsync(c => c.Subject == subject, ct);
        if (candidate == null) return null;
        var resume = await (from r in db.Resumes.AsNoTracking() join c in db.Candidates on r.CandidateId equals c.Id
            where r.Id == resumeId && c.Subject == subject select r).SingleOrDefaultAsync(ct);
        if (resumeId != 0 && resume == null) return null;
        if (await Owned(subject).CountAsync(ct) >= 20) throw new ArgumentException("Bạn đã có 20 phiên. Xóa phiên cũ trước khi tạo phiên mới.");
        var bytes = resume == null ? null : await documents.ReadAsync(resume.StorageKey, ct);
        if (resume != null && bytes == null) throw new ArgumentException("Không tìm thấy tệp CV đã lưu.");
        var text = resume == null ? "Chưa chọn CV. Chỉ tư vấn chung, không suy đoán kinh nghiệm ứng viên." : await ai.ParseAsync(bytes!, resume.Name, ct);
        if (text.Length > 8000) throw new ArgumentException("CV quá dài để tư vấn bằng AI. Hãy dùng CV tối đa 8.000 ký tự văn bản.");
        var session = new InterviewSession { CandidateId = candidate.Id, ResumeId = resume?.Id ?? 0, ResumeName = resume?.Name ?? "Không dùng CV",
            TargetRole = targetRole.Trim(), Focus = focus.Trim(), Language = language, CvContext = text };
        db.InterviewSessions.Add(session); await db.SaveChangesAsync(ct); return session;
    }

    public static List<InterviewTurn> ReadTurns(InterviewSession session) => JsonSerializer.Deserialize<List<InterviewTurn>>(session.TranscriptJson, Json) ?? [];

    public async Task<IReadOnlyList<InterviewTurn>?> ReplyAsync(string subject, Guid id, Guid requestId, string text, CancellationToken ct)
    {
        var session = await Owned(subject).SingleOrDefaultAsync(s => s.Id == id, ct);
        if (session == null) return null;
        var turns = ReadTurns(session);
        if (turns.Any(t => t.RequestId == requestId)) return turns;
        if (turns.Count >= 40 || session.CvContext.Length + session.Focus.Length + turns.Sum(t => t.Content.Length) + text.Length > 16000)
            throw new ArgumentException("Phiên đã đạt giới hạn 20 lượt hoặc độ dài hội thoại. Hãy tạo phiên mới.");
        var lease = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var claimed = await db.InterviewSessions.Where(s => s.Id == id && (s.BusyUntil == null || s.BusyUntil < now) && s.UpdatedAt == session.UpdatedAt)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.ActiveLeaseId, lease).SetProperty(s => s.BusyUntil, now.AddMinutes(3)), ct);
        if (claimed == 0) throw new InterviewBusyException("AI đang xử lý hoặc hội thoại vừa thay đổi. Tải lại phiên trước khi gửi tiếp.");
        try {
            turns.Add(new InterviewTurn("user", text.Trim(), requestId));
            var jobs = await JobContextAsync(session.CvContext + " " + text, ct);
            var answer = await ai.ReplyAsync(session.CvContext, session.TargetRole, session.Focus, session.Language, turns, ct, jobs);
            var sources = JsonSerializer.Deserialize<List<CareerJobSource>>(jobs, Json) ?? [];
            var cited = System.Text.RegularExpressions.Regex.Matches(answer, @"\[job:(\d+)\]").Select(m => m.Groups[1].Value).ToHashSet();
            answer = System.Text.RegularExpressions.Regex.Replace(answer, @"\[job:(\d+)\]", m => sources.Any(s => s.Id.ToString() == m.Groups[1].Value) ? m.Value : "[Tin không có trong dữ liệu]");
            turns.Add(new InterviewTurn("assistant", answer, requestId, sources.Where(s => cited.Contains(s.Id.ToString())).ToList()));
            var history = JsonSerializer.Serialize(turns, Json);
            var saved = await db.InterviewSessions.Where(s => s.Id == id && s.ActiveLeaseId == lease)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.TranscriptJson, history).SetProperty(s => s.UpdatedAt, DateTimeOffset.UtcNow)
                    .SetProperty(s => s.ActiveLeaseId, (Guid?)null).SetProperty(s => s.BusyUntil, (DateTimeOffset?)null), ct);
            if (saved == 0) throw new InterviewBusyException("Phiên đã thay đổi. Tải lại để xem kết quả đã lưu.");
            return turns;
        } finally {
            await db.InterviewSessions.Where(s => s.Id == id && s.ActiveLeaseId == lease)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.ActiveLeaseId, (Guid?)null).SetProperty(s => s.BusyUntil, (DateTimeOffset?)null), CancellationToken.None);
        }
    }

    // Bounded lexical retrieval, not a validated matching score.
    public async Task<string> JobContextAsync(string query, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        var jobs = await (from j in db.Jobs.AsNoTracking() join c in db.Companies on j.CompanyId equals c.Id
            where j.Status == "Published" && j.Deadline >= now && !j.IsDemo && !c.IsDemo
            orderby j.CreatedAt descending
            select new { j.Id, j.Title, Company = c.Name, j.City, j.Skills, j.Experience, j.Requirements })
            .Take(200).ToListAsync(ct);
        var terms = System.Text.RegularExpressions.Regex.Matches(query.ToLowerInvariant(), @"[\p{L}\p{N}+#.]{2,}").Select(m => m.Value).Distinct().ToArray();
        string Clip(string value, int n) => value.Length <= n ? value : value[..n];
        return JsonSerializer.Serialize(jobs.Select(j => new { Job = j, Hits = terms.Count(t =>
            (j.Title + " " + j.Skills + " " + j.City + " " + j.Company).Contains(t, StringComparison.OrdinalIgnoreCase)) })
            .OrderByDescending(j => j.Hits).Take(4).Select(x => new {
                x.Job.Id, Title = Clip(x.Job.Title, 150), Company = Clip(x.Job.Company, 150),
                City = Clip(x.Job.City, 80), Skills = Clip(x.Job.Skills, 250), Experience = Clip(x.Job.Experience, 100),
                Requirements = Clip(x.Job.Requirements, 350), Url = "/Jobs/" + x.Job.Id }), new JsonSerializerOptions(Json) { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.Create(System.Text.Unicode.UnicodeRanges.All) });
    }

    public Task<int> DeleteAsync(string subject, Guid id, CancellationToken ct) =>
        db.InterviewSessions.Where(s => s.Id == id && db.Candidates.Any(c => c.Id == s.CandidateId && c.Subject == subject)
            && (s.BusyUntil == null || s.BusyUntil < DateTimeOffset.UtcNow)).ExecuteDeleteAsync(ct);
}
