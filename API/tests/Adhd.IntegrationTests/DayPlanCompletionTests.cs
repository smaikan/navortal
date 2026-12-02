using System.Net.Http.Json;
using Adhd.Application.Planning;
using Adhd.Application.Tasks;
using Adhd.Domain.Tasks;
using static Adhd.IntegrationTests.ManualPlanningTests;

namespace Adhd.IntegrationTests;

public sealed class DayPlanCompletionTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static readonly DateOnly Date = new(2026, 10, 15);

    [Fact]
    public async Task ReopeningTaskElsewhereClearsItsCompletedPlanEntriesAcrossDays()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var s = await TaskScenario.User(app);
        var task = await s.Root();
        var first = await Add(s, task.Id, Date);
        var second = await Add(s, task.Id, Date.AddDays(1));
        await Complete(s, first);
        await Complete(s, second);

        await s.State(task.Id, TaskAction.Reopen);

        Assert.Equal(TaskState.Pending, (await s.Get(task.Id)).State);
        Assert.Null(Assert.Single((await Items(s, Date)).Items).CompletedAt);
        Assert.Null(Assert.Single((await Items(s, Date.AddDays(1))).Items).CompletedAt);
        var current = Assert.Single((await Items(s, Date)).Items);
        await Complete(s, current);
        Assert.Equal(TaskState.Completed, (await s.Get(task.Id)).State);
    }

    [Fact]
    public async Task ReopeningChildClearsCompletedParentAndKeepsCompletedSibling()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var s = await TaskScenario.User(app);
        var root = await s.Root(); var child = await s.Child(root.Id); var sibling = await s.Child(root.Id);
        var parentItem = await Add(s, root.Id, Date);
        await Add(s, child.Id, Date); await Add(s, sibling.Id, Date);
        await Complete(s, parentItem);

        await s.State(child.Id, TaskAction.Reopen);

        var page = await Items(s, Date);
        Assert.Null(Assert.Single(page.Items, x => x.TaskId == root.Id).CompletedAt);
        Assert.Null(Assert.Single(page.Items, x => x.TaskId == child.Id).CompletedAt);
        Assert.NotNull(Assert.Single(page.Items, x => x.TaskId == sibling.Id).CompletedAt);
        Assert.Equal(TaskState.Pending, (await s.Get(root.Id)).State);
        Assert.Equal(TaskState.Completed, (await s.Get(sibling.Id)).State);
    }

    [Fact]
    public async Task ReopeningPlanParentClearsDescendantItemsAndCompletedTimedBlocks()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        app.Clock.Now = new(2026, 10, 15, 6, 0, 0, TimeSpan.Zero);
        var s = await TaskScenario.User(app);
        var root = await s.Root(); var child = await s.Child(root.Id);
        await s.Define(child.Id, true, 1800);
        var parentItem = await Add(s, root.Id, Date);
        await Add(s, child.Id, Date);
        var block = Assert.Single((await Create(s, child.Id, app.Clock.Now.AddHours(1), app.Clock.Now.AddHours(2))).Schedules);
        await Complete(s, parentItem);
        var completed = await Items(s, Date);
        Assert.All(completed.Items, x => Assert.NotNull(x.CompletedAt));
        Assert.NotNull((await TaskScenario.Read<Adhd.Application.Planning.ScheduleView>(await s.Client.GetAsync($"/api/schedules/{block.Id}"))).CompletedAt);

        var current = Assert.Single(completed.Items, x => x.TaskId == root.Id);
        var reopened = await s.Client.PostAsJsonAsync($"/api/day-items/{current.Id}/reopen", new { current.Version, completeTask = true });
        Assert.True(reopened.IsSuccessStatusCode, await reopened.Content.ReadAsStringAsync());

        Assert.All((await Items(s, Date)).Items, x => Assert.Null(x.CompletedAt));
        Assert.Null((await TaskScenario.Read<Adhd.Application.Planning.ScheduleView>(await s.Client.GetAsync($"/api/schedules/{block.Id}"))).CompletedAt);
        Assert.Equal(TaskState.Pending, (await s.Get(child.Id)).State);
    }

    [Fact]
    public async Task ReopeningCompletedDayItemReopensTaskOnceWithoutDuplicateRevision()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var s = await TaskScenario.User(app);
        var task = await s.Root();
        var item = await Add(s, task.Id, Date);
        var completedResponse = await s.Client.PostAsJsonAsync($"/api/day-items/{item.Id}/complete", new { item.Version, completeTask = true });
        Assert.True(completedResponse.IsSuccessStatusCode, await completedResponse.Content.ReadAsStringAsync());
        var completed = await TaskScenario.Read<DayItemView>(completedResponse);
        Assert.Equal(2, completed.Version);
        Assert.Equal(TaskState.Completed, (await s.Get(task.Id)).State);
        Assert.Contains((await TaskScenario.Read<TreePage>(await s.Client.GetAsync("/api/tasks/children?offset=0&limit=25&excludeRecurring=true&completed=true"))).Items, x => x.Id == task.Id);
        var revisionsBeforeReopen = (await TaskScenario.Read<RevisionPage>(await s.Client.GetAsync($"/api/daily-plans/{Date:yyyy-MM-dd}/revisions?offset=0&limit=25"))).Total;

        var reopenedResponse = await s.Client.PostAsJsonAsync($"/api/day-items/{completed.Id}/reopen", new { completed.Version, completeTask = true });
        Assert.True(reopenedResponse.IsSuccessStatusCode, await reopenedResponse.Content.ReadAsStringAsync());
        var reopened = await TaskScenario.Read<DayItemView>(reopenedResponse);

        Assert.Null(reopened.CompletedAt);
        Assert.Equal(TaskState.Pending, reopened.TaskState);
        Assert.Equal(3, reopened.Version);
        Assert.Equal(TaskState.Pending, (await s.Get(task.Id)).State);
        Assert.DoesNotContain((await TaskScenario.Read<TreePage>(await s.Client.GetAsync("/api/tasks/children?offset=0&limit=25&excludeRecurring=true&completed=true"))).Items, x => x.Id == task.Id);
        Assert.Contains((await TaskScenario.Read<TreePage>(await s.Client.GetAsync("/api/tasks/children?offset=0&limit=25&excludeRecurring=true&completed=false"))).Items, x => x.Id == task.Id);
        Assert.DoesNotContain((await TaskScenario.Read<TaskPage>(await s.Client.GetAsync("/api/tasks?state=Completed&offset=0&limit=25&excludeRecurring=true"))).Items, x => x.Id == task.Id);
        var revisionsAfterReopen = (await TaskScenario.Read<RevisionPage>(await s.Client.GetAsync($"/api/daily-plans/{Date:yyyy-MM-dd}/revisions?offset=0&limit=25"))).Total;
        Assert.Equal(revisionsBeforeReopen + 1, revisionsAfterReopen);
    }

    [Fact]
    public async Task ReopeningCompletedTimedBlockReopensTaskAndClearsCompletedLists()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        app.Clock.Now = new(2026, 10, 15, 6, 0, 0, TimeSpan.Zero);
        var s = await TaskScenario.User(app);
        var task = await s.Root();
        var block = Assert.Single((await Create(s, task.Id, app.Clock.Now.AddHours(1), app.Clock.Now.AddHours(2))).Schedules);
        var completedResponse = await s.Client.PostAsJsonAsync($"/api/schedules/{block.Id}/complete", new { block.Version, completeTask = true });
        Assert.True(completedResponse.IsSuccessStatusCode, await completedResponse.Content.ReadAsStringAsync());
        var completed = Assert.Single((await TaskScenario.Read<ScheduleCompletion>(completedResponse)).Schedules);
        Assert.Equal(TaskState.Completed, (await s.Get(task.Id)).State);

        var reopenedResponse = await s.Client.PostAsJsonAsync($"/api/schedules/{completed.Id}/reopen", new { completed.Version, completeTask = true });
        Assert.True(reopenedResponse.IsSuccessStatusCode, await reopenedResponse.Content.ReadAsStringAsync());
        var reopened = Assert.Single((await TaskScenario.Read<ScheduleCompletion>(reopenedResponse)).Schedules);

        Assert.Null(reopened.CompletedAt);
        Assert.Equal(completed.Version + 1, reopened.Version);
        Assert.Equal(TaskState.Pending, (await s.Get(task.Id)).State);
        Assert.DoesNotContain((await TaskScenario.Read<TreePage>(await s.Client.GetAsync("/api/tasks/children?offset=0&limit=25&excludeRecurring=true&completed=true"))).Items, x => x.Id == task.Id);
        Assert.Contains((await TaskScenario.Read<TreePage>(await s.Client.GetAsync("/api/tasks/children?offset=0&limit=25&excludeRecurring=true&completed=false"))).Items, x => x.Id == task.Id);
    }

    [Fact]
    public async Task LegacyPlanOnlyCompletionDoesNotCompleteTaskOrChangeOnNoOpReopen()
    {
        await using var app = new PlannerFactory(fixture.ConnectionString);
        var s = await TaskScenario.User(app); var task = await s.Root(); var item = await Add(s, task.Id, Date);
        var response = await s.Client.PostAsJsonAsync($"/api/day-items/{item.Id}/complete", new { item.Version });
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        Assert.Equal(TaskState.Pending, (await s.Get(task.Id)).State);
        await s.State(task.Id, TaskAction.Reopen);
        Assert.NotNull(Assert.Single((await Items(s, Date)).Items).CompletedAt);
    }

    private static async Task<DayItemView> Add(TaskScenario s, Guid taskId, DateOnly date)
    {
        var response = await s.Client.PostAsJsonAsync($"/api/daily-plans/{date:yyyy-MM-dd}/items", new { taskId });
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return await TaskScenario.Read<DayItemView>(response);
    }
    private static async Task Complete(TaskScenario s, DayItemView item)
    {
        var response = await s.Client.PostAsJsonAsync($"/api/day-items/{item.Id}/complete", new { item.Version, completeTask = true });
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
    }
    private static async Task<DayItemPage> Items(TaskScenario s, DateOnly date) =>
        await TaskScenario.Read<DayItemPage>(await s.Client.GetAsync($"/api/daily-plans/{date:yyyy-MM-dd}/items"));
}
