using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Xml.Linq;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using webAI.Data;
using webAI.Models;
using webAI.Models.Entities;
using webAI.Services;

// Explicit additive local fixtures. Never invoked by web startup; no schema changes or deletes.
if (args.Length != 2 || args[0] is not ("--seed" or "--prepare-files"))
    throw new ArgumentException("Dùng --seed <repository-root> hoặc --prepare-files <repository-root>.");
var root = Path.GetFullPath(args[1]);
if (!File.Exists(Path.Combine(root, "AGENTS.md")) || !File.Exists(Path.Combine(root, "webAI", "webAI.csproj")))
    throw new ArgumentException("Không đúng thư mục dự án.");
var output = Path.Combine(root, "webAI", "App_Data", "functional-fixtures-v1");
Directory.CreateDirectory(output);
string[] texts = [
    "DỮ LIỆU GIẢ LẬP KIỂM THỬ\nNguyễn An - Backend .NET\nSkills: C#, ASP.NET Core, SQL Server, Git\nTotal experience: 4 years\nBuilt REST APIs with ASP.NET Core and SQL Server. Implemented authentication and unit tests.\nEducation: Bachelor of Software Engineering.",
    "DỮ LIỆU GIẢ LẬP KIỂM THỬ\nTrần Bình - Frontend\nSkills: JavaScript, HTML, CSS, Git\nTotal experience: 1 year\nBuilt responsive recruitment interfaces using JavaScript, HTML and CSS.\nEducation: Bachelor of Information Technology.",
    "DỮ LIỆU GIẢ LẬP KIỂM THỬ\nLê Chi - Chưa ghi kinh nghiệm\nSkills: Python, SQL, Git\nProjects: Cleaned CSV data using Python and SQL.\nEducation: Information Technology student. No employment dates provided."
];
for (var i = 0; i < texts.Length; i++) File.WriteAllBytes(Path.Combine(output, $"cv-{i + 1}.docx"), MakeDocx(texts[i]));
File.WriteAllText(Path.Combine(output, "sai-dinh-dang.txt"), "Tệp thử bị từ chối khi tải CV.");
File.WriteAllText(Path.Combine(output, "tep-hong.pdf"), "This is not a PDF.");
File.WriteAllBytes(Path.Combine(output, "tep-rong.docx"), []);
if (args[0] == "--prepare-files") { Console.WriteLine("Đã tạo tệp thử: " + output); return; }

var cs = Environment.GetEnvironmentVariable("ConnectionStrings__Recruitment")
    ?? "Server=(localdb)\\MSSQLLocalDB;Database=AIRecruitmentDb;Integrated Security=true;TrustServerCertificate=true";
await using var db = new RecruitmentDbContext(new DbContextOptionsBuilder<RecruitmentDbContext>().UseSqlServer(cs).Options);
var credentialsPath = Path.Combine(output, "accounts.json");
var json = new JsonSerializerOptions { WriteIndented = true };
var emails = new[] { "qa-company-a@recruitai.test", "qa-company-b@recruitai.test", "qa-company-pending@recruitai.test", "qa-candidate-a@recruitai.test", "qa-candidate-b@recruitai.test", "qa-candidate-c@recruitai.test", "qa-admin@recruitai.test" };
await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
if (await db.Users.AnyAsync(u => emails.Contains(u.Email))) {
    if (await db.Users.CountAsync(u => emails.Contains(u.Email)) != emails.Length || !File.Exists(credentialsPath))
        throw new InvalidOperationException("Có email QA trùng hoặc thiếu tệp mật khẩu. Dừng; không ghi đè tài khoản.");
    await tx.RollbackAsync();
    Console.WriteLine("Bộ tài khoản QA đã tồn tại. Không reset trạng thái bạn đã test. Xem: " + output); return;
}
var credentials = new List<object>();
var hasher = new PasswordHasher<User>();
var users = new List<User>();
for (var i = 0; i < emails.Length; i++) {
    var role = i < 3 ? "Recruiter" : i < 6 ? "Candidate" : "Admin";
    var password = "Qa!" + Convert.ToHexString(RandomNumberGenerator.GetBytes(10));
    var user = new User { Email = emails[i], RoleName = role };
    user.PasswordHash = hasher.HashPassword(user, password);
    if (hasher.VerifyHashedPassword(user, user.PasswordHash, password) == PasswordVerificationResult.Failed)
        throw new InvalidOperationException("Không xác minh được password hash.");
    db.Users.Add(user); users.Add(user); credentials.Add(new { Email = emails[i], Role = role, Password = password });
}
await db.SaveChangesAsync();
var companies = Enumerable.Range(0, 3).Select(i => new Company {
    OwnerSubject = users[i].UserId.ToString(), Name = "[QA] Công ty " + new[] { "A - Backend", "B - Frontend", "C - Chờ xác minh" }[i],
    Initials = "QA", Industry = "Công nghệ", VerificationStatus = i == 2 ? "Pending" : "Verified", IsDemo = false
}).ToArray();
var candidates = Enumerable.Range(0, 3).Select(i => new CandidateProfile {
    Subject = users[i + 3].UserId.ToString(), Email = emails[i + 3], FullName = new[] { "[QA] Nguyễn An", "[QA] Trần Bình", "[QA] Lê Chi" }[i],
    City = i == 1 ? "Hà Nội" : "Hồ Chí Minh", DesiredTitle = i == 1 ? "Frontend Developer" : "Backend Developer",
    Summary = "Hồ sơ giả lập để kiểm thử chức năng; không phải dữ liệu nghiên cứu."
}).ToArray();
db.Companies.AddRange(companies); db.Candidates.AddRange(candidates); await db.SaveChangesAsync();
var resumes = new List<Resume>();
for (var i = 0; i < 3; i++) {
    var bytes = File.ReadAllBytes(Path.Combine(output, $"cv-{i + 1}.docx"));
    var key = Guid.NewGuid().ToString("N") + ".docx";
    db.Documents.Add(new StoredDocument { StorageKey = key, Data = bytes, Sha256 = Convert.ToHexString(SHA256.HashData(bytes)) });
    var resume = new Resume { CandidateId = candidates[i].Id, Name = $"QA-CV-{i + 1}.docx", StorageKey = key,
        ContentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Size = bytes.Length, Content = texts[i] };
    db.Resumes.Add(resume); resumes.Add(resume);
}
var jobs = new List<JobPosting>();
string[] labels = ["Backend .NET - nhận hồ sơ", "Backend .NET - thử nộp mới", "Frontend JavaScript - công ty B", "Backend - bản nháp", "Backend - đã đóng", "Backend - hết hạn"];
for (var i = 0; i < labels.Length; i++) {
    var frontend = i == 2;
    var job = new JobPosting { CompanyId = companies[frontend ? 1 : 0].Id, Title = "[QA] " + labels[i], Category = "Công nghệ",
        City = frontend ? "Hà Nội" : "Hồ Chí Minh", WorkMode = frontend ? "Từ xa" : "Tại văn phòng",
        Skills = frontend ? "JavaScript, HTML, CSS" : "C#, ASP.NET Core, SQL Server", Experience = "2 năm", SalaryMin = 15000000, SalaryMax = 25000000,
        Description = "DỮ LIỆU GIẢ LẬP KIỂM THỬ. " + (frontend ? "Build responsive interfaces with JavaScript, HTML and CSS." : "Build backend REST APIs with C#, ASP.NET Core and SQL Server. Maintain authentication, tests and data access."),
        Requirements = "Có bằng chứng về kỹ năng và ít nhất 2 năm kinh nghiệm. AI hỗ trợ người tuyển dụng xem xét.", Benefits = "Phúc lợi giả lập phục vụ test.",
        Status = i == 3 ? "Draft" : i == 4 ? "Closed" : "Published", Deadline = DateTimeOffset.UtcNow.AddDays(i == 5 ? -1 : 60), IsDemo = false };
    db.Jobs.Add(job); jobs.Add(job);
}
await db.SaveChangesAsync();
var applications = new List<JobApplication>();
foreach (var pair in new[] { (0, 0, "Submitted"), (1, 0, "Reviewing"), (2, 0, "Submitted"), (1, 2, "Interview"), (0, 4, "Offered"), (2, 5, "Rejected") }) {
    var app = new JobApplication { CandidateId = candidates[pair.Item1].Id, ResumeId = resumes[pair.Item1].Id, JobId = jobs[pair.Item2].Id,
        Status = pair.Item3, CoverLetter = "[QA] Hồ sơ giả lập để test danh sách và cập nhật trạng thái." };
    db.Applications.Add(app); applications.Add(app);
}
db.SavedJobs.Add(new SavedJob { CandidateId = candidates[0].Id, JobId = jobs[2].Id });
await db.SaveChangesAsync();
foreach (var app in applications.Where(a => a.Status is "Offered" or "Rejected"))
    db.Notifications.Add(new RecruitmentNotification { RecipientSubject = candidates.Single(c => c.Id == app.CandidateId).Subject, ApplicationId = app.Id,
        Title = "[QA] Phản hồi mẫu", Content = "Thông báo giả lập phục vụ test. Không phải kết quả AI.", DeliveryStatus = "Sent" });
// Idle batches allow manual queue tests; no invented scores or inference results.
for (var i = 0; i < 2; i++) {
    var job = jobs[i == 0 ? 0 : 2];
    var config = new AiMatchingRequest { JobId = job.Id, JobTitle = job.Title, JobDescription = job.Description + "\n" + job.Requirements,
        RequiredSkills = job.Skills.Split(',').Select(s => s.Trim()).ToList(), JobExperienceYearsRequired = 2, ModelType = "Hybrid" };
    var batch = new CvReviewBatch { CompanyId = job.CompanyId, Title = "[QA] Đợt chờ chạy - " + (i == 0 ? "A" : "B"), Model = "Hybrid", ConfigurationJson = JsonSerializer.Serialize(config) };
    db.CvReviewBatches.Add(batch);
    foreach (var index in i == 0 ? new[] { 0, 1, 2 } : new[] { 1 })
        db.CvReviewItems.Add(new CvReviewItem { BatchId = batch.Id, Name = candidates[index].FullName, Email = candidates[index].Email,
            Source = "Upload", StorageKey = resumes[index].StorageKey, FileName = resumes[index].Name });
}
await db.SaveChangesAsync();
if (await db.Users.CountAsync(u => emails.Contains(u.Email)) != 7 || applications.Count != 6)
    throw new InvalidOperationException("Bộ dữ liệu không đủ số lượng.");
var manifest = new { Version = "functional-fixtures-v1", CreatedAt = DateTimeOffset.UtcNow,
    Companies = companies.Select(c => new { c.Id, c.Name, c.VerificationStatus }), Candidates = candidates.Select(c => new { c.Id, c.Email }),
    Jobs = jobs.Select(j => new { j.Id, j.Title, j.Status, j.Deadline }), Resumes = resumes.Select(r => new { r.Id, r.CandidateId, r.Name }),
    Applications = applications.Select(a => new { a.Id, a.CandidateId, a.JobId, a.Status }) };
// Persist credentials before committing, allowing recovery if the process stops after commit.
await File.WriteAllTextAsync(credentialsPath, JsonSerializer.Serialize(credentials, json));
await File.WriteAllTextAsync(Path.Combine(output, "manifest.json"), JsonSerializer.Serialize(manifest, json));
await tx.CommitAsync();
Console.WriteLine("Đã bổ sung: 7 tài khoản, 3 công ty, 3 CV, 6 tin, 6 hồ sơ ứng tuyển, 2 đợt chờ, 2 thông báo, 1 việc đã lưu.");
Console.WriteLine("Mật khẩu và ID dữ liệu: " + output);

static byte[] MakeDocx(string text) {
    using var stream = new MemoryStream();
    using (var zip = new ZipArchive(stream, ZipArchiveMode.Create, true)) {
        void Add(string path, string value) { using var writer = new StreamWriter(zip.CreateEntry(path).Open(), new UTF8Encoding(false)); writer.Write(value); }
        Add("[Content_Types].xml", "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>");
        Add("_rels/.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>");
        XNamespace w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        Add("word/document.xml", new XDocument(new XElement(w + "document", new XElement(w + "body", text.Split('\n').Select(line => new XElement(w + "p", new XElement(w + "r", new XElement(w + "t", line))))))).ToString());
    }
    return stream.ToArray();
}
