using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using webAI.Data;
using webAI.Services;

namespace webAI.Controllers;

[ApiController, Route("api/workspace"), Authorize(Roles = "Candidate"), AutoValidateAntiforgeryToken]
public class CandidateResumesController(CandidateResumeService resumes, RecruitmentDbContext db, ILogger<CandidateResumesController> logger) : ControllerBase
{
    private string Subject => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    [HttpPut("resumes/{id:int}/primary")]
    public async Task<IActionResult> Primary(int id, CancellationToken ct) =>
        await resumes.SetPrimaryAsync(Subject, id, ct) ? NoContent() : NotFound();

    [HttpPost("resumes/draft")]
    public async Task<IActionResult> Create(ResumeDraft request, CancellationToken ct)
    {
        var resume = await resumes.CreateAsync(Subject, request, ct);
        return Ok(new { resume.Id, resume.Name });
    }

    [HttpGet("recommended-jobs")]
    public async Task<IActionResult> Recommended(CancellationToken ct)
    {
        var primary = await resumes.Owned(Subject).SingleOrDefaultAsync(r => r.IsPrimary, ct);
        if (primary == null) return Ok(new { resumeId = (int?)null, matches = Array.Empty<ResumeJobMatch>() });
        try {
            var text = await resumes.TextAsync(primary, ct);
            var jobs = await (from j in db.Jobs.AsNoTracking() join c in db.Companies on j.CompanyId equals c.Id
                where j.Status == "Published" && j.Deadline >= DateTimeOffset.UtcNow && !j.IsDemo && !c.IsDemo
                select j).ToListAsync(ct);
            var matches = jobs.Select(j => CandidateResumeService.MatchSkills(text, j)).Where(m => m.MatchedSkills.Length > 0)
                .OrderByDescending(m => (double)m.MatchedSkills.Length / m.RequiredSkillCount).ThenByDescending(m => m.MatchedSkills.Length).ThenBy(m => m.JobId).ToArray();
            // Never deliver a result based on a CV that was switched/deleted during extraction.
            if (!await resumes.Owned(Subject).AnyAsync(r => r.Id == primary.Id && r.IsPrimary, ct))
                return Conflict(new { message = "CV chính vừa thay đổi. Tải lại trang để cập nhật gợi ý." });
            return Ok(new { resumeId = primary.Id, resumeName = primary.Name, matches });
        } catch (Exception ex) when (ex is ArgumentException or InvalidDataException or System.Xml.XmlException) {
            logger.LogWarning(ex, "Cannot extract primary resume {ResumeId}", primary.Id);
            return UnprocessableEntity(new { message = "Chưa đọc được văn bản CV chính. Kiểm tra tệp hoặc chọn CV khác; PDF scan cần OCR." });
        } catch (Exception ex) when (ex is HttpRequestException || ex is OperationCanceledException && !ct.IsCancellationRequested) {
            logger.LogWarning(ex, "Resume extraction service unavailable");
            return StatusCode(503, new { message = "Chưa đọc được PDF để gợi ý việc làm. Kiểm tra dịch vụ Python rồi thử lại." });
        }
    }
}
