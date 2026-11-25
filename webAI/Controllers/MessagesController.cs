using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using webAI.Data;
using webAI.Services;

namespace webAI.Controllers;

[ApiController, Route("api/messages"), Authorize(Roles = "Candidate,Recruiter"), AutoValidateAntiforgeryToken]
public class MessagesController(ApplicationChatService chat) : ControllerBase
{
    private string Subject => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    private string Role => User.FindFirstValue(ClaimTypes.Role)!;

    [HttpGet]
    public async Task<IActionResult> List(int? beforeApplicationId, CancellationToken ct)
    {
        if (beforeApplicationId is <= 0) return BadRequest();
        var threads = await chat.Summaries(Subject, Role, beforeApplicationId).ToListAsync(ct);
        return Ok(threads);
    }

    [HttpGet("{applicationId:int}")]
    public async Task<IActionResult> Detail(int applicationId, long? before, CancellationToken ct)
    {
        if (before is <= 0) return BadRequest();
        var thread = await chat.OwnedThreads(Subject, Role).SingleOrDefaultAsync(t => t.ApplicationId == applicationId, ct);
        if (thread == null) return NotFound();
        var messages = await chat.MessagesAsync(applicationId, Subject, before, ct);
        return Ok(new { thread.ApplicationId, thread.JobTitle, peerName = Role == "Candidate" ? thread.CompanyName : thread.CandidateName,
            messages = messages.Reverse(), hasMore = messages.Length == 50 });
    }

    [HttpPost("{applicationId:int}"), EnableRateLimiting("chat")]
    public async Task<IActionResult> Send(int applicationId, SendMessageRequest request, CancellationToken ct)
    {
        if (!await chat.CanAccessAsync(applicationId, Subject, Role, ct)) return NotFound();
        if (request.ClientMessageId == Guid.Empty || string.IsNullOrWhiteSpace(request.Content))
            return BadRequest(new { message = "Nhập nội dung tin nhắn hợp lệ." });
        return Ok(await chat.SendAsync(applicationId, Subject, request.ClientMessageId, request.Content, ct));
    }

    [HttpPost("{applicationId:int}/read")]
    public async Task<IActionResult> Read(int applicationId, ReadMessagesRequest request, CancellationToken ct)
    {
        if (!await chat.CanAccessAsync(applicationId, Subject, Role, ct)) return NotFound();
        await chat.ReadAsync(applicationId, Subject, request.ThroughId, ct);
        return Ok();
    }
}

public class SendMessageRequest
{
    public Guid ClientMessageId { get; set; }
    [Required, StringLength(2000, MinimumLength = 1)] public string Content { get; set; } = "";
}
public class ReadMessagesRequest
{
    [Range(1, long.MaxValue)] public long ThroughId { get; set; }
}
