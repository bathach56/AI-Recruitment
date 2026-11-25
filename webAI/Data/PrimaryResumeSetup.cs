using Microsoft.EntityFrameworkCore;

namespace webAI.Data;

public static class PrimaryResumeSetup
{
    public static async Task InitializeAsync(RecruitmentDbContext db)
    {
        // Separate batches: SQL Server must see the new column before compiling the index.
        await db.Database.ExecuteSqlRawAsync("""
            IF COL_LENGTH('dbo.Resumes', 'IsPrimary') IS NULL
                ALTER TABLE dbo.Resumes ADD IsPrimary bit NOT NULL CONSTRAINT DF_Resumes_IsPrimary DEFAULT 0;
            """);
        await db.Database.ExecuteSqlRawAsync("""
            IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Resumes') AND name='UX_Resumes_Primary')
                CREATE UNIQUE INDEX UX_Resumes_Primary ON dbo.Resumes(CandidateId) WHERE IsPrimary=1;
            """);
    }
}
