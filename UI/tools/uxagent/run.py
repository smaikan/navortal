"""Run the upstream UXAgent against an owned Navortal sandbox with ChatGPT/Codex."""

from __future__ import annotations

import argparse
import asyncio
import importlib.metadata
import json
import logging
import secrets
import sys
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from codex_provider import CodexProvider
from sandbox import API, BASE, ROOT
from sandbox import LOCAL as SANDBOX

LOCAL = ROOT / "UI/.local/uxagent"
UPSTREAM = LOCAL / "upstream"
logger = logging.getLogger(__name__)


def prepare_parser(source):
    # Upstream copies static HTML attributes, which can misreport React-controlled checkboxes.
    # Update only its detached serialized clone; never change the application's input state.
    needle = "const t = original.getAttribute('type') || 'text';"
    if source.count(needle) != 1:
        raise RuntimeError(
            "Upstream parser changed; reviewed checkbox adaptation no longer matches"
        )
    return source.replace(
        needle,
        needle
        + "\n      if (['checkbox', 'radio'].includes(t)) clone.toggleAttribute('checked', original.checked);",
        1,
    )


def request_json(path, data=None, token=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if data is not None:
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(
        API + path,
        headers=headers,
        data=json.dumps(data).encode() if data is not None else None,
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.load(response)


def seed():
    account = {
        "email": f"uxagent-{secrets.token_hex(8)}@example.test",
        "password": secrets.token_urlsafe(24),
    }
    token = request_json("/api/auth/register", account)["accessToken"]
    date = datetime.now(ZoneInfo("Europe/Istanbul")).date().isoformat()
    tasks = []
    for title in ["Sunumu hazırla", "Haftalık notları düzenle"]:
        task = request_json("/api/tasks", {"title": title}, token)
        request_json(f"/api/daily-plans/{date}/items", {"taskId": task["id"]}, token)
        tasks.append(task)
    return account, token, tasks[0]


def same_origin(url):
    target, allowed = urlsplit(url), urlsplit(BASE)
    return (target.scheme, target.hostname, target.port) == (
        allowed.scheme,
        allowed.hostname,
        allowed.port,
    )


async def run(args):
    scenario = getattr(args, "scenario", "completion")
    manifest = json.loads((SANDBOX / "ready.json").read_text())
    if (
        manifest.get("owner") != str(ROOT)
        or manifest.get("ui") != BASE
        or manifest.get("api") != API
    ):
        raise RuntimeError(
            "An owned local sandbox is required; live URLs are not accepted"
        )
    output = (
        LOCAL
        / "runs"
        / (
            datetime.now(ZoneInfo("Europe/Istanbul")).strftime("%Y%m%dT%H%M%S")
            + "-"
            + args.viewport
            + ("-" + scenario if scenario != "completion" else "")
        )
    )
    output.mkdir(parents=True, mode=0o700)
    for name in ["api_trace", "screenshots", "observations"]:
        (output / name).mkdir()
    provider = CodexProvider(UPSTREAM, output, args.max_calls)
    provider.install()
    from hydra import compose, initialize_config_dir
    from omegaconf import OmegaConf
    from playwright.async_api import Error as PlaywrightError
    from simulated_web_agent.agent import Agent, context
    from simulated_web_agent.executor.env import WebAgentEnv

    with initialize_config_dir(version_base=None, config_dir=str(UPSTREAM / "conf")):
        cfg = compose(config_name="base")
    OmegaConf.set_struct(cfg, False)
    env_cfg = cfg.environment
    env_cfg.init_script_path = str(UPSTREAM / env_cfg.init_script_path)
    parser_source = (UPSTREAM / env_cfg.parser_script_path).read_text()
    (output / "parser.js").write_text(prepare_parser(parser_source))
    env_cfg.parser_script_path = str(output / "parser.js")
    env_cfg.browser.user_data_dir = None
    env_cfg.browser.cache_dir = str(output / "browser-cache")
    chrome = Path(args.chromium).resolve()
    if not chrome.is_file():
        raise RuntimeError(
            "Chromium not found; specify --chromium with the installed browser path"
        )
    env_cfg.browser.launch_options.executable_path = str(chrome)
    env_cfg.browser.launch_options.args = ["--no-sandbox", "--disable-dev-shm-usage"]
    env_cfg.browser.launch_options.headless = True
    mobile = args.viewport == "mobile"
    env_cfg.browser.context_options = {
        "viewport": {
            "width": 393 if mobile else 1440,
            "height": 851 if mobile else 1000,
        },
        "device_scale_factor": 1,
        "is_mobile": mobile,
        "has_touch": mobile,
        "locale": "tr-TR",
        "timezone_id": "Europe/Istanbul",
        "service_workers": "block",
    }
    env_cfg.browser.timeouts.page_load_domcontent = 20000
    env_cfg.browser.timeouts.custom_network_idle = 250
    env_cfg.browser.timeouts.page_load_networkidle = 1500
    env_cfg.browser.sleep_after_action = 0.3
    env_cfg.recording.enabled = False
    context.run_path.set(output)
    persona = (
        "Türkçe konuşan, telefondan günlük işlerini takip eden, uygulamayı ilk kez kullanan bir çalışanım. "
        "Menüleri ezbere bilmiyorum; yalnız gördüğüm arayüzden ilerlerim."
        if mobile
        else "Türkçe konuşan, bilgisayardan günlük işlerini takip eden, bu uygulamayı ilk kez kullanan bir çalışanım. "
        "Görev uygulamalarına aşinayım ama bu uygulamanın menülerini ezbere bilmiyorum."
    )
    intent = (
        "Gün planımdaki 'Sunumu hazırla' görevini tamamla. Sonra Görevler sayfasında tamamlanan görevler "
        "bölümünü bul ve bitirdiğin görevin orada göründüğünü doğrula. Başka görevleri değiştirme. "
        "Yalnız arayüzü kullan; adres veya seçici uydurma. Başarınca terminate ile bitir."
    )
    tomorrow = (
        datetime.now(ZoneInfo("Europe/Istanbul")).date() + timedelta(days=1)
    ).isoformat()
    intents = {
        "note": "Notlar bölümünü bul. 'Denetim notu' başlığıyla, 'Cuma toplantısı için gündemi hazırla.' açıklamasını içeren ayrıntılı bir not oluştur ve listede göründüğünü kontrol et.",
        "project": "Projeler bölümünü bul. 'Yeni dönem' adlı proje oluştur. Var olan 'Sunumu hazırla' görevini bu projeye ekle ve proje içinde göründüğünü kontrol et.",
        "reminder": f"Hatırlatmalar bölümünü bul. {tomorrow} günü saat 14:30 için 'Su içmeyi hatırla' başlıklı tek seferlik bir hatırlatma oluştur. Listeye kaydedildiğini kontrol et.",
        "routine": "Rutin bölümünü bul. 'Sabah yürüyüşü' adlı, her gün tekrarlayan bir rutin oluştur. Diğer seçenekleri varsayılan bırak. Kaydedildiğini kontrol et.",
    }
    if scenario in intents:
        intent = (
            intents[scenario]
            + " Yalnız gördüğün arayüzü kullan; adres veya seçici uydurma. İlgisiz verileri değiştirme. Başarınca terminate ile bitir."
        )
    account, token, target = await asyncio.to_thread(seed)
    agent = Agent(persona, intent)
    env = WebAgentEnv(env_cfg)
    actions, blocked, errors, evidence = [], [], [], []
    goal = False
    error = None
    logging.basicConfig(filename=output / "uxagent.log", level=logging.INFO)
    try:
        await env.setup({"start_url": BASE + "/login"}, headless=True)

        async def guard(route):
            if not same_origin(route.request.url):
                blocked.append(
                    {"url": route.request.url, "method": route.request.method}
                )
                await route.abort()
            else:
                await route.continue_()

        await env.context.route("**/*", guard)
        env.page.on("pageerror", lambda exc: errors.append(str(exc)))
        try:
            await env.page.get_by_label("E-posta", exact=True).fill(account["email"])
            await env.page.get_by_label("Parola", exact=True).fill(account["password"])
            await env.page.get_by_role("button", name="Giriş yap", exact=True).click()
            await env.page.wait_for_url("**/planning", timeout=20000)
        except PlaywrightError:
            raise RuntimeError("Fixture login failed; credentials omitted") from None
        await env.page.get_by_role(
            "checkbox", name="Sunumu hazırla plan öğesi bitti", exact=True
        ).wait_for()
        # Credentials are used only for fixture setup, before any model observation.
        del account
        for step in range(args.max_steps):
            if provider.calls >= provider.max_calls - 5:
                break
            observation = await env.observation()
            (output / "observations" / f"{step:02}.json").write_text(
                json.dumps(observation, ensure_ascii=False, indent=2)
            )
            await env.page.screenshot(
                path=output / "screenshots" / f"{step:02}.png", full_page=True
            )
            if step:
                await agent.feedback(observation["html"])
            await agent.perceive(observation["html"])
            # Bounded slow pass: preserve reflection, thought generation and real vector memory,
            # without upstream's continuous background loop consuming subscription indefinitely.
            if step == 0:
                await agent.reflect()
                await agent.wonder()
                await agent.memory.update()
            await agent.plan()
            action = await agent.act(observation)
            if action.get("action") in {"goto_url", "new_tab"} and not same_origin(
                action.get("url", "")
            ):
                raise RuntimeError("Agent attempted to leave the owned sandbox")
            if action.get("action") in {"raw_type", "mouse_click"}:
                raise RuntimeError(
                    "Unscoped input is disabled; use the upstream semantic targets"
                )
            print(
                f"{args.viewport}: step {step + 1}, action={action.get('action')}, Codex calls={provider.calls}",
                flush=True,
            )
            result = await env.step(json.dumps(action))
            actions.append(action)
            agent.memory.timestamp += 1
            task = await asyncio.to_thread(
                request_json, f"/api/tasks/{target['id']}", None, token
            )
            completed = env.page.locator(".r2-completed .r2-title").filter(
                has_text=target["title"]
            )
            shown = await completed.count() > 0 and await completed.first.is_visible()
            goal = task["state"] == "Completed" and shown
            scenario_evidence = None
            if scenario == "note":
                notes = await asyncio.to_thread(
                    request_json, "/api/notes?limit=100", None, token
                )
                matched = [
                    n
                    for n in notes["items"]
                    if n.get("title") == "Denetim notu"
                    and n.get("text") == "Cuma toplantısı için gündemi hazırla."
                ]
                goal = (
                    bool(matched)
                    and await env.page.get_by_text("Denetim notu", exact=True).count()
                    > 0
                )
                scenario_evidence = {"savedNotes": len(matched)}
            elif scenario == "project":
                projects = await asyncio.to_thread(
                    request_json, "/api/projects?limit=100", None, token
                )
                matched = [
                    p for p in projects["items"] if p.get("name") == "Yeni dönem"
                ]
                classification = await asyncio.to_thread(
                    request_json,
                    f"/api/tasks/{target['id']}/classification",
                    None,
                    token,
                )
                goal = (
                    bool(matched)
                    and classification["values"].get("projectId") == matched[0]["id"]
                    and await env.page.get_by_text("Sunumu hazırla", exact=True).count()
                    > 0
                )
                scenario_evidence = {
                    "savedProjects": len(matched),
                    "taskLinked": bool(matched)
                    and classification["values"].get("projectId") == matched[0]["id"],
                }
            elif scenario == "reminder":
                reminders = await asyncio.to_thread(
                    request_json, "/api/notifications/reminders?limit=100", None, token
                )
                matched = [
                    r
                    for r in reminders
                    if r.get("title") == "Su içmeyi hatırla"
                    and r.get("dueAt", "").startswith(tomorrow + "T11:30")
                    and not r.get("canceled")
                ]
                goal = (
                    bool(matched)
                    and await env.page.get_by_text(
                        "Su içmeyi hatırla", exact=True
                    ).count()
                    > 0
                )
                scenario_evidence = {
                    "savedCorrectReminders": len(matched),
                    "requestedLocalDate": tomorrow,
                    "requestedLocalTime": "14:30",
                }
            elif scenario == "routine":
                routines = await asyncio.to_thread(
                    request_json, "/api/recurrence-templates?limit=100", None, token
                )
                matched = [
                    r
                    for r in routines["items"]
                    if r.get("task", {}).get("title") == "Sabah yürüyüşü"
                    and r.get("rule", {}).get("frequency") == "Daily"
                ]
                goal = (
                    bool(matched)
                    and await env.page.get_by_text("Sabah yürüyüşü", exact=True).count()
                    > 0
                )
                scenario_evidence = {"savedDailyRoutines": len(matched)}
            evidence.append(
                {
                    "step": step,
                    "url": env.page.url,
                    "taskState": task["state"],
                    "visibleInCompleted": shown,
                    "screenshot": f"screenshots/{step:02}.png",
                    "scenarioEvidence": scenario_evidence,
                }
            )
            (output / "actions.json").write_text(
                json.dumps(actions, ensure_ascii=False, indent=2)
            )
            if goal or result.get("terminated"):
                break
    except Exception as exc:
        logger.exception("UXAgent session failed")
        error = f"{type(exc).__name__}: {exc}"
    finally:
        if getattr(env, "page", None):
            try:
                await env.page.screenshot(
                    path=output / "screenshots/final.png", full_page=True
                )
            except Exception:
                logger.exception("Could not save the final UX screenshot")
        try:
            await env.close()
        except Exception as exc:
            logger.exception("Could not close the UX browser")
            error = error or f"{type(exc).__name__}: {exc}"
    status = {
        "scenario": scenario,
        "viewport": args.viewport,
        "goalReached": goal,
        "steps": len(actions),
        "codexCalls": provider.calls,
        "maxSteps": args.max_steps,
        "maxCalls": args.max_calls,
        "error": error,
        "pageErrors": errors,
        "blockedRequests": blocked,
        "evidence": evidence,
        "persona": persona,
        "intent": intent,
        "upstreamRevision": "4d3b1f1c1fef93c5e2ea7d104153ea164ba1acbd",
        "images": manifest["images"],
        "embedding": "local BAAI/bge-small-en-v1.5",
        "slowPasses": 1,
        "liveCheckedProperty": True,
        "playwrightVersion": importlib.metadata.version("playwright"),
        "auth": "Codex ChatGPT subscription",
    }
    if not error and provider.calls < provider.max_calls:
        try:
            report = await provider.async_chat(
                [
                    {
                        "role": "system",
                        "content": "Türkçe bir UX araştırma raporu yaz. Bu tek bir simüle edilmiş kullanıcıdır; gerçek kullanıcı araştırması veya SUS puanı değildir. Yalnız sağlanan izlerdeki gözlemleri kullan. Uydurma kusur, istatistik veya başarı ekleme. Araç hatalarını ürün hatası gibi sunma. JSON: {summary: string, findings: [{title: string, severity: string, evidence: string, suggestion: string}]}. Sorun gözlenmediyse findings boş olabilir.",
                    },
                    {
                        "role": "user",
                        "content": json.dumps(
                            {
                                "run": status,
                                "actions": actions,
                                "memories": agent.format_memories(
                                    agent.memory.memories, False
                                ),
                            },
                            ensure_ascii=False,
                        ),
                    },
                ],
                json_mode=True,
            )
            (output / "report.json").write_text(report)
            status["codexCalls"] = provider.calls
        except Exception as exc:
            logger.exception("Could not produce the UX interpretation report")
            status["reportError"] = type(exc).__name__ + ": " + str(exc)
    (output / "result.json").write_text(
        json.dumps(status, ensure_ascii=False, indent=2)
    )
    print(
        json.dumps(
            {
                "output": str(output),
                "goalReached": goal,
                "steps": len(actions),
                "calls": provider.calls,
                "error": error,
            },
            ensure_ascii=False,
        ),
        flush=True,
    )
    return 1 if error else 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--viewport", choices=["desktop", "mobile"], default="desktop")
    parser.add_argument(
        "--scenario",
        choices=["completion", "note", "project", "reminder", "routine"],
        default="completion",
    )
    parser.add_argument("--max-steps", type=int, default=6, choices=range(1, 13))
    parser.add_argument("--max-calls", type=int, default=38, choices=range(10, 81))
    parser.add_argument(
        "--chromium",
        default="/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
    )
    sys.exit(asyncio.run(run(parser.parse_args())))
