using Microsoft.EntityFrameworkCore;

namespace webAI.Data;

public class InterviewSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public int CandidateId { get; set; }
    // Source identifier only: the private snapshot remains usable after a CV is replaced/deleted.
    public int ResumeId { get; set; }
    public string ResumeName { get; set; } = "";
    public string TargetRole { get; set; } = "";
    public string Focus { get; set; } = "";
    public string Language { get; set; } = "vi";
    public string CvContext { get; set; } = "";
    public string TranscriptJson { get; set; } = "[]";
    public Guid? ActiveLeaseId { get; set; }
    public DateTimeOffset? BusyUntil { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public static class InterviewSessionSetup
{
    public static Task InitializeAsync(RecruitmentDbContext db) => db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.InterviewSessions', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.InterviewSessions (
                Id uniqueidentifier NOT NULL PRIMARY KEY,
                CandidateId int NOT NULL REFERENCES dbo.Candidates(Id),
                ResumeId int NOT NULL, ResumeName nvarchar(500) NOT NULL,
                TargetRole nvarchar(150) NOT NULL, Focus nvarchar(500) NOT NULL, Language nvarchar(2) NOT NULL,
                CvContext nvarchar(max) NOT NULL, TranscriptJson nvarchar(max) NOT NULL,
                ActiveLeaseId uniqueidentifier NULL, BusyUntil datetimeoffset NULL,
                CreatedAt datetimeoffset NOT NULL, UpdatedAt datetimeoffset NOT NULL);
            CREATE INDEX IX_InterviewSessions_CandidateId_UpdatedAt ON dbo.InterviewSessions(CandidateId, UpdatedAt);
        END;
        """);
}
