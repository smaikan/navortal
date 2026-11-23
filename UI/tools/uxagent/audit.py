"""Screen and accessibility audit on owned, disposable Navortal fixtures."""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import secrets
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from sandbox import API, BASE, FIXTURE_API, LOCAL, ROOT

OUTPUT = ROOT / "UI/.local/uxagent/full-audit"
PUBLIC = [
    "/",
    "/features",
    "/how-it-works",
    "/help",
    "/contact",
    "/privacy",
    "/privacy-notice",
    "/terms",
    "/cookies",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
]
WORKSPACE = [
    "/planning",
    "/tasks",
    "/tasks/completed",
    "/calendar",
    "/focus",
    "/matrix",
    "/pool",
    "/projects",
    "/categories",
    "/notes",
    "/recurrences",
    "/analytics",
    "/analytics/plan",
    "/reminders",
    "/reminders/special-days",
    "/reminders/preferences",
    "/work",
    "/guide",
]
SETTINGS = [
    "profile",
    "appearance",
    "supports",
    "hours",
    "notifications",
    "account",
    "privacy",
]


def api(path, data=None, token=None, method=None):
    headers = {"Accept": "application/json", "Idempotency-Key": secrets.token_hex(16)}
    if token:
        headers["Authorization"] = "Bearer " + token
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(
        FIXTURE_API + path,
        headers=headers,
        data=json.dumps(data).encode() if data is not None else None,
        method=method,
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        body = response.read()
        return json.loads(body) if body else None


def seed(populated):
    account = {
        "email": f"audit-{secrets.token_hex(8)}@example.test",
        "password": secrets.token_urlsafe(24),
    }
    token = api("/api/auth/register", account)["accessToken"]
    fixture = {"account": account, "token": token, "resources": {}}
    if not populated:
        return fixture
    today = datetime.now(ZoneInfo("Europe/Istanbul")).date()
    # 1,250 tasks exercise paging without touching real account data.
    for start in range(0, 1250, 50):
        api(
            "/api/tasks/batch",
            {
                "titles": [
                    f"Denetim görevi {i + 1:04} — hazırlık ve takip"
                    for i in range(start, start + 50)
                ]
            },
            token,
        )
    task = api(
        "/api/tasks",
        {
            "title": "Sunumu hazırla",
            "description": "Uzun açıklama ve sonraki adım. " * 120,
        },
        token,
    )
    task = api(
        f"/api/tasks/{task['id']}/work-definition",
        {
            "version": task["version"],
            "hasDirectWork": True,
            "directEstimatedSeconds": 3600,
            "targetBudgetSeconds": None,
        },
        token,
        "PUT",
    )
    fixture["taskId"] = task["id"]
    for name in ["Birinci alt görev", "İkinci alt görev"]:
        parent = api(f"/api/tasks/{task['id']}", token=token)
        api(
            f"/api/tasks/{task['id']}/children",
            {
                "title": name,
                "parentVersion": parent["version"],
                "parentWorkDisposition": "PreserveDirect",
            },
            token,
        )
    for kind in ["projects", "pools", "categories"]:
        fixture["resources"][kind] = api(
            f"/api/{kind}",
            {
                "name": {
                    "projects": "Yeni dönem",
                    "pools": "İleride yapılacaklar",
                    "categories": "Kişisel",
                }[kind],
                "description": "Planlama, hazırlık ve takip. " * 30,
            },
            token,
        )
    classification = api(f"/api/tasks/{task['id']}/classification", token=token)
    api(
        f"/api/tasks/{task['id']}/classification",
        {
            "version": classification["version"],
            **classification["values"],
            "projectId": fixture["resources"]["projects"]["id"],
            "poolId": fixture["resources"]["pools"]["id"],
            "categoryId": fixture["resources"]["categories"]["id"],
        },
        token,
        "PUT",
    )
    tasks = api("/api/tasks?limit=30", token=token)["items"]
    for item in [t for t in tasks if t["id"] != task["id"]][:14]:
        api(f"/api/daily-plans/{today}/items", {"taskId": item["id"]}, token)
    api(f"/api/daily-plans/{today}/items", {"taskId": task["id"]}, token)
    for item in tasks[14:20]:
        api(
            f"/api/tasks/{item['id']}/state",
            {"version": item["version"], "action": "Complete"},
            token,
        )
    category = api(
        "/api/note-categories",
        {"name": "Toplantılar", "color": "Teal", "showInBar": True, "pinInAll": False},
        token,
    )
    for i in range(60):
        api(
            "/api/notes",
            {
                "kind": "General",
                "title": f"Toplantı notu {i + 1}",
                "text": (
                    "Kararlar, sorumlular ve takip edilecek işler. "
                    * (100 if i == 0 else 3)
                ),
                "display": "Detailed",
                "categoryId": category["id"],
            },
            token,
        )
    for i in range(30):
        due = datetime.now(ZoneInfo("Europe/Istanbul")) + timedelta(hours=i + 2)
        api(
            "/api/notifications/reminders",
            {"title": f"Hatırlatma {i + 1}", "dueAt": due.isoformat()},
            token,
        )
    for i in range(8):
        day = today + timedelta(days=i * 12 + 1)
        api(
            "/api/special-days",
            {
                "title": f"Özel gün {i + 1}",
                "kind": "Birthday",
                "month": day.month,
                "day": day.day,
                "year": day.year,
                "recurrence": "Yearly",
                "nonWorking": False,
                "reminder": "None",
            },
            token,
        )
    for i in range(5):
        api(
            "/api/recurrence-templates",
            {
                "rule": {
                    "startDate": today.isoformat(),
                    "timeZoneId": "Europe/Istanbul",
                    "frequency": "Daily",
                    "interval": 1,
                    "autoAddToPlan": False,
                },
                "task": {"title": f"Günlük rutin {i + 1}", "canSplit": True},
            },
            token,
        )
    for i in range(5):
        start = datetime.now(ZoneInfo("Europe/Istanbul")) - timedelta(
            days=i + 1, hours=1
        )
        api(
            "/api/work-sessions/manual",
            {
                "taskId": task["id"],
                "startedAt": start.isoformat(),
                "endedAt": (start + timedelta(minutes=25)).isoformat(),
                "reason": "Yapay denetim verisi",
            },
            token,
        )
    return fixture


GEOMETRY = """() => {
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
 const name=e=>(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,100);
 const controls=[...document.querySelectorAll('button,a[href],input,select,textarea,[role="checkbox"],[role="switch"]')].filter(visible);
 return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,horizontalOverflow:document.documentElement.scrollWidth>innerWidth+1,
 h1:[...document.querySelectorAll('h1')].filter(visible).map(name),
 alerts:[...document.querySelectorAll('[role="alert"]')].filter(visible).map(name),
 smallTargets:controls.filter(e=>{const r=e.getBoundingClientRect();return r.width<24||r.height<24}).map(e=>({name:name(e),tag:e.tagName,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})).slice(0,30),
 dialogs:[...document.querySelectorAll('dialog[open],[role="dialog"]')].filter(visible).map(e=>({name:name(e),modal:e.getAttribute('aria-modal'),width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),
 overflowNodes:[...document.querySelectorAll('main *')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.left< -2||r.right>innerWidth+2}).slice(0,25).map(e=>({tag:e.tagName,class:e.className,text:name(e)}))};
}"""


async def main(output=OUTPUT):
    manifest = json.loads((LOCAL / "ready.json").read_text())
    if (
        manifest.get("owner") != str(ROOT)
        or manifest.get("ui") != BASE
        or manifest.get("api") != API
    ):
        raise RuntimeError("Owned sandbox manifest required")
    output = output.resolve()
    if not output.is_relative_to((ROOT / "UI/.local/uxagent").resolve()):
        raise RuntimeError("Audit output must stay inside UI/.local/uxagent")
    database_id = (
        await asyncio.to_thread(
            subprocess.check_output,
            ["docker", "inspect", "navortal-uxagent-db", "--format", "{{.Id}}"],
            text=True,
        )
    ).strip()
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    instance_file = output / "sandbox-instance.json"
    instance = {"databaseId": database_id, "images": manifest["images"]}
    if instance_file.exists() and json.loads(instance_file.read_text()) != instance:
        raise RuntimeError(
            "This output belongs to an earlier sandbox; use --output with a fresh directory"
        )
    instance_file.write_text(json.dumps(instance, indent=2))
    (output / "screenshots").mkdir(exist_ok=True)
    (output / "screens").mkdir(exist_ok=True)
    from playwright.async_api import TimeoutError as PlaywrightTimeoutError
    from playwright.async_api import async_playwright

    fixtures = {}
    private = output / "fixtures.json"
    if private.exists():
        fixtures = json.loads(private.read_text())
    else:
        for profile in ["empty", "populated"]:
            fixtures[profile] = await asyncio.to_thread(seed, profile == "populated")
            print("Seeded", profile, flush=True)
        private.write_text(json.dumps(fixtures))
        private.chmod(0o600)
    axe = (ROOT / "UI/node_modules/axe-core/axe.min.js").read_text()
    results = [json.loads(p.read_text()) for p in (output / "screens").glob("*.json")]
    finished = {r["key"] for r in results if not r.get("error")}
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(
            executable_path="/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        for profile in ["public", "empty", "populated"]:
            for viewport in ["desktop", "mobile"]:
                context = await browser.new_context(
                    viewport={
                        "width": 1440 if viewport == "desktop" else 393,
                        "height": 1000 if viewport == "desktop" else 851,
                    },
                    is_mobile=viewport == "mobile",
                    has_touch=viewport == "mobile",
                    locale="tr-TR",
                    timezone_id="Europe/Istanbul",
                    service_workers="block",
                    reduced_motion="reduce",
                )
                page = await context.new_page()
                page.set_default_timeout(20000)
                errors, bad_responses = [], []
                page.on("pageerror", lambda exc, sink=errors: sink.append(str(exc)))
                page.on(
                    "response",
                    lambda r, sink=bad_responses: (
                        sink.append({"path": r.url.split("?")[0], "status": r.status})
                        if r.status >= 400
                        else None
                    ),
                )
                page.on("dialog", lambda dialog: dialog.dismiss())
                if profile != "public":
                    account = fixtures[profile]["account"]
                    await page.goto(BASE + "/login")
                    await page.get_by_label("E-posta", exact=True).fill(
                        account["email"]
                    )
                    await page.get_by_label("Parola", exact=True).fill(
                        account["password"]
                    )
                    await page.get_by_role(
                        "button", name="Giriş yap", exact=True
                    ).click()
                    await page.wait_for_url("**/planning")
                routes = (
                    PUBLIC
                    if profile == "public"
                    else WORKSPACE + ["/planning?settings=" + s for s in SETTINGS]
                )
                if profile == "populated":
                    fixture = fixtures[profile]
                    routes += ["/tasks?taskId=" + fixture["taskId"]]
                    routes += [
                        {
                            "projects": "/projects",
                            "pools": "/pool",
                            "categories": "/categories",
                        }[kind]
                        + "?id="
                        + resource["id"]
                        for kind, resource in fixture["resources"].items()
                    ]
                for route in routes:
                    for theme in ["light" if viewport == "desktop" else "dark"]:
                        await page.add_init_script(
                            "localStorage.setItem('ui-theme', "
                            + json.dumps(theme)
                            + ")"
                        )
                        before_errors, before_responses = (
                            len(errors),
                            len(bad_responses),
                        )
                        started = time.monotonic()
                        key = (
                            f"{profile}-{viewport}-{theme}-"
                            + route.strip("/")
                            .replace("/", "-")
                            .replace("?", "_")
                            .replace("=", "-")[:100]
                        )
                        row = {
                            "key": key,
                            "profile": profile,
                            "viewport": viewport,
                            "theme": theme,
                            "route": route,
                        }
                        if key in finished:
                            continue
                        try:
                            response = await page.goto(
                                BASE + route, wait_until="domcontentloaded"
                            )
                            await page.locator("main").first.wait_for()
                            try:
                                await page.wait_for_load_state(
                                    "networkidle", timeout=4000
                                )
                            except PlaywrightTimeoutError:
                                pass
                            await page.wait_for_timeout(200)
                            row.update(
                                {
                                    "status": response.status if response else None,
                                    "url": page.url,
                                    "title": await page.title(),
                                    "geometry": await page.evaluate(GEOMETRY),
                                }
                            )
                            await page.evaluate(axe)
                            audit = await page.evaluate(
                                "async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete,passes:r.passes.map(x=>x.id)}}"
                            )
                            row["axe"] = audit
                            row["visibleText"] = (
                                await page.locator("body").inner_text()
                            )[:20000]
                            row["fields"] = await page.locator(
                                "input,textarea,select"
                            ).evaluate_all(
                                "es=>es.map(e=>({tag:e.tagName,type:e.type,label:e.getAttribute('aria-label'),id:e.id,placeholder:e.getAttribute('placeholder'),autocomplete:e.autocomplete}))"
                            )
                            await page.screenshot(
                                path=output / "screenshots" / (key + ".png"),
                                full_page=True,
                                animations="disabled",
                                timeout=15000,
                            )
                        except Exception as exc:
                            logging.getLogger(__name__).exception(
                                "Screen audit failed: %s", key
                            )
                            row["error"] = (
                                type(exc).__name__
                                + ": "
                                + str(exc).split("Call log:")[0]
                            )
                        row.update(
                            {
                                "seconds": round(time.monotonic() - started, 2),
                                "pageErrors": errors[before_errors:],
                                "badResponses": bad_responses[before_responses:],
                            }
                        )
                        (output / "screens" / (key + ".json")).write_text(
                            json.dumps(row, ensure_ascii=False, indent=2)
                        )
                        results = [
                            previous for previous in results if previous["key"] != key
                        ] + [row]
                        (output / "summary.json").write_text(
                            json.dumps(
                                {
                                    "images": manifest["images"],
                                    "screens": [
                                        {
                                            k: r.get(k)
                                            for k in [
                                                "key",
                                                "profile",
                                                "viewport",
                                                "theme",
                                                "route",
                                                "status",
                                                "error",
                                                "pageErrors",
                                                "badResponses",
                                                "seconds",
                                            ]
                                        }
                                        | {
                                            "violations": [
                                                {
                                                    "id": v["id"],
                                                    "impact": v["impact"],
                                                    "nodes": len(v["nodes"]),
                                                }
                                                for v in r.get("axe", {}).get(
                                                    "violations", []
                                                )
                                            ],
                                            "horizontalOverflow": r.get(
                                                "geometry", {}
                                            ).get("horizontalOverflow"),
                                        }
                                        for r in results
                                    ],
                                },
                                ensure_ascii=False,
                                indent=2,
                            )
                        )
                        print(
                            key,
                            "violations=",
                            len(row.get("axe", {}).get("violations", [])),
                            "error=",
                            bool(row.get("error")),
                            flush=True,
                        )
                await context.close()
        await browser.close()
    print("Screen audit complete:", len(results), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    sys.exit(asyncio.run(main(parser.parse_args().output)))
