using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Adhd.Application.Auth;
using Adhd.Application.Collections;
using Adhd.Application.Focus;
using Adhd.Application.Jobs;
using Adhd.Application.Notifications;
using Adhd.Application.Recurrence;
using Adhd.Application.Work;
using Adhd.Domain.Notifications;
using Adhd.Domain.Recurrence;
using Adhd.Domain.Users;
using Adhd.Infrastructure.Auth;
using Adhd.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using static Adhd.IntegrationTests.ManualPlanningTests;

namespace Adhd.IntegrationTests;

public sealed class AccountDeletionTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private const string Path = "/api/auth/delete-account";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() } };
    private static HttpClient Browser(PlannerFactory app) => app.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
    private static async Task<UserSummary> Register(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/auth/session/register", new { email = $"{Guid.NewGuid():N}@example.test", password = "123456" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<UserSummary>())!;
    }
    private static HttpRequestMessage Delete(Guid owner, string password = "123456", bool csrf = true, string origin = "http://localhost")
    {
        var request = new HttpRequestMessage(HttpMethod.Post, Path) { Content = JsonContent.Create(new { expectedUserId = owner, password }) };
        request.Headers.Add("Origin", origin);
        if (csrf) request.Headers.Add("X-ADHD-CSRF", "1");
        return request;
    }
    private static async Task<string?> Code(HttpResponseMessage response)
    {
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return body.RootElement.GetProperty("code").GetString();
    }

    // Bir kullanıcının her tablodaki satırlarının içerik özeti. Boş tablo "0:" döner.
    private static async Task<Dictionary<string, string>> Snapshot(string connectionString, Guid user)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync();
        var result = new Dictionary<string, string>();
        foreach (var table in AccountDeletionStore.OwnedTables.Append("users"))
        {
            var column = table == "users" ? "Id" : "UserId";
            await using var command = new NpgsqlCommand($"SELECT count(*) || ':' || coalesce(md5(string_agg(row_to_json(t)::text, ',' ORDER BY row_to_json(t)::text)), '') FROM {table} t WHERE \"{column}\" = @user", connection);
            command.Parameters.AddWithValue("user", user);
            result[table] = (string)(await command.ExecuteScalarAsync())!;
        }
        return result;
    }

    [Fact]
    public async Task EveryTableWithAnOwnerColumnIsCoveredByDeletion()
    {
        await using var connection = new NpgsqlConnection(fixture.ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand("SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'UserId'", connection);
        var tables = new List<string>();
        await using (var reader = await command.ExecuteReaderAsync())
            while (await reader.ReadAsync()) tables.Add(reader.GetString(0));
        Assert.Equal(tables.Order(StringComparer.Ordinal), AccountDeletionStore.OwnedTables.Order(StringComparer.Ordinal));
        // Kullanıcıya UserId dışında bir sütunla bağlanan tablo eklenirse silme listesi onu göremez.
        await using var references = new NpgsqlCommand("""
            SELECT DISTINCT c.conrelid::regclass::text FROM pg_constraint c
            WHERE c.contype = 'f' AND c.confrelid = 'users'::regclass
              AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey) AND a.attname = 'UserId')
            """, connection);
        Assert.Null(await references.ExecuteScalarAsync());
    }

    [Fact]
    public async Task WrongPasswordDeletesNothingAndKeepsTheSession()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var browser = Browser(app); var owner = await Register(browser);
        await browser.SendAsync(Post("/api/tasks", new { title = "Kalmalı" }));
        var before = await Snapshot(fixture.ConnectionString, owner.Id);
        foreach (var password in new[] { "wrong!", "", " 123456", "123456 " })
        {
            var response = await browser.SendAsync(Delete(owner.Id, password));
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Equal("current_password_invalid", await Code(response));
            Assert.False(response.Headers.Contains("Set-Cookie"));
        }
        Assert.Equal(before, await Snapshot(fixture.ConnectionString, owner.Id));
        Assert.Equal(HttpStatusCode.OK, (await browser.GetAsync("/api/auth/me")).StatusCode);
    }

    [Fact]
    public async Task MissingPasswordFieldIsRejected()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var browser = Browser(app); var owner = await Register(browser);
        var request = Delete(owner.Id);
        request.Content = new StringContent($"{{\"expectedUserId\":\"{owner.Id}\",\"password\":null}}", System.Text.Encoding.UTF8, "application/json");
        var response = await browser.SendAsync(request);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("validation_failed", await Code(response));
        Assert.Equal(HttpStatusCode.OK, (await browser.GetAsync("/api/auth/me")).StatusCode);
    }

    [Fact]
    public async Task RequiresAuthenticationCsrfSameOriginAndMatchingExpectedAccount()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.CreateClient().SendAsync(Delete(Guid.NewGuid()))).StatusCode);
        var browser = Browser(app); var owner = await Register(browser);
        var stranger = Browser(app); var strangerUser = await Register(stranger);
        Assert.Equal(HttpStatusCode.Forbidden, (await browser.SendAsync(Delete(owner.Id, csrf: false))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await browser.SendAsync(Delete(owner.Id, origin: "https://evil.example.test"))).StatusCode);
        var other = await browser.SendAsync(Delete(strangerUser.Id));
        Assert.Equal(HttpStatusCode.Conflict, other.StatusCode);
        Assert.Equal("account_changed", await Code(other));
        Assert.Equal(HttpStatusCode.OK, (await browser.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await stranger.GetAsync("/api/auth/me")).StatusCode);
    }

    [Fact]
    public async Task PasswordlessAccountMustCreateAPasswordFirst()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var browser = Browser(app); var owner = await Register(browser);
        await using (var db = fixture.CreateContext())
            await db.Users.Where(x => x.Id == owner.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.PasswordHash, (string?)null));
        foreach (var password in new[] { "", "123456" })
        {
            var response = await browser.SendAsync(Delete(owner.Id, password));
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
            Assert.Equal("password_required", await Code(response));
        }
        await using var after = fixture.CreateContext();
        Assert.True(await after.Users.AnyAsync(x => x.Id == owner.Id));
    }

    [Fact]
    public async Task AttemptsShareTheAuthenticationRateLimit()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString, s => s.PostConfigure<Adhd.Api.Auth.AuthRegistration.AuthRateLimitSettings>(o => o.PermitLimit = 3));
        var browser = Browser(app); var owner = await Register(browser);
        Assert.Equal(HttpStatusCode.BadRequest, (await browser.SendAsync(Delete(owner.Id, "wrong!"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await browser.SendAsync(Delete(owner.Id, "wrong!"))).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await browser.SendAsync(Delete(owner.Id))).StatusCode);
        await using var db = fixture.CreateContext();
        Assert.True(await db.Users.AnyAsync(x => x.Id == owner.Id));
    }

    [Fact]
    public async Task DeletionEndsEveryTokenAndFreesTheEmail()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var browser = Browser(app); var owner = await Register(browser);
        var second = Browser(app);
        await second.PostAsJsonAsync("/api/auth/session/login", new { email = owner.Email, password = "123456" });
        var login = await app.CreateClient().PostAsJsonAsync("/api/auth/login", new { email = owner.Email, password = "123456" });
        var bearer = app.CreateClient(); bearer.DefaultRequestHeaders.Authorization = new("Bearer", (await login.Content.ReadFromJsonAsync<AuthResponse>())!.AccessToken);
        foreach (var client in new[] { second, bearer }) Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode); // oturum önbelleği dolsun

        var deleted = await browser.SendAsync(Delete(owner.Id));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        var cookie = deleted.Headers.GetValues("Set-Cookie").Single();
        Assert.Contains("expires=Thu, 01 Jan 1970", cookie, StringComparison.OrdinalIgnoreCase);

        foreach (var client in new[] { browser, second, bearer })
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/tasks")).StatusCode);
        }
        Assert.Equal(HttpStatusCode.Unauthorized, (await bearer.SendAsync(Delete(owner.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.CreateClient().PostAsJsonAsync("/api/auth/session/login", new { email = owner.Email, password = "123456" })).StatusCode);
        var again = await app.CreateClient().PostAsJsonAsync("/api/auth/session/register", new { email = owner.Email, password = "123456" });
        Assert.Equal(HttpStatusCode.Created, again.StatusCode);
        Assert.NotEqual(owner.Id, (await again.Content.ReadFromJsonAsync<UserSummary>())!.Id);
    }

    [Fact]
    public async Task APasswordVerifiedBeforeAChangeCannotDeleteTheAccount()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var browser = Browser(app); var owner = await Register(browser);
        string hash; Guid sid;
        await using (var db = fixture.CreateContext())
        {
            hash = (await db.Users.SingleAsync(x => x.Id == owner.Id)).PasswordHash!;
            sid = await db.AuthSessions.Where(x => x.UserId == owner.Id).Select(x => x.Id).SingleAsync();
        }
        await using var scope = app.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<IAccountDeletionStore>();
        Assert.Null(await store.DeleteAsync(owner.Id, sid, "stale-hash", default));
        Assert.Null(await store.DeleteAsync(owner.Id, Guid.CreateVersion7(), hash, default));
        await using (var db = fixture.CreateContext())
            await db.AuthSessions.Where(x => x.Id == sid).ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, app.Clock.Now));
        Assert.Null(await store.DeleteAsync(owner.Id, sid, hash, default));
        await using var after = fixture.CreateContext();
        Assert.True(await after.Users.AnyAsync(x => x.Id == owner.Id));
    }

    [Fact]
    public async Task WritesAndSecondDeletionRacingTheDeletionLeaveNothingBehind()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var user = await TaskScenario.User(app);
        var email = (await user.Client.GetFromJsonAsync<UserSummary>("/api/auth/me"))!.Email;
        var tasks = Enumerable.Range(0, 8).Select(i => user.Client.PostAsJsonAsync("/api/tasks", new { title = $"Yarış {i}" })).ToArray();
        var deletions = Enumerable.Range(0, 2).Select(_ => user.Client.PostAsJsonAsync(Path, new { expectedUserId = user.UserId, password = "123456" })).ToArray();
        var login = app.CreateClient().PostAsJsonAsync("/api/auth/login", new { email, password = "123456" });
        var results = await Task.WhenAll(deletions);
        await Task.WhenAll(tasks.Append(login));
        // İkinci istek ilk silme bittikten sonra da gelebilir; yalnız biri başarır.
        Assert.Single(results, x => x.StatusCode == HttpStatusCode.NoContent);
        Assert.All(results.Where(x => x.StatusCode != HttpStatusCode.NoContent), x => Assert.Contains(x.StatusCode, new[] { HttpStatusCode.Unauthorized, HttpStatusCode.Conflict }));
        Assert.All(await Snapshot(fixture.ConnectionString, user.UserId), x => Assert.True(x.Value == "0:", x.Key));
    }

    [Fact]
    public async Task ProfilePhotoIsRemovedFromTheProviderAndAProviderFailureDoesNotRestoreTheAccount()
    {
        foreach (var fail in new[] { false, true })
        {
            var photos = new FakePhotos { Fail = fail };
            await using var app = new PlannerFactory(fixture.ConnectionString, s => { s.RemoveAll<IProfilePhotos>(); s.AddSingleton<IProfilePhotos>(photos); });
            var browser = Browser(app); var owner = await Register(browser); var photo = Guid.NewGuid();
            await using (var db = fixture.CreateContext())
                await db.Users.Where(x => x.Id == owner.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.ProfilePhotoId, photo));
            Assert.Equal(HttpStatusCode.BadRequest, (await browser.SendAsync(Delete(owner.Id, "wrong!"))).StatusCode);
            Assert.Empty(photos.Deleted);
            Assert.Equal(HttpStatusCode.NoContent, (await browser.SendAsync(Delete(owner.Id))).StatusCode);
            Assert.Equal((owner.Id, photo), Assert.Single(photos.Deleted));
            await using var after = fixture.CreateContext();
            Assert.False(await after.Users.AnyAsync(x => x.Id == owner.Id));
        }
    }

    [Fact]
    public async Task RoutineHistoryStaysImmutableOutsideItsOwnersDeletion()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var user = await TaskScenario.User(app);
        var response = await Keyed(user.Client, HttpMethod.Post, "/api/recurrence-templates", new RecurrenceCreate(new(DateOnly.FromDateTime(app.Clock.Now.UtcDateTime)), new("Rutin")));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        await using var db = fixture.CreateContext();
        async Task Refused(string? deleting, FormattableString statement)
        {
            await using var tx = await db.Database.BeginTransactionAsync();
            if (deleting is not null) await db.Database.ExecuteSqlInterpolatedAsync($"SELECT set_config('navortal.deleting_user', {deleting}, true)");
            var error = await Assert.ThrowsAsync<PostgresException>(() => db.Database.ExecuteSqlInterpolatedAsync(statement));
            Assert.Contains("immutable", error.MessageText);
        }
        await Refused(null, $"DELETE FROM recurrence_definitions WHERE \"UserId\" = {user.UserId}");
        await Refused(Guid.NewGuid().ToString(), $"DELETE FROM recurrence_definitions WHERE \"UserId\" = {user.UserId}");
        await Refused(user.UserId.ToString(), $"UPDATE recurrence_definitions SET \"Number\" = \"Number\" WHERE \"UserId\" = {user.UserId}");
    }

    [Fact]
    public async Task DeletesEveryRowOfTheAccountAndLeavesAnotherAccountUntouched()
    {
        await using var s = await JobScenario.Create(services =>
        {
            services.RemoveAll<Adhd.Application.Notifications.IFcmTransport>(); services.RemoveAll<Adhd.Application.Notifications.IPushTransport>();
            services.AddSingleton<Adhd.Application.Notifications.IFcmTransport, AcceptingFcm>();
            services.AddSingleton<Adhd.Application.Notifications.IPushTransport, AcceptingWeb>();
        });
        var owner = s.User; var stranger = await TaskScenario.User(s.App);
        var connection = s.Database.ConnectionString;
        var sharedPhone = Guid.NewGuid();
        // Telefonu önce diğer hesap kullanır, sonra silinecek hesap devralır.
        await Populate(s, stranger, sharedPhone, 0);
        await Populate(s, owner, sharedPhone, 1);

        var mine = await Snapshot(connection, owner.UserId);
        Assert.Empty(mine.Where(x => x.Value.StartsWith("0:", StringComparison.Ordinal)).Select(x => x.Key));
        var theirs = await Snapshot(connection, stranger.UserId);
        Assert.Empty(theirs.Where(x => x.Value.StartsWith("0:", StringComparison.Ordinal) && x.Key != "mobile_push_devices").Select(x => x.Key));
        await using (var db = s.Context())
            Assert.True(await db.MobilePushDeliveries.AnyAsync(x => x.UserId == stranger.UserId && x.InstallationId == sharedPhone));

        var request = Delete(owner.UserId); request.Headers.Remove("Origin");
        var response = await owner.Client.SendAsync(request);
        Assert.True(response.StatusCode == HttpStatusCode.NoContent, await response.Content.ReadAsStringAsync());

        Assert.All(await Snapshot(connection, owner.UserId), x => Assert.True(x.Value == "0:", x.Key));
        var after = await Snapshot(connection, stranger.UserId);
        Assert.All(theirs.Where(x => x.Key != "mobile_push_devices"), x => Assert.True(x.Value == after[x.Key], x.Key));
        // Ortak telefon satırı yalnız teslim geçmişi için kalır; silinen hesaba ait token ve cihaz bilgisi taşımaz.
        await using (var db = s.Context())
        {
            var phone = await db.MobilePushDevices.SingleAsync(x => x.InstallationId == sharedPhone);
            Assert.Equal(stranger.UserId, phone.UserId);
            Assert.False(phone.Active); Assert.Null(phone.ProtectedToken); Assert.Null(phone.TokenHash);
            Assert.Equal(Guid.Empty, phone.SessionId);
            Assert.Equal(("", "", "", 0L), (phone.AppVersion, phone.OsVersion, phone.RequestHash, phone.BuildNumber));
        }
        // Arka plan işleri silinen hesaptan sonra da diğer hesap için çalışır.
        s.App.Clock.Now = s.App.Clock.Now.AddDays(1);
        await s.Pump(); await s.Reminders();
        Assert.Equal(HttpStatusCode.OK, (await stranger.Client.GetAsync("/api/tasks")).StatusCode);
        Assert.All(await Snapshot(connection, owner.UserId), x => Assert.True(x.Value == "0:", x.Key));
    }

    private static HttpRequestMessage Post(string path, object body)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body) };
        request.Headers.Add("Origin", "http://localhost"); request.Headers.Add("X-ADHD-CSRF", "1");
        return request;
    }

    private static async Task<T> Ok<T>(Task<HttpResponseMessage> pending)
    {
        var response = await pending;
        Assert.True(response.IsSuccessStatusCode, $"{response.RequestMessage!.Method} {response.RequestMessage.RequestUri} {(int)response.StatusCode} {await response.Content.ReadAsStringAsync()}");
        return await TaskScenario.Read<T>(response);
    }
    private static Task<JsonElement> Ok(Task<HttpResponseMessage> pending) => Ok<JsonElement>(pending);
    // Gövdesiz yanıt dönen uçlar.
    private static async Task Succeeds(Task<HttpResponseMessage> pending)
    {
        var response = await pending;
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
    }
    private static Task<HttpResponseMessage> Keyed(HttpClient client, HttpMethod method, string path, object body)
    {
        var request = new HttpRequestMessage(method, path) { Content = JsonContent.Create(body, options: Json) };
        request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString("N"));
        return client.SendAsync(request);
    }

    // Uygulamanın gerçek uçlarıyla her tabloda en az bir satır üretir.
    private static async Task Populate(JobScenario s, TaskScenario user, Guid phone, long binding)
    {
        // Zamanlama yardımcıları sabit güne bağlı; iki hesap aynı sabahı yaşar.
        var client = user.Client; var start = s.App.Clock.Now = JobScenario.Morning; var today = new DateOnly(2026, 10, 15);
        await SchedulingHttpTests.Configure(user, end: 900);

        // Görevler, ilişkiler, sınıflandırma, matris
        var root = await user.Root("Kök"); var a = await user.Child(root.Id, "A"); await user.Define(a.Id, true, 3600);
        var b = await user.Root("B"); await user.Define(b.Id, true, 1800);
        await Ok(client.PostAsJsonAsync($"/api/tasks/{b.Id}/dependencies", new { version = (await user.Get(b.Id)).Version, predecessorTaskId = a.Id }));
        var c = await user.Root("C"); await user.Define(c.Id, true, 900);
        await Ok(client.PostAsJsonAsync($"/api/tasks/{c.Id}/ordering", new { version = (await user.Get(c.Id)).Version, beforeTaskId = b.Id }));
        async Task<Guid> Named(string kind) => (await Ok<NamedResourceView>(client.PostAsJsonAsync($"/api/{kind}", new { name = kind }))).Id;
        var project = await Named("projects"); var pool = await Named("pools"); var category = await Named("categories"); var tag = await Named("tags");
        var classification = await Ok(client.GetAsync($"/api/tasks/{root.Id}/classification"));
        await Ok(client.PutAsJsonAsync($"/api/tasks/{root.Id}/classification", new
        {
            version = classification.GetProperty("version").GetInt64(),
            expectedPlanningVersion = classification.GetProperty("planningVersion").GetInt64(),
            projectId = project,
            poolId = pool,
            categoryId = category,
            tagIds = new[] { tag }
        }));
        var matrix = await Ok(client.GetAsync("/api/matrix"));
        await Ok(client.PostAsJsonAsync($"/api/matrix/items/{c.Id}", new { version = matrix.GetProperty("version").GetInt64(), quadrant = "Do" }));

        // Plan, öneri, gün öğesi, çalışma, düzeltme, odak
        await ManualPlanningTests.Create(user, c.Id, start.AddHours(3), start.AddHours(3.25));
        var proposal = await SchedulingHttpTests.Preview(user, a.Id);
        Assert.True((await SchedulingHttpTests.Apply(user, proposal.ProposalId)).IsSuccessStatusCode);
        await Ok(client.PostAsJsonAsync($"/api/daily-plans/{today:yyyy-MM-dd}/items", new { taskId = b.Id }));
        var preset = await Ok(client.PostAsJsonAsync("/api/focus-presets", new { name = "Ayar", settings = new { workSeconds = 1500, shortBreakSeconds = 300 } }));
        Assert.NotEqual(Guid.Empty, preset.GetProperty("id").GetGuid());
        var plan = await ManualPlanningTests.Day(user, today);
        var items = await Ok<Adhd.Application.Planning.RevisionItemPage>(client.GetAsync($"/api/plan-revisions/{plan.CurrentRevisionId}/items"));
        var block = items.Items.First(x => x.Schedule.TaskId == a.Id);
        var work = await Ok<WorkView>(Keyed(client, HttpMethod.Post, "/api/work-sessions/start", new { taskId = a.Id, scheduleId = block.Schedule.Id, scheduleVersion = block.Schedule.Version }));
        var focus = await Ok<FocusView>(Keyed(client, HttpMethod.Post, "/api/focus-sessions", new { workSessionId = work.Id, workSessionVersion = work.Version, settings = new { workSeconds = 600, shortBreakSeconds = 60 } }));
        await Ok(client.PostAsJsonAsync("/api/notes", new { kind = "NextStep", text = "Sonraki adım", taskId = a.Id, workSessionId = work.Id }));
        s.App.Clock.Now = start.AddMinutes(15);
        focus = await Ok<FocusView>(client.GetAsync($"/api/focus-sessions/{focus.Id}"));
        await s.Pump();
        focus = await Ok<FocusView>(Keyed(client, HttpMethod.Post, $"/api/focus-sessions/{focus.Id}/finish", new { version = focus.Version, workSessionVersion = focus.WorkSessionVersion }));
        s.App.Clock.Now = start.AddMinutes(40);
        var manual = await Ok<WorkView>(Keyed(client, HttpMethod.Post, "/api/work-sessions/manual", new { taskId = b.Id, startedAt = start.AddMinutes(-60), endedAt = start.AddMinutes(-30), reason = "Elle" }));
        var segment = (await Ok<SegmentPage>(client.GetAsync($"/api/work-sessions/{manual.Id}/segments"))).Items.Single();
        await Ok(client.PostAsJsonAsync($"/api/work-sessions/{manual.Id}/segments/{segment.Id}/corrections", new { version = manual.Version, segmentVersion = segment.Version, startedAt = start.AddMinutes(-60), endedAt = start.AddMinutes(-40), isVoided = false, reason = "Düzeltme" }));

        // Rutin, destek günü, özel gün
        var routine = (await Ok<RecurrenceEffect>(Keyed(client, HttpMethod.Post, "/api/recurrence-templates", new RecurrenceCreate(new(today), new("Rutin", EstimatedSeconds: 600))))).Template;
        await Ok(Keyed(client, HttpMethod.Post, $"/api/recurrence-templates/{routine.Id}/materialize", new MaterializeRecurrence(routine.Version, today, today.AddDays(1))));
        var day = await Ok<Adhd.Application.Support.SupportDayView>(client.GetAsync($"/api/support/days/{today:yyyy-MM-dd}"));
        await Ok(client.PutAsJsonAsync($"/api/support/days/{today:yyyy-MM-dd}", new { version = day.Version, availableEnergy = "Low", criticalTaskIds = new[] { c.Id } }));
        await Ok(Keyed(client, HttpMethod.Post, "/api/special-days", new { title = "Doğum günü", kind = "Birthday", month = 12, day = 1, recurrence = "Yearly", nonWorking = false, reminder = "SameDay" }));

        // Bildirimler: web aboneliği, mobil cihaz, hatırlatma, teslim ve makbuz
        await Ok(client.PutAsJsonAsync("/api/notifications/preferences", new UpdateNotificationPreferences(0, new(PushEnabled: true))));
        await Ok(client.PostAsJsonAsync("/api/notifications/subscriptions", NotificationTests.Subscription($"https://push.example.test/{user.UserId:N}")));
        using var browser = s.App.CreateClient();
        browser.DefaultRequestHeaders.Add("Cookie", "adhd_session=" + client.DefaultRequestHeaders.Authorization!.Parameter);
        browser.DefaultRequestHeaders.Add("Origin", "http://localhost"); browser.DefaultRequestHeaders.Add("X-ADHD-CSRF", "1");
        await Ok(Keyed(browser, HttpMethod.Put, "/api/mobile/push/preferences", new UpdateMobilePushPreferences(user.UserId, 0, true)));
        var device = await Ok<MobilePushDeviceView>(Keyed(browser, HttpMethod.Put, $"/api/mobile/push/devices/{phone}", new RegisterMobilePushDevice
        { ExpectedUserId = user.UserId, FcmToken = $"synthetic-{phone:N}", ClientSequence = binding + 1, BindingVersion = binding, AppVersion = "1.0", BuildNumber = 1, OsVersion = "12", Permission = "granted", RemindersChannelEnabled = true }));
        var due = s.App.Clock.Now.AddSeconds(30);
        await Ok(Keyed(client, HttpMethod.Post, "/api/notifications/reminders", new { title = "Hatırlat", dueAt = due }));
        s.App.Clock.Now = due; await s.Pump(); await s.Reminders(); await s.Pump();

        await using (var db = s.Context())
        {
            var intent = await db.NotificationIntents.Where(x => x.UserId == user.UserId).OrderBy(x => x.CreatedAt).FirstAsync();
            if (!await db.MobilePushRoutes.AnyAsync(x => x.UserId == user.UserId))
                db.MobilePushRoutes.Add(new() { UserId = user.UserId, NotificationId = intent.Id, SnoozeCount = 0, Channel = "Mobile" });
            await db.SaveChangesAsync();
            var route = await db.MobilePushRoutes.Where(x => x.UserId == user.UserId).FirstAsync();
            if (!await db.MobilePushDeliveries.AnyAsync(x => x.UserId == user.UserId && x.InstallationId == phone))
                db.MobilePushDeliveries.Add(new() { Id = Guid.CreateVersion7(), UserId = user.UserId, NotificationId = route.NotificationId, SnoozeCount = route.SnoozeCount, Attempt = 2, InstallationId = phone, BindingVersion = device.BindingVersion, State = MobilePushDeliveryState.Accepted, CreatedAt = s.App.Clock.Now, ExpiresAt = s.App.Clock.Now.AddHours(1) });
            var subscription = await db.PushSubscriptions.SingleAsync(x => x.UserId == user.UserId);
            if (!await db.PushDeliveries.AnyAsync(x => x.UserId == user.UserId))
                db.PushDeliveries.Add(new() { Id = Guid.CreateVersion7(), UserId = user.UserId, NotificationId = intent.Id, SubscriptionId = subscription.Id, CreatedAt = s.App.Clock.Now });
            if (!await db.NotificationClientReceipts.AnyAsync(x => x.UserId == user.UserId))
            {
                await db.SaveChangesAsync();
                await Succeeds(Keyed(client, HttpMethod.Post, $"/api/notifications/{intent.Id}/delivery-receipts", new RecordNotificationReceipt(user.UserId, intent.SnoozeCount, NotificationReceiptStage.Displayed)));
            }
            // Dış sağlayıcı veya e-posta gerektiren kayıtlar
            db.ExternalLogins.Add(new ExternalLogin { Id = Guid.CreateVersion7(), UserId = user.UserId, Subject = $"subject-{user.UserId:N}" });
            db.PasswordResets.Add(new PasswordResetRequest { Id = Guid.CreateVersion7(), UserId = user.UserId, TokenHash = PasswordResetService.Hash(Guid.NewGuid().ToString("N")), CreatedAt = s.App.Clock.Now, ExpiresAt = s.App.Clock.Now.AddMinutes(30) });
            db.AuthSessionCutoffs.Add(new AuthSessionCutoff { UserId = user.UserId, ValidAfter = start.AddDays(-30) });
            await db.SaveChangesAsync();
        }
        var error = await client.PostAsJsonAsync("/api/client-errors", new { message = "Hata", kind = "Error", route = "/", buildId = "test", browserFamily = "Other", occurredAt = s.App.Clock.Now });
        Assert.True(error.IsSuccessStatusCode, $"{(int)error.StatusCode} {await error.Content.ReadAsStringAsync()}");
    }

    private sealed class FakePhotos : IProfilePhotos
    {
        public bool Fail { get; init; }
        public List<(Guid, Guid)> Deleted { get; } = [];
        public bool Enabled => true;
        public Task<ProfilePhoto> UploadAsync(Guid user, Guid photo, byte[] bytes, string mediaType, CancellationToken ct) => throw new NotSupportedException();
        public Task<byte[]> ReadAsync(Guid user, Guid photo, long cloudVersion, CancellationToken ct) => throw new NotSupportedException();
        public Task DeleteAsync(Guid user, Guid photo, CancellationToken ct)
        {
            Deleted.Add((user, photo));
            return Fail ? throw new InvalidOperationException("provider_down") : Task.CompletedTask;
        }
    }
    private sealed class AcceptingFcm : Adhd.Application.Notifications.IFcmTransport
    {
        public bool Available => true;
        public Task<Adhd.Application.Notifications.FcmSendResult> SendAsync(string token, IReadOnlyDictionary<string, string> data, TimeSpan ttl, CancellationToken ct) => Task.FromResult(new Adhd.Application.Notifications.FcmSendResult(200));
    }
    private sealed class AcceptingWeb : Adhd.Application.Notifications.IPushTransport
    {
        public Task<Adhd.Application.Notifications.PushSendResult> SendAsync(PushSubscriptionRecord subscription, PushEnvelope envelope, CancellationToken ct) => Task.FromResult(new Adhd.Application.Notifications.PushSendResult(201));
    }
}
