using System.Text.Json;
using System.Text.Json.Nodes;
using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using webAI.Data;
using webAI.Models;

namespace webAI.Services;

public class ReviewCreateRequest
{
    public int JobId { get; set; }
    public bool RunInBackground { get; set; }
    public AiMatchingRequest Configuration { get; set; } = new();
    public List<int> ApplicationIds { get; set; } = [];
    public List<ExternalCvRow> ExternalRows { get; set; } = [];
}
public class CvReviewService(RecruitmentDbContext db, PrivateDocumentStore files, IAiMatchingService ai, ILogger<CvReviewService> logger)
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public async Task<CvReviewBatch> CreateAsync(int companyId, ReviewCreateRequest request, IFormFileCollection uploads)
    {
        var config=request.Configuration??throw new ArgumentException("Thiếu cấu hình đối chiếu.");
        var job=await db.Jobs.AsNoTracking().SingleOrDefaultAsync(j=>j.Id==request.JobId&&j.CompanyId==companyId)
            ??throw new ArgumentException("Chọn tin tuyển dụng thuộc công ty của bạn.");
        // The stored job is authoritative. Only method/weights come from the client.
        ApplyPostedJob(config, job);
        if(string.IsNullOrWhiteSpace(config.JobDescription)||config.JobDescription.Length>100000||config.JobTitle==null||config.JobTitle.Length>500||config.ModelType is not ("Hybrid" or "TF-IDF" or "Sentence-BERT")||config.RequiredSkills==null||config.NiceToHaveSkills==null||config.RequiredSkills.Count>100||config.NiceToHaveSkills.Count>100||config.RequiredSkills.Concat(config.NiceToHaveSkills).Any(s=>string.IsNullOrWhiteSpace(s)||s.Length>200)||config.JobExperienceYearsRequired is <0 or >100)throw new ArgumentException("JD, phương pháp hoặc yêu cầu kỹ năng không hợp lệ.");
        var w=config.Weights??throw new ArgumentException("Thiếu trọng số.");
        var weights=new[]{w.SemanticWeight,w.SkillWeight,w.ExperienceWeight};
        if(weights.Any(v=>!double.IsFinite(v)||v<0||v>1)||weights.Sum()<=0)throw new ArgumentException("Trọng số không hợp lệ.");
        request.ApplicationIds??=[];request.ExternalRows??=[];
        var ids=request.ApplicationIds.Distinct().ToArray();
        var count=ids.Length+request.ExternalRows.Count+uploads.Count;
        if(count is <1 or >50||uploads.Sum(f=>f.Length)>100*1024*1024)throw new ArgumentException("Chọn từ 1 đến 50 CV, tổng tệp tải lên tối đa 100 MiB.");
        foreach(var row in request.ExternalRows){if(row==null)throw new ArgumentException("Hồ sơ trống.");row.Validate();}
        var applications=await (from a in db.Applications join j in db.Jobs on a.JobId equals j.Id
            join c in db.Candidates on a.CandidateId equals c.Id join r in db.Resumes on a.ResumeId equals r.Id
            where ids.Contains(a.Id)&&j.CompanyId==companyId&&j.Id==job.Id
            select new{a.Id,c.FullName,c.Email,r.Name,r.StorageKey}).ToListAsync();
        if(applications.Count!=ids.Length)throw new ArgumentException("Chỉ chọn hồ sơ ứng tuyển vào đúng tin tuyển dụng đang xét.");
        config.CvText="";config.CvSkills=[];config.CvExperienceYears=null;config.CvId=0;
        var batch=new CvReviewBatch{CompanyId=companyId,Title=string.IsNullOrWhiteSpace(config.JobTitle)?"Đợt đối chiếu CV":config.JobTitle,Model=config.ModelType,ConfigurationJson=JsonSerializer.Serialize(config,Json)};
        var items=applications.Select(a=>new CvReviewItem{BatchId=batch.Id,Name=a.FullName,Email=a.Email,Source="Application",FileName=a.Name,StorageKey=a.StorageKey}).ToList();
        items.AddRange(request.ExternalRows.Select(r=>new CvReviewItem{BatchId=batch.Id,Name=r.Name,Email=r.Email,Source="ExcelOrText",CvText=r.CvText}));
        var createdKeys=new List<string>();
        try {
            foreach(var upload in uploads){
                var name=Path.GetFileName(upload.FileName);if(name.Length>500)throw new ArgumentException("Tên tệp quá dài.");
                string key;
                try { key=await files.SaveAsync(upload); }
                catch(ArgumentException ex) { throw new ArgumentException($"Tệp “{name}”: {ex.Message}",ex); }
                createdKeys.Add(key);items.Add(new CvReviewItem{BatchId=batch.Id,Name=name,Source="Upload",FileName=name,StorageKey=key});
            }
            db.CvReviewBatches.Add(batch);db.CvReviewItems.AddRange(items);await db.SaveChangesAsync();return batch;
        } catch {foreach(var key in createdKeys)await files.RemoveAsync(key);throw;}
    }

    // JD v1. Read only an explicit metadata line, never infer preferences from free prose.
    private static void ApplyPostedJob(AiMatchingRequest config, JobPosting job)
    {
        const string prefix = "Kỹ năng ưu tiên:";
        static IEnumerable<string> Skills(string text) =>
            text.Split([',', ';', '\n'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        var prose = new List<string>();
        var preferred = new List<string>();
        foreach (var line in job.Requirements.ReplaceLineEndings("\n").Split('\n'))
        {
            var clean = line.Trim();
            if (clean.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                preferred.AddRange(Skills(clean[prefix.Length..]));
            else
                prose.Add(line);
        }
        var requirements = string.Join("\n", prose).Trim();
        var experience = job.Experience.Trim();
        config.JobId = job.Id;
        config.JobTitle = job.Title.Trim();
        config.JobDescription = string.Join("\n\n", new[] {
            job.Description.ReplaceLineEndings("\n").Trim(),
            requirements.Length == 0 ? "" : "Yêu cầu ứng viên:\n" + requirements,
            experience.Length == 0 ? "" : "Kinh nghiệm: " + experience
        }.Where(s => s.Length > 0));
        config.RequiredSkills = Skills(job.Skills).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        config.NiceToHaveSkills = preferred.Except(config.RequiredSkills, StringComparer.OrdinalIgnoreCase).ToList();
        config.JobExperienceYearsRequired = MinimumYears(experience);
    }

    public static double? MinimumYears(string experience)
    {
        if(experience.Trim().Equals("Không yêu cầu",StringComparison.OrdinalIgnoreCase))return 0;
        var match=Regex.Match(experience,@"^\s*(?:từ\s+|ít nhất\s+)?(?<years>\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*\d+(?:[.,]\d+)?)?\s*năm(?:\s+kinh nghiệm)?\s*$",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
        return match.Success&&double.TryParse(match.Groups["years"].Value.Replace(',','.'),NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out var years)&&years<=100?years:null;
    }

    public static bool NeedsExperienceScore(JsonElement? result)
    {
        return result is { ValueKind: JsonValueKind.Object } aiResult
            && aiResult.TryGetProperty("model_used", out var model) && model.ValueKind == JsonValueKind.String && model.GetString() == "Hybrid"
            && aiResult.TryGetProperty("status", out var status) && status.ValueKind == JsonValueKind.String && status.GetString() == "incomplete"
            && aiResult.TryGetProperty("breakdown", out var breakdown) && breakdown.ValueKind == JsonValueKind.Object
            && breakdown.TryGetProperty("experience_score", out var score) && score.ValueKind == JsonValueKind.Null
            && aiResult.TryGetProperty("explanation", out var explanation) && explanation.ValueKind == JsonValueKind.Object
            && explanation.TryGetProperty("experience", out var experience) && experience.ValueKind == JsonValueKind.Object
            && experience.TryGetProperty("candidate_years", out var years) && years.ValueKind == JsonValueKind.Null
            && explanation.TryGetProperty("missing_components", out var missing) && missing.ValueKind == JsonValueKind.Array
            && missing.EnumerateArray().Any(component => component.ValueKind == JsonValueKind.String && component.GetString() == "experience");
    }

    public static bool CanReviewExperience(JsonElement? result)
    {
        if (NeedsExperienceScore(result))
            return true;

        return result is { ValueKind: JsonValueKind.Object } aiResult
            && aiResult.TryGetProperty("model_used", out var model) && model.ValueKind == JsonValueKind.String && model.GetString() == "Hybrid"
            && aiResult.TryGetProperty("breakdown", out var breakdown) && breakdown.ValueKind == JsonValueKind.Object
            && breakdown.TryGetProperty("experience_score", out var score) && score.ValueKind == JsonValueKind.Number
            && score.TryGetDouble(out var points) && double.IsFinite(points) && points is >= 0 and <= 100
            && aiResult.TryGetProperty("explanation", out var explanation) && explanation.ValueKind == JsonValueKind.Object
            && explanation.TryGetProperty("normalized_weights", out var weights) && weights.ValueKind == JsonValueKind.Object
            && weights.TryGetProperty("experience", out var weight) && weight.ValueKind == JsonValueKind.Number
            && weight.TryGetDouble(out var fraction) && fraction is > 0 and <= 1;
    }

    public static string? ExperienceExtractionStatus(JsonElement? result) =>
        result is { ValueKind: JsonValueKind.Object } aiResult
        && aiResult.TryGetProperty("explanation", out var explanation) && explanation.ValueKind == JsonValueKind.Object
        && explanation.TryGetProperty("experience", out var experience) && experience.ValueKind == JsonValueKind.Object
        && experience.TryGetProperty("status", out var status) && status.ValueKind == JsonValueKind.String
            ? status.GetString() : null;

    private static bool TryGetProvisionalExperienceTotal(
        AiMatchingRequest? configuration, JsonElement result, double? semantic, double? skills, out double? total)
    {
        total = null;
        if (configuration?.Weights is not { ExperienceWeight: > 0 } weights
            || !NeedsExperienceScore(result) || ExperienceExtractionStatus(result) is not ("unknown" or "conflicting"))
            return false;
        total = CombineReviewedExperience(weights, semantic, skills, 0);
        return true;
    }

    public async Task BackfillProvisionalExperienceAsync()
    {
        var lastId = 0;
        while (true)
        {
            var candidates = await (from item in db.CvReviewItems.AsNoTracking()
                join batch in db.CvReviewBatches.AsNoTracking() on item.BatchId equals batch.Id
                where item.Id > lastId && item.State == "Incomplete" && item.Score == null
                    && item.ExperienceScore == null && item.ResultJson != "" && batch.Model == "Hybrid"
                orderby item.Id
                select new { item.Id, item.ResultJson, item.SemanticScore, item.SkillScore, batch.ConfigurationJson })
                .Take(64).ToListAsync();
            if (candidates.Count == 0)
                return;

            foreach (var item in candidates)
            {
                double? total;
                try
                {
                    var configuration = JsonSerializer.Deserialize<AiMatchingRequest>(item.ConfigurationJson, Json);
                    var result = JsonSerializer.Deserialize<JsonElement>(item.ResultJson);
                    if (!TryGetProvisionalExperienceTotal(configuration, result, item.SemanticScore, item.SkillScore, out total))
                        continue;
                }
                catch (Exception ex) when (ex is JsonException or InvalidOperationException)
                {
                    logger.LogWarning(ex, "Cannot calculate provisional experience for saved review {ItemId}", item.Id);
                    continue;
                }

                await db.CvReviewItems.Where(i => i.Id == item.Id && i.State == "Incomplete"
                        && i.Score == null && i.ExperienceScore == null && i.ResultJson == item.ResultJson)
                    .ExecuteUpdateAsync(update => update.SetProperty(i => i.ExperienceScore, 0.0)
                        .SetProperty(i => i.Score, total)
                        .SetProperty(i => i.State, total.HasValue ? "Complete" : "Incomplete"));
            }
            lastId = candidates[^1].Id;
        }
    }

    public async Task<CvReviewItem?> SaveExperienceScoreAsync(
        Guid batchId, int itemId, int companyId, string reviewer, double score, CancellationToken ct,
        int? expectedReviewCount = null, double? confirmedYears = null, string? reviewerName = null)
    {
        if (!double.IsFinite(score) || score < 0 || score > 100)
            throw new ArgumentException("Nhập điểm kinh nghiệm từ 0 đến 100.");
        if (confirmedYears is double years && (!double.IsFinite(years) || years < 0 || years > 100))
            throw new ArgumentException("Nhập số năm kinh nghiệm từ 0 đến 100.");

        var batch = await db.CvReviewBatches.AsNoTracking()
            .SingleOrDefaultAsync(b => b.Id == batchId && b.CompanyId == companyId, ct);
        if (batch == null)
            return null;
        var item = await db.CvReviewItems.AsNoTracking()
            .SingleOrDefaultAsync(i => i.Id == itemId && i.BatchId == batchId, ct);
        if (item == null)
            return null;
        if (batch.Model != "Hybrid" || item.State is not ("Incomplete" or "Complete")
            || string.IsNullOrEmpty(item.ResultJson)
            || !CanReviewExperience(JsonSerializer.Deserialize<JsonElement>(item.ResultJson)))
            throw new InvalidOperationException("Chỉ có thể rà soát điểm kinh nghiệm cho hồ sơ Hybrid đã xét có sử dụng tiêu chí kinh nghiệm.");

        var weights = JsonSerializer.Deserialize<AiMatchingRequest>(batch.ConfigurationJson, Json)?.Weights;
        if (weights == null || weights.ExperienceWeight <= 0)
            throw new InvalidOperationException("Đợt này chưa có trọng số kinh nghiệm hợp lệ.");
        var combined = CombineReviewedExperience(weights, item.SemanticScore, item.SkillScore, score);
        var result = JsonNode.Parse(item.ResultJson)!.AsObject();
        // Older results stored one review. Preserve it when adding the first revision.
        var history = result["recruiter_experience_review_history"] as JsonArray ?? new JsonArray();
        if (history.Count == 0 && result["recruiter_experience_review"] is JsonObject priorReview)
            history.Add(priorReview.DeepClone());
        if ((expectedReviewCount ?? 0) != history.Count)
            throw new InvalidOperationException("Hồ sơ có lượt chấm mới. Hãy mở lại hồ sơ trước khi lưu.");

        var review = JsonSerializer.SerializeToNode(new
        {
            score,
            confirmedYears,
            overallScore = combined,
            reviewedAt = DateTimeOffset.UtcNow,
            reviewer,
            reviewerName
        }, Json)!;
        history.Add(review.DeepClone());
        if (history.Parent == null)
            result["recruiter_experience_review_history"] = history;
        result["recruiter_experience_review"] = review;
        var previous = item.ResultJson;
        var updated = result.ToJsonString(Json);
        var state = combined.HasValue ? "Complete" : "Incomplete";
        var changed = await db.CvReviewItems
            .Where(i => i.Id == itemId && i.BatchId == batchId && i.ResultJson == previous)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(i => i.ExperienceScore, score)
                .SetProperty(i => i.Score, combined)
                .SetProperty(i => i.State, state)
                .SetProperty(i => i.ResultJson, updated), ct);
        if (changed == 0)
            throw new InvalidOperationException("Kết quả đã thay đổi. Hãy mở lại hồ sơ trước khi lưu.");

        item.ExperienceScore = score;
        item.Score = combined;
        item.State = state;
        item.ResultJson = updated;
        return item;
    }

    public static double? CombineReviewedExperience(MatchWeights weights, double? semantic, double? skills, double experience)
    {
        var components = new[] { (weights.SemanticWeight, semantic), (weights.SkillWeight, skills), (weights.ExperienceWeight, (double?)experience) };
        var totalWeight = components.Sum(c => c.Item1);
        if (components.Any(c => !double.IsFinite(c.Item1) || c.Item1 < 0 || c.Item1 > 1) || totalWeight <= 0)
            throw new InvalidOperationException("Trọng số của đợt xét không hợp lệ.");
        if (components.Any(c => c.Item1 > 0 && c.Item2 == null))
            return null;
        return Math.Clamp(components.Sum(c => (c.Item1 / totalWeight) * (c.Item2 ?? 0)), 0, 100);
    }

    public async Task<CvReviewItem?> AnalyzeAsync(Guid batchId,int itemId,int companyId,CancellationToken ct)
    {
        var batch=await db.CvReviewBatches.SingleOrDefaultAsync(b=>b.Id==batchId&&b.CompanyId==companyId,ct);
        if(batch==null)return null;
        var item=await db.CvReviewItems.SingleOrDefaultAsync(i=>i.Id==itemId&&i.BatchId==batchId,ct);if(item==null)return null;
        if(item.State is "Complete" or "Incomplete")return item;
        var expiry=DateTimeOffset.UtcNow.AddMinutes(-5);
        var changed=await db.CvReviewItems.Where(i=>i.Id==itemId&&i.State!="Complete"&&i.State!="Incomplete"&&(i.State!="Running"||i.AnalyzedAt==null||i.AnalyzedAt<expiry))
            .ExecuteUpdateAsync(s=>s.SetProperty(i=>i.State,"Running").SetProperty(i=>i.AnalyzedAt,DateTimeOffset.UtcNow),ct);
        if(changed==0)throw new InvalidOperationException("Hồ sơ đang được xử lý; thử lại sau.");
        item.State="Running";item.Error="";
        try {
            var config=JsonSerializer.Deserialize<AiMatchingRequest>(batch.ConfigurationJson,Json)!;
            JsonElement result;
            if(!string.IsNullOrEmpty(item.StorageKey)){
                var bytes=await files.ReadAsync(item.StorageKey,ct)??throw new FileNotFoundException("Không tìm thấy nội dung CV trong database.");
                await using var stream=new MemoryStream(bytes);
                result=await ai.MatchFileAsync(stream,item.FileName,batch.ConfigurationJson,ct);
            }else{config.CvText=item.CvText;result=JsonSerializer.SerializeToElement(await ai.MatchAsync(config,ct),Json);}
            double? Score(JsonElement node,string name){if(!node.TryGetProperty(name,out var v)||v.ValueKind==JsonValueKind.Null)return null;if(!v.TryGetDouble(out var n)||!double.IsFinite(n)||n<0||n>100)throw new InvalidDataException("Invalid AI score");return n;}
            var status=result.TryGetProperty("status",out var state)?state.GetString():null;
            if(!result.TryGetProperty("success",out var success)||success.ValueKind!=JsonValueKind.True||result.GetProperty("model_used").GetString()!=batch.Model||status is not ("computed" or "incomplete"))throw new InvalidDataException("Invalid AI response");
            item.Score=Score(result,"overall_score");if((status=="computed")!=(item.Score!=null))throw new InvalidDataException("Contradictory AI response");
            var breakdown=result.GetProperty("breakdown");item.SemanticScore=Score(breakdown,"semantic_score");
            item.SkillScore=batch.Model=="Hybrid"?Score(breakdown,"skill_score"):null;item.ExperienceScore=batch.Model=="Hybrid"?Score(breakdown,"experience_score"):null;
            if (item.ExperienceScore == null && TryGetProvisionalExperienceTotal(config, result, item.SemanticScore, item.SkillScore, out var total))
            {
                item.ExperienceScore = 0;
                item.Score = total;
            }
            item.ResultJson=result.GetRawText();item.State=item.Score==null?"Incomplete":"Complete";
        }catch(Exception ex){logger.LogWarning(ex,"CV review failed for item {ItemId}",itemId);item.State="Error";item.ResultJson="";item.Score=null;item.SemanticScore=null;item.SkillScore=null;item.ExperienceScore=null;
            item.Error=ex is HttpRequestException?"Dịch vụ AI không sẵn sàng hoặc không đọc được CV. Có thể chạy lại.":ex is OperationCanceledException?"Yêu cầu đã dừng hoặc quá thời gian. Có thể chạy lại.":"Không phân tích được CV hoặc kết quả AI không hợp lệ. Kiểm tra tệp và thử lại.";}
        item.AnalyzedAt=DateTimeOffset.UtcNow;await db.SaveChangesAsync(CancellationToken.None);return item;
    }
}
