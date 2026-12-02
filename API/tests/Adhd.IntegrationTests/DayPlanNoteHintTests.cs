using System.Data.Common;
using System.Net;
using System.Net.Http.Json;
using Adhd.Application.Planning;
using Adhd.Application.Support;
using Adhd.Domain.Support;
using Adhd.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace Adhd.IntegrationTests;

public sealed class DayPlanNoteHintTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static readonly DateTimeOffset Morning = new(2026, 10, 25, 6, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task GlanceAndOverviewBatchLatestLiveNotesForAllTasks(bool overview)
    {
        var counter = new NoteReaderCounter();
        await using var app = new PlannerFactory(fixture.ConnectionString,
            services => services.AddDbContext<PlannerDbContext>(o => o.AddInterceptors(counter)));
        app.Clock.Now = Morning;
        var user = await TaskScenario.User(app); var other = await TaskScenario.User(app);

        async Task<Guid> Planned(TaskScenario owner, string title)
        {
            var task = await owner.Root(title); await owner.Define(task.Id, true, 60);
            Assert.Equal(HttpStatusCode.Created, (await owner.Client.PostAsJsonAsync("/api/daily-plans/2026-10-25/items", new { taskId = task.Id })).StatusCode);
            return task.Id;
        }
        async Task<NoteView> Create(TaskScenario owner, Guid id, NoteKind kind, string text)
        {
            var response = await owner.Client.PostAsJsonAsync("/api/notes", new { kind = kind.ToString(), taskId = id, text });
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            return await TaskScenario.Read<NoteView>(response);
        }
        async Task<DayGlanceView> Read(TaskScenario owner)
        {
            var response = await owner.Client.GetAsync($"/api/daily-plans/2026-10-25/{(overview ? "overview" : "glance")}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return overview ? (await TaskScenario.Read<DayOverviewView>(response)).Glance : await TaskScenario.Read<DayGlanceView>(response);
        }

        var first = await Planned(user, "İlk görev");
        var kinds = new[] { NoteKind.NextStep, NoteKind.FollowUpStep, NoteKind.Task };
        var oldNotes = new Dictionary<NoteKind, NoteView>();
        foreach (var kind in kinds) oldNotes[kind] = await Create(user, first, kind, "Eski not");
        app.Clock.Now = Morning.AddMinutes(1);
        var expected = new Dictionary<NoteKind, NoteView>();
        foreach (var kind in kinds) expected[kind] = await Create(user, first, kind, kind == NoteKind.Task ? new string('n', 500) : kind.ToString());
        app.Clock.Now = Morning.AddMinutes(2);
        foreach (var kind in kinds)
        {
            var deleted = await Create(user, first, kind, "Silinmiş yeni not");
            Assert.Equal(HttpStatusCode.OK, (await user.Client.PostAsJsonAsync($"/api/notes/{deleted.Id}/delete", new { version = deleted.Version })).StatusCode);
        }
        // Düzenlenme zamanı ilk adımın oluşturulma sırasını değiştirmez.
        app.Clock.Now = Morning.AddMinutes(3);
        var oldStep = oldNotes[NoteKind.NextStep];
        Assert.Equal(HttpStatusCode.OK, (await user.Client.PutAsJsonAsync($"/api/notes/{oldStep.Id}", new { version = oldStep.Version, text = "Düzenlenmiş eski ilk adım" })).StatusCode);
        await Create(user, first, NoteKind.General, "Görev notu türü değil");
        var foreign = await Planned(other, "Diğer kullanıcı");
        foreach (var kind in kinds) await Create(other, foreign, kind, "Başka kullanıcı");
        counter.Count = 0;
        var initial = await Read(user);
        Assert.Equal(1, counter.Count);
        var hint = Assert.Single(initial.Hints);
        Assert.Equal(first, hint.TaskId);
        Assert.Equal(new DayGlanceNextStep(expected[NoteKind.NextStep].Id, expected[NoteKind.NextStep].Text, expected[NoteKind.NextStep].Version, expected[NoteKind.NextStep].DueAt), hint.NextStep);
        Assert.Equal(new DayGlanceNextStep(expected[NoteKind.FollowUpStep].Id, expected[NoteKind.FollowUpStep].Text, expected[NoteKind.FollowUpStep].Version, expected[NoteKind.FollowUpStep].DueAt), hint.FollowUpStep);
        Assert.Equal(new DayGlanceNextStep(expected[NoteKind.Task].Id, expected[NoteKind.Task].Text, expected[NoteKind.Task].Version, expected[NoteKind.Task].DueAt), hint.Note);
        Assert.Equal(500, hint.Note!.Text.Length);

        var empty = await Planned(user, "Notsuz görev");
        var second = await Planned(user, "İkinci görev");
        var secondNotes = new Dictionary<NoteKind, NoteView>();
        foreach (var kind in kinds) secondNotes[kind] = await Create(user, second, kind, "İkinci " + kind);
        counter.Count = 0;
        var expanded = await Read(user);
        Assert.Equal(1, counter.Count); // Görev ve not sayısı artsa da tek not sorgusu.
        Assert.Equal(3, expanded.Hints.Length);
        var emptyHint = expanded.Hints.Single(x => x.TaskId == empty);
        Assert.Null(emptyHint.NextStep); Assert.Null(emptyHint.FollowUpStep); Assert.Null(emptyHint.Note);
        var secondHint = expanded.Hints.Single(x => x.TaskId == second);
        Assert.Equal(secondNotes[NoteKind.NextStep].Id, secondHint.NextStep!.NoteId);
        Assert.Equal(secondNotes[NoteKind.FollowUpStep].Id, secondHint.FollowUpStep!.NoteId);
        Assert.Equal(secondNotes[NoteKind.Task].Id, secondHint.Note!.NoteId);
        Assert.DoesNotContain(expanded.Hints, x => x.TaskId == foreign);
        Assert.Equal(foreign, Assert.Single((await Read(other)).Hints).TaskId);

        var followUp = expected[NoteKind.FollowUpStep];
        var edited = await user.Client.PutAsJsonAsync($"/api/notes/{followUp.Id}", new { version = followUp.Version, text = "Düzenlenmiş sonraki adım" });
        Assert.Equal(HttpStatusCode.OK, edited.StatusCode);
        followUp = await TaskScenario.Read<NoteView>(edited);
        Assert.Equal("Düzenlenmiş sonraki adım", (await Read(user)).Hints.Single(x => x.TaskId == first).FollowUpStep!.Text);
        var deletion = await user.Client.PostAsJsonAsync($"/api/notes/{followUp.Id}/delete", new { version = followUp.Version });
        Assert.Equal(HttpStatusCode.OK, deletion.StatusCode);
        followUp = await TaskScenario.Read<NoteView>(deletion);
        Assert.Equal("Eski not", (await Read(user)).Hints.Single(x => x.TaskId == first).FollowUpStep!.Text);
        Assert.Equal(HttpStatusCode.OK, (await user.Client.PostAsJsonAsync($"/api/notes/{followUp.Id}/restore", new { version = followUp.Version })).StatusCode);
        Assert.Equal(followUp.Id, (await Read(user)).Hints.Single(x => x.TaskId == first).FollowUpStep!.NoteId);
    }

    [Fact]
    public async Task DatabaseRequiresTaskContextForFollowUpSteps()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString); app.Clock.Now = Morning;
        var user = await TaskScenario.User(app);
        await using var db = fixture.CreateContext();
        db.Notes.Add(new UserNote { Id = Guid.NewGuid(), UserId = user.UserId, Kind = NoteKind.FollowUpStep, Text = "Bağlamsız", CreatedAt = Morning, UpdatedAt = Morning });
        var error = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        var postgres = Assert.IsType<Npgsql.PostgresException>(error.InnerException);
        Assert.Equal(Npgsql.PostgresErrorCodes.CheckViolation, postgres.SqlState);
        Assert.Equal("CK_note_kind", postgres.ConstraintName);
    }

    private sealed class NoteReaderCounter : DbCommandInterceptor
    {
        public int Count;
        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command, CommandEventData eventData,
            InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            if (command.CommandText.Contains("user_notes", StringComparison.OrdinalIgnoreCase)) Interlocked.Increment(ref Count);
            return ValueTask.FromResult(result);
        }
    }
}
