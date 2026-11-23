using System.Net;
using System.Net.Http.Json;
using Adhd.Application.Notifications;
using Adhd.Domain.Notifications;
using Adhd.Domain.Jobs;
using Microsoft.EntityFrameworkCore;

namespace Adhd.IntegrationTests;

public sealed class NotificationInboxTests
{
    [Fact]
    public async Task InboxPagesUseDeliveryTimeRatherThanCreationTimeWithStableTiesAndSnoozes()
    {
        await using var s = await JobScenario.Create();
        var now = s.App.Clock.Now;
        var newlyReady = Intent(s.User.UserId, now.AddDays(-10), now);
        var snoozed = Intent(s.User.UserId, now.AddDays(-20), now.AddDays(-3));
        snoozed.SnoozeCount = 1; snoozed.NotBefore = now.AddMinutes(-1);
        await using (var db = s.Context())
        {
            db.NotificationIntents.AddRange(newlyReady, snoozed);
            for (var i = 0; i < 26; i++) db.NotificationIntents.Add(Intent(s.User.UserId, now.AddDays(-2), now.AddDays(-1)));
            await db.SaveChangesAsync();
        }
        var first = await Page(s, 0); var second = await Page(s, 25);
        Assert.Equal(28, first.Total); Assert.Equal(newlyReady.Id, first.Items[0].Id); Assert.Equal(snoozed.Id, first.Items[1].Id);
        var ids = first.Items.Concat(second.Items).Select(x => x.Id).ToArray();
        Assert.Equal(28, ids.Distinct().Count());
        Assert.Equal(ids.Skip(2).OrderDescending(), ids.Skip(2));
        Assert.Equal(ids, (await Page(s, 0)).Items.Concat((await Page(s, 25)).Items).Select(x => x.Id));
    }

    [Fact]
    public async Task VisibleReadOnlyAcknowledgesTheRequestedDeliveryAndKeepsUnseenMessagesUnread()
    {
        await using var s = await JobScenario.Create(); var now = s.App.Clock.Now;
        var seen = Intent(s.User.UserId, now, now); var unseen = Intent(s.User.UserId, now, now);
        await using (var db = s.Context()) { db.NotificationIntents.AddRange(seen, unseen); await db.SaveChangesAsync(); }
        var body = new ReadVisibleNotifications([new(seen.Id, 0)]);
        var receipt = await Read(s, body);
        var read = Assert.Single(receipt.Items); Assert.NotNull(read.ReadAt); Assert.Equal(2, read.Version); Assert.Equal(1, receipt.Summary.UnreadCount);
        var again = await Read(s, body); Assert.Equal(read.Version, Assert.Single(again.Items).Version);
        await using var verify = s.Context(); Assert.Null((await verify.NotificationIntents.SingleAsync(x => x.Id == unseen.Id)).ReadAt);
        // A late acknowledgement for round zero cannot clear a subsequent snooze round.
        var row = await verify.NotificationIntents.SingleAsync(x => x.Id == seen.Id);
        row.SnoozeCount = 1; row.ReadAt = null; row.Version++; row.NotBefore = now;
        await verify.SaveChangesAsync();
        var late = await Read(s, body); Assert.Empty(late.Items); Assert.Equal(2, late.Summary.UnreadCount);
        Assert.Null((await Read<NotificationView>(s, $"/api/notifications/{seen.Id}")).ReadAt);
    }

    [Fact]
    public async Task VisibleReadRejectsForeignAndInvalidTargetsWithoutPartialWritesAndDoesNotReadPendingRows()
    {
        await using var s = await JobScenario.Create(); var foreign = await TaskScenario.User(s.App); var now = s.App.Clock.Now;
        var own = Intent(s.User.UserId, now, now); var other = Intent(foreign.UserId, now, now);
        var pending = Intent(s.User.UserId, now, now); pending.State = NotificationIntentState.Pending;
        var schedule = Intent(s.User.UserId, now, now); schedule.Kind = "ScheduleStart";
        var future = Intent(s.User.UserId, now, now.AddHours(1));
        await using (var db = s.Context()) { db.NotificationIntents.AddRange(own, other, pending, schedule, future); await db.SaveChangesAsync(); }
        Assert.Equal(HttpStatusCode.NotFound, (await s.User.Client.PostAsJsonAsync("/api/notifications/read-visible", new ReadVisibleNotifications([new(own.Id, 0), new(other.Id, 0)]))).StatusCode);
        foreach (var items in new NotificationReadTarget[][] { [], [new(own.Id, -1)], [new(own.Id, 0), new(own.Id, 0)], [new(Guid.Empty, 0)], Enumerable.Repeat(new NotificationReadTarget(own.Id, 0), 101).ToArray() })
            Assert.Equal(HttpStatusCode.BadRequest, (await s.User.Client.PostAsJsonAsync("/api/notifications/read-visible", new ReadVisibleNotifications(items))).StatusCode);
        Assert.Empty((await Read(s, new([new(pending.Id, 0), new(schedule.Id, 0), new(future.Id, 0)]))).Items);
        await using var verify = s.Context(); Assert.All(await verify.NotificationIntents.ToArrayAsync(), x => Assert.Null(x.ReadAt));
    }

    private static Task<NotificationPage> Page(JobScenario s, int offset) => Read<NotificationPage>(s, $"/api/notifications?offset={offset}&limit=25");
    private static async Task<T> Read<T>(JobScenario s, string path) => await TaskScenario.Read<T>(await s.User.Client.GetAsync(path));
    private static async Task<ReadVisibleNotificationsResult> Read(JobScenario s, ReadVisibleNotifications command) => await TaskScenario.Read<ReadVisibleNotificationsResult>(await s.User.Client.PostAsJsonAsync("/api/notifications/read-visible", command));
    private static NotificationIntent Intent(Guid owner, DateTimeOffset created, DateTimeOffset ready) => new()
    {
        Id = Guid.CreateVersion7(), UserId = owner, SourceId = Guid.NewGuid(), SourceKey = Guid.NewGuid().ToString(), SourceVersion = 1,
        Kind = "Custom", State = NotificationIntentState.Ready, CreatedAt = created, OccurredAt = ready, ReadyAt = ready, NotBefore = ready, Version = 1
    };
}
