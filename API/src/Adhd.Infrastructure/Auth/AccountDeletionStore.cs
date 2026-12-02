using Adhd.Application.Auth;
using Adhd.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Adhd.Infrastructure.Auth;

// Hesabı ve ona ait bütün satırları tek işlemde siler. Yarıda kalırsa hiçbir şey silinmez.
public sealed class AccountDeletionStore(PlannerDbContext db, IMemoryCache cache) : IAccountDeletionStore
{
    // Sıra yabancı anahtarlara göre: önce bağlanan satır, sonra bağlandığı satır.
    // UserId taşıyan yeni bir tablo buraya eklenmeli; entegrasyon testi eksik tabloyu yakalar.
    public static IReadOnlyList<string> OwnedTables { get; } =
    [
        "mobile_push_deliveries", "mobile_push_routes", "notification_client_receipts", "push_deliveries", "push_subscriptions",
        "notification_intents", "reminder_work", "notification_preferences", "mobile_push_preferences", "mobile_push_devices",
        "job_effect_receipts", "outbox_messages", "custom_reminders", "user_notes", "note_categories",
        "daily_critical_tasks", "support_days", "focus_sessions", "focus_presets",
        "work_session_corrections", "work_session_segments", "work_sessions",
        "plan_revision_changes", "plan_revision_day_items", "plan_revision_items", "day_items",
        "recurrence_occurrences", "recurrence_definitions", "recurrence_templates",
        "task_schedules", "plan_revisions", "daily_plans", "scheduling_proposals",
        "task_events", "task_dependencies", "task_ordering_preferences", "task_tag_links", "matrix_items", "task_tags",
        "tasks", "task_projects", "task_pools", "task_categories",
        "matrix_states", "special_days", "idempotency_records", "client_error_reports", "user_preferences", "user_planning_states",
        "auth_session_cutoffs", "auth_sessions", "external_logins", "password_reset_requests"
    ];

    public async Task<DeletedAccount?> DeleteAsync(Guid userId, Guid sessionId, string passwordHash, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Diğer yazımlar ve arka plan işleri gibi önce planlama kilidi alınır; ters sıra kilitlenmeye yol açar.
        _ = await db.PlanningStates.FromSqlInterpolated($"SELECT * FROM user_planning_states WHERE \"UserId\" = {userId} FOR UPDATE").AsNoTracking().ToArrayAsync(ct);
        var user = await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE \"Id\" = {userId} FOR UPDATE").AsNoTracking().SingleOrDefaultAsync(ct);
        if (user is null || user.PasswordHash != passwordHash || !await db.AuthSessions.AnyAsync(x => x.Id == sessionId && x.UserId == userId && x.RevokedAt == null, ct)) return null;
        var sessions = await db.AuthSessions.Where(x => x.UserId == userId).Select(x => x.Id).ToArrayAsync(ct);
        // Rutin tanımı geçmişi değiştirilemez. Tetikleyici yalnız bu işlemde ve yalnız bu hesabın satırları için silmeye izin verir.
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT set_config('navortal.deleting_user', {userId.ToString()}, true)", ct);
        foreach (var table in OwnedTables)
        {
            if (table == "mobile_push_devices") await HandOverSharedDevices(userId, ct);
            // Güncel ve temel sürüm bağları planlarla sürümler arasında döngü kurar.
            if (table == "plan_revisions") await db.DailyPlans.Where(x => x.UserId == userId)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.CurrentRevisionId, (Guid?)null).SetProperty(x => x.BaselineRevisionId, (Guid?)null), ct);
#pragma warning disable EF1003 // Tablo adı yalnız yukarıdaki sabit listeden gelir; kullanıcı kimliği parametredir.
            await db.Database.ExecuteSqlRawAsync("DELETE FROM " + table + " WHERE \"UserId\" = {0}", [userId], ct);
#pragma warning restore EF1003
        }
        await db.Users.Where(x => x.Id == userId).ExecuteDeleteAsync(ct);
        await tx.CommitAsync(ct);
        foreach (var id in sessions) AuthSessionStore.Invalidate(cache, id);
        return new(user.ProfilePhotoId);
    }

    // Aynı telefonu daha önce başka bir hesap kullandıysa onun teslim geçmişi bu kurulum satırına bağlıdır.
    // Satır silinmez: token ve cihaz bilgisi temizlenip pasif olarak o hesaba devredilir.
    private Task<int> HandOverSharedDevices(Guid userId, CancellationToken ct) => db.Database.ExecuteSqlInterpolatedAsync($"""
        UPDATE mobile_push_devices d SET
            "UserId" = (SELECT x."UserId" FROM mobile_push_deliveries x WHERE x."InstallationId" = d."InstallationId" ORDER BY x."CreatedAt" DESC, x."Id" DESC LIMIT 1),
            "SessionId" = {Guid.Empty}, "Active" = FALSE, "ProtectedToken" = NULL, "TokenHash" = NULL, "RequestHash" = '',
            "Permission" = 'notDetermined', "RemindersChannelEnabled" = FALSE, "AppVersion" = '', "BuildNumber" = 0, "OsVersion" = '',
            "Version" = d."Version" + 1
        WHERE d."UserId" = {userId} AND EXISTS (SELECT 1 FROM mobile_push_deliveries x WHERE x."InstallationId" = d."InstallationId")
        """, ct);
}
