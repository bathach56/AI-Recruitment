using System.Net.Http.Json;
using System.Text.Json;

namespace webAI.Services;

public record InterviewAiStatus(bool Ready, string? Model, string? Message = null);
public record CareerJobSource(int Id, string Title, string Company, string Url);
public record InterviewTurn(string Role, string Content, Guid RequestId, IReadOnlyList<CareerJobSource>? Sources = null);

public interface IInterviewAiClient
{
    Task<InterviewAiStatus> StatusAsync(CancellationToken ct);
    Task<string> ParseAsync(byte[] bytes, string filename, CancellationToken ct);
    Task<string> ReplyAsync(string cvContext, string targetRole, string focus, string language, IReadOnlyList<InterviewTurn> turns, CancellationToken ct, string jobs = "");
}

public class InterviewAiClient(HttpClient client, IConfiguration configuration) : IInterviewAiClient
{
    private readonly HttpClient http = Configure(client, configuration);
    private static HttpClient Configure(HttpClient client, IConfiguration config)
    {
        client.BaseAddress = new Uri(config["AiService:BaseUrl"] ?? "http://127.0.0.1:8000");
        client.Timeout = TimeSpan.FromSeconds(90);
        return client;
    }
    public async Task<InterviewAiStatus> StatusAsync(CancellationToken ct)
    {
        try {
            using var response = await http.GetAsync("/api/ai/interview/status", ct);
            response.EnsureSuccessStatusCode();
            return await response.Content.ReadFromJsonAsync<InterviewAiStatus>(cancellationToken: ct) ?? new(false, null);
        } catch (HttpRequestException) { return new(false, null); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new(false, null); }
    }
    public async Task<string> ParseAsync(byte[] bytes, string filename, CancellationToken ct)
    {
        using var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent(bytes), "file", "cv" + Path.GetExtension(filename).ToLowerInvariant());
        using var response = await http.PostAsync("/api/ai/parse-cv", content, ct);
        response.EnsureSuccessStatusCode();
        var parsed = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken: ct);
        if (!parsed.TryGetProperty("raw_text", out var text) || string.IsNullOrWhiteSpace(text.GetString()))
            throw new ArgumentException("CV không có văn bản đọc được. PDF scan cần OCR và hiện chưa được hỗ trợ.");
        return text.GetString()!;
    }
    public async Task<string> ReplyAsync(string cvContext, string targetRole, string focus, string language, IReadOnlyList<InterviewTurn> turns, CancellationToken ct, string jobs = "")
    {
        using var response = await http.PostAsJsonAsync("/api/ai/interview/reply", new {
            cv_text = cvContext, target_role = targetRole, focus, language, jobs,
            messages = turns.Select(t => new { role = t.Role, content = t.Content })
        }, ct);
        response.EnsureSuccessStatusCode();
        var result = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken: ct);
        if (!result.TryGetProperty("reply", out var reply) || string.IsNullOrWhiteSpace(reply.GetString()) || reply.GetString()!.Length > 6000)
            throw new HttpRequestException("Invalid interview AI response");
        return reply.GetString()!;
    }
}
