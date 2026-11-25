using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using webAI.Services;

namespace webAI.Controllers;

[ApiController, Route("api/interview"), Authorize(Roles = "Candidate"), AutoValidateAntiforgeryToken]
public class InterviewController(InterviewService interviews, IInterviewAiClient ai, ILogger<InterviewController> logger) : ControllerBase
{
    private string Subject => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    [HttpGet("status")]
    public async Task<IActionResult> Status(CancellationToken ct) => Ok(await ai.StatusAsync(ct));

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct) => Ok(await interviews.Owned(Subject).OrderByDescending(s => s.UpdatedAt)
        .Take(20).Select(s => new { s.Id, s.TargetRole, s.ResumeName, s.Language, s.CreatedAt, s.UpdatedAt }).ToListAsync(ct));

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Detail(Guid id, CancellationToken ct)
    {
        var session = await interviews.Owned(Subject).SingleOrDefaultAsync(s => s.Id == id, ct);
        return session == null ? NotFound() : Ok(new { session.Id, session.TargetRole, session.ResumeName, session.Focus, session.Language,
            session.ResumeId, turns = InterviewService.ReadTurns(session), busy = session.BusyUntil > DateTimeOffset.UtcNow });
    }

    [HttpPost, EnableRateLimiting("interview")]
    public Task<IActionResult> Create(CreateInterviewRequest request, CancellationToken ct) => Execute(async () => {
        if (request.ResumeId > 0 && !request.UseCvForPractice) return BadRequest(new { message = "Xác nhận dùng CV cho cuộc trò chuyện." });
        if (string.IsNullOrWhiteSpace(request.TargetRole)) return BadRequest(new { message = "Nhập vị trí muốn luyện phỏng vấn." });
        var session = await interviews.CreateAsync(Subject, request.ResumeId, request.TargetRole, request.Focus ?? "", request.Language, ct);
        return session == null ? NotFound() : Ok(new { session.Id });
    }, ct);

    [HttpPost("{id:guid}/reply"), EnableRateLimiting("interview")]
    public Task<IActionResult> Reply(Guid id, InterviewReplyRequest request, CancellationToken ct) => Execute(async () => {
        if (!request.ShareWithGemini) return BadRequest(new { message = "Cần đồng ý gửi câu hỏi, lịch sử và nội dung CV đã chọn đến Google Gemini trước khi gửi." });
        if (request.RequestId == Guid.Empty || string.IsNullOrWhiteSpace(request.Content)) return BadRequest(new { message = "Nhập nội dung hợp lệ." });
        var turns = await interviews.ReplyAsync(Subject, id, request.RequestId, request.Content, ct);
        return turns == null ? NotFound() : Ok(new { turns });
    }, ct);

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct) => await interviews.DeleteAsync(Subject, id, ct) > 0
        ? NoContent() : NotFound(new { message = "Không tìm thấy phiên hoặc AI đang xử lý. Thử lại sau." });

    private async Task<IActionResult> Execute(Func<Task<IActionResult>> action, CancellationToken ct)
    {
        try { return await action(); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (InterviewBusyException ex) { return Conflict(new { message = ex.Message }); }
        catch (HttpRequestException ex) {
            logger.LogWarning("Interview AI request failed with status {Status}", ex.StatusCode);
            if (ex.StatusCode == System.Net.HttpStatusCode.TooManyRequests)
                return StatusCode(429, new { message = "Gemini đang giới hạn yêu cầu hoặc hết hạn mức API. Kiểm tra hạn mức Google AI Studio và thử lại sau." });
            var invalid = ex.StatusCode is System.Net.HttpStatusCode.UnprocessableEntity or System.Net.HttpStatusCode.UnsupportedMediaType;
            return StatusCode(invalid ? 422 : 503, new { message = invalid ? "Không đọc được CV hoặc hội thoại quá dài. Kiểm tra CV và tạo phiên mới nếu cần." : "Gemini chưa trả lời được. Kiểm tra Python, internet, API key, quyền truy cập mô hình và bộ lọc nội dung. Câu hỏi vẫn được giữ để thử lại." });
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return StatusCode(504, new { message = "Gemini phản hồi quá thời gian chờ. Hãy thử lại; không có câu trả lời thay thế được tạo." }); }
    }
}

public class CreateInterviewRequest
{
    [Range(0, int.MaxValue)] public int ResumeId { get; set; }
    [Required, StringLength(150)] public string TargetRole { get; set; } = "";
    [StringLength(500)] public string Focus { get; set; } = "";
    [RegularExpression("^(vi|en)$"), Required] public string Language { get; set; } = "vi";
    public bool UseCvForPractice { get; set; }
}
public class InterviewReplyRequest
{
    public bool ShareWithGemini { get; set; }
    public Guid RequestId { get; set; }
    [Required, StringLength(2000)] public string Content { get; set; } = "";
}
