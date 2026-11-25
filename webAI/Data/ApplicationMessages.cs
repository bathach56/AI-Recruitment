using Microsoft.EntityFrameworkCore;

namespace webAI.Data;

public class ApplicationMessage
{
    public long Id { get; set; }
    public int ApplicationId { get; set; }
    public string SenderSubject { get; set; } = "";
    public Guid ClientMessageId { get; set; }
    public string Content { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ReadAt { get; set; }
}

public static class ApplicationMessageSetup
{
    // This repository uses additive SQL upgrades rather than EF migrations.
    public static Task InitializeAsync(RecruitmentDbContext db) => db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.ApplicationMessages', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.ApplicationMessages (
                Id bigint IDENTITY NOT NULL PRIMARY KEY,
                ApplicationId int NOT NULL REFERENCES dbo.Applications(Id),
                SenderSubject nvarchar(450) NOT NULL,
                ClientMessageId uniqueidentifier NOT NULL,
                Content nvarchar(2000) NOT NULL,
                CreatedAt datetimeoffset NOT NULL,
                ReadAt datetimeoffset NULL);
            CREATE UNIQUE INDEX IX_ApplicationMessages_ApplicationId_SenderSubject_ClientMessageId
                ON dbo.ApplicationMessages(ApplicationId, SenderSubject, ClientMessageId);
            CREATE INDEX IX_ApplicationMessages_ApplicationId_Id ON dbo.ApplicationMessages(ApplicationId, Id);
        END;
        """);
}
