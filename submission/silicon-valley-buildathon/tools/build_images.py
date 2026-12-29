#!/usr/bin/env python3
"""Build the Devpost thumbnail and gallery for Commando.

Run from the repo root:  python3 submission/silicon-valley-buildathon/tools/build_images.py [name...]
Needs ffmpeg and Google Chrome. Writes images/*.png (2400x1600, 3:2) and youtube-thumbnail.png (16:9).

screens/ are frames of the original app recording (24 Dec 2026), except plan-new-design.png, which is the
redesigned page rendered with sample data. Charts read docs/validation/*.json, so they cannot drift from the results.
"""
import html, json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(HERE))
SCREENS, OUT = os.path.join(HERE, "screens"), os.path.join(HERE, "images")
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
TMP, ONLY, esc = tempfile.mkdtemp(), set(sys.argv[1:]), html.escape
F = json.load(open(f"{ROOT}/docs/validation/results.json"))
A = json.load(open(f"{ROOT}/docs/validation/agents.json")) if os.path.exists(f"{ROOT}/docs/validation/agents.json") else None
PAPER, INK, MUTED, YELLOW, GREEN, RED = "#F3F4F0", "#0F1411", "#48524C", "#FFE25A", "#14804A", "#B4472F"

CSS = f"""
@font-face {{ font-family: 'DM'; src: url('file://{HERE}/tools/dm-sans.woff2') format('woff2'); font-weight: 100 1000; }}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ width: 100vw; height: 100vh; overflow: hidden; background: {PAPER}; color: {INK}; font-family: 'DM', 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased; }}
body {{ padding: 44px 52px 36px; display: flex; flex-direction: column; }}
.top {{ display: flex; justify-content: space-between; align-items: flex-start; gap: 30px; }}
.kicker {{ font-weight: 700; font-size: 20px; color: {GREEN}; }}
.cap {{ font-weight: 800; font-size: 50px; letter-spacing: -.04em; line-height: 1.04; margin-top: 8px; }}
.sub {{ font-size: 25px; color: {MUTED}; line-height: 1.35; margin-top: 12px; max-width: 960px; }}
.stage {{ flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; margin-top: 22px; }}
.stage img {{ max-width: 100%; max-height: 100%; min-height: 0; border-radius: 14px; box-shadow: 0 18px 50px rgba(15,20,17,.24); display: block; }}
.foot {{ font-size: 18px; color: {MUTED}; margin-top: 18px; }}
.hl {{ background: linear-gradient(transparent 58%, {YELLOW} 58%, {YELLOW} 92%, transparent 92%); }}
.card {{ background: #fff; border-radius: 16px; box-shadow: 0 8px 30px rgba(15,20,17,.09); }}
"""


def crop(name, x0, y0, x1, y1):
    out = os.path.join(TMP, f"{name}-{x0}-{y0}.png")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{SCREENS}/{name}.png", "-vf", f"crop={x1-x0}:{y1-y0}:{x0}:{y0}", "-frames:v", "1", out], check=True)
    return "file://" + out


def render(name, body, css="", size=(1200, 800)):
    if ONLY and name not in ONLY:
        return
    src, out = f"{TMP}/{name}.html", f"{OUT}/{name}.png"
    open(src, "w").write(f"<!doctype html><meta charset='utf-8'><style>{CSS}{css}</style><body>{body}</body>")
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2", f"--window-size={size[0]},{size[1]}",
                    "--virtual-time-budget=3000", "--allow-file-access-from-files", f"--user-data-dir={TMP}/chrome", f"--screenshot={out}", "file://" + src], check=True, capture_output=True, timeout=60)
    print("wrote", os.path.relpath(out, ROOT))


def mark(size=34):
    return (f'<div style="display:flex;align-items:center;gap:.28em;font-weight:800;font-size:{size}px;letter-spacing:-.04em;line-height:1;white-space:nowrap">'
            f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" stroke="{INK}"/><path d="M7.5 12.5l3 3 6-7" stroke="{GREEN}"/></svg>Commando</div>')


def header(kicker, cap, sub=""):
    return f'<div class="top"><div><div class="kicker">{esc(kicker)}</div><div class="cap">{cap}</div>' + (f'<div class="sub">{sub}</div>' if sub else "") + f"</div>{mark()}</div>"


def shot(name, kicker, cap, sub, imgs, foot):
    render(name, header(kicker, cap, sub) + '<div class="stage">' + "".join(f'<img src="{i}">' for i in imgs) + f'</div><div class="foot">{esc(foot)}</div>')


REPLAY = "Real app recording · Apache Kafka 3.6 replayed from its public Jira, dates shifted · promised date, team and rates are examples"


def odds_card(pct, color, note, w):
    return (f'<div class="card" style="padding:26px 32px;width:{w}px"><div style="font-size:22px;color:{MUTED};font-weight:600">Chance of launching by Jan 22</div>'
            f'<div style="font-size:92px;font-weight:800;letter-spacing:-.05em;line-height:1;color:{color};margin-top:4px">{pct}</div><div style="font-size:21px;font-weight:600;margin-top:8px">{note}</div></div>')


def thumb(name, size, left, title):
    middle = (f'<div style="display:flex;align-items:center;gap:14px;font-size:22px;font-weight:700;padding-left:28px"><div style="width:4px;height:86px;background:{INK}"></div>'
              f'<div>Agents object. An arbiter picks.<br><span class="hl">You approve.</span></div></div>')
    render(name, f'<div style="display:grid;grid-template-columns:{left}px 1fr;height:100%;align-items:center"><div style="padding-left:64px">{mark(92)}'
           f'<div style="font-size:{title}px;font-weight:800;letter-spacing:-.045em;line-height:1.04;margin-top:40px">Know when your<br>software will<br><span class="hl">really ship.</span></div></div>'
           f'<div style="display:flex;flex-direction:column;gap:18px;padding-left:34px">{odds_card("42%", RED, "At risk", 400)}{middle}{odds_card("88%", GREEN, "After an approved plan", 400)}</div></div>', "body{padding:0;display:block}", size)


def problem():
    says = [("Manager", "“Probably.”"), ("Finance", "“What will it cost?”"), ("Sales", "“We already promised the 22nd.”"), ("Developer", "“Which tickets actually matter?”")]
    cards = "".join(f'<div class="card" style="padding:30px 34px"><div style="font-size:21px;color:{MUTED};font-weight:600">{w}</div><div style="font-size:36px;font-weight:700;letter-spacing:-.03em;line-height:1.15;margin-top:8px">{s}</div></div>' for w, s in says)
    render("01-the-problem", header("The problem", "“Will we launch on time?”<br>Four people. Four answers.") + f'<div style="display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:44px">{cards}</div>'
           f'<div style="margin-top:auto;font-size:34px;font-weight:700;letter-spacing:-.03em">The facts are already in Jira. <span class="hl">Nobody has put them together.</span></div>')


def forecasts():
    c, i = F["compared"], F["interval95"]
    pct = lambda x: f"{round(x*100)}%"
    rows = [("Spreadsheet", "work left ÷ average pace", "spreadsheet", "#A9B1AB"), ("Simulation only", "its “85% likely” date", "steady85", "#A9B1AB"), ("Commando", "its “85% likely” date", "closer85", GREEN)]
    bars = "".join(f'<div style="display:grid;grid-template-columns:270px 1fr;align-items:center;gap:20px;height:112px"><div><div style="font-size:29px;font-weight:800;letter-spacing:-.03em">{n}</div><div style="font-size:19px;color:{MUTED}">{s}</div></div>'
                   f'<div style="position:relative;height:66px;background:#E3E6DE;border-radius:10px"><div style="width:{c[k]*100}%;height:100%;background:{col};border-radius:10px"></div>'
                   f'<div style="position:absolute;{f'right:calc({100-c[k]*100}% + 18px);color:#fff' if c[k]>.5 else f'left:calc({c[k]*100}% + 14px)'};top:9px;font-size:40px;font-weight:800;letter-spacing:-.04em">{pct(c[k])}</div></div></div>' for n, s, k, col in rows)
    goal = f'<div style="position:absolute;left:calc(290px + (100% - 290px)*.85);top:-12px;bottom:-6px;border-left:3px dashed {INK}"><div style="position:absolute;bottom:100%;transform:translateX(-50%);white-space:nowrap;font-size:19px;font-weight:700;padding-bottom:6px">Goal: 85%</div></div>'
    render("07-tested-on-new-projects", header("The proof", "How often was the date met?", f'{c["n"]} forecasts on {c["releases"]} finished releases of {c["projects"]} Apache projects we never used to build it.')
           + f'<div style="position:relative;margin:auto 0">{bars}{goal}</div><div class="foot">Rules written before the test · Commando’s 95% range: {pct(i["closer85"][0])}–{pct(i["closer85"][1])} · Kafka, our demo, is not included</div>')


def agents():
    ok = [r for r in A["replays"] if r["status"] == "ok"]
    n, bad, pick = len(ok), sum(r["simplest"]["protected"] > 0 for r in ok), sum(r["pick"]["protected"] > 0 for r in ok)
    dots = lambda k, col: "".join(f'<div style="width:36px;height:36px;border-radius:50%;background:{col if j < k else "#DDE1D8"}"></div>' for j in range(n))
    def side(title, k, col):
        return (f'<div class="card" style="padding:34px 38px"><div style="font-size:26px;font-weight:700;letter-spacing:-.02em;height:66px;line-height:1.2">{title}</div><div style="font-size:104px;font-weight:800;letter-spacing:-.05em;line-height:1;color:{col}">{k}<span style="font-size:44px;color:{MUTED}"> of {n}</span></div>'
                f'<div style="display:flex;flex-wrap:wrap;gap:9px;margin-top:24px">{dots(k, col)}</div></div>')
    render("08-agents-protect-the-bugs", header("Do the agents matter?", "The easy cut drops real bugs.<br>Commando’s pick keeps them.", "Plans that would drop a bug or high-priority ticket:")
           + f'<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:auto 0">{side("Simplest plan: cut the lowest-priority tickets", bad, RED)}{side("The plan Commando recommends", pick, GREEN)}</div>'
           f'<div class="foot">Replays of recent Apache releases, counted from the ticket records · protecting bugs is a rule the Quality agent enforces, so 0 shows the rule works</div>')


def how():
    steps = [("Jira", "tickets and their full history", "#fff"), ("Forecast", "10,000 futures from real weekly pace", "#fff"), ("Agents", "Quality, Capacity, Cost and Commitment object", YELLOW), ("Arbiter", "picks one plan, keeps the objections", "#fff"), ("You", "approve, reject or undo", YELLOW), ("Every role", "sees the same numbers", "#fff")]
    boxes = "".join(f'<div class="card" style="background:{b};padding:26px 28px;height:178px"><div style="font-size:19px;font-weight:700;color:{MUTED}">{i}</div><div style="font-size:34px;font-weight:800;letter-spacing:-.035em;margin-top:4px">{t}</div><div style="font-size:21px;line-height:1.3;color:{MUTED};margin-top:4px">{s}</div></div>' for i, (t, s, b) in enumerate(steps, 1))
    render("09-how-it-works", header("How it works", "Rules decide. AI explains.<br>A person approves.") + f'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:22px;margin:auto 0">{boxes}</div>'
           f'<div style="font-size:25px;font-weight:600">AI only writes the explanation. <span class="hl">If it invents a number, its text is thrown away.</span></div>')


thumb("thumbnail", (1200, 800), 690, 66)
thumb("youtube-thumbnail", (1280, 720), 760, 72)
problem()
shot("02-start-from-real-jira", "1 · Import", "Start from your own Jira.", "Or replay a finished release and check Commando against what really happened.", [crop("import", 818, 690, 2356, 1524)], REPLAY)
shot("03-see-the-real-odds", "2 · Forecast", "Not “probably”. 42%.", "10,000 simulated futures, built from the team’s own weekly pace.", [crop("forecast", 340, 345, 2834, 1498)], REPLAY)
shot("04-agents-argue", "3 · Debate", "Every plan faces an argument.", "Quality catches 6 bugs in the easy cut. Commitment still objects to the pick, in the open.", [crop("agents", 345, 142, 2832, 1268)], REPLAY)
shot("05-you-decide", "4 · Decide", "Nothing moves until you approve.", "AI explains the pick in plain words. Code checks every number it writes.", [crop("why", 345, 858, 2832, 1320)], REPLAY)
shot("06-the-odds-move", "5 · Result", "42% becomes 88%.", "18 lower-priority tickets move out. Every bug stays in.", [crop("before", 345, 190, 2832, 472), crop("after", 340, 305, 2834, 590)], REPLAY)
forecasts()
if A:
    agents()
how()
shot("10-the-new-plan-page", "After the film", "One question, one screen.", "The odds, the plan and the objection, on one screen.", [crop("plan-new-design", 380, 425, 2420, 1400)], "Redesigned Plan page (27 Dec), shown with sample data")
