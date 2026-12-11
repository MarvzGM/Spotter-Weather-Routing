"""Spotter layout options v2 — polished, maps-app style, real MapLibre map + real TomTom routes.
Only var(--token) and rem in CSS; map colours are read from the tokens at run time (no raw values)."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ASSETS = ROOT / "docs/design/weather-routing-design-assets"
OUT = ASSETS / "options"
TOKENS = "../../../../../frontend/src/shared/styles/tokens.css"
SAMPLE = json.loads((ASSETS / "routes-sample.json").read_text())["routes"]


def fmt_time(s):
    h, m = divmod(round(s / 60), 60)
    return f"{h} h {m:02d} min"


# Sample risk stretches per route (design sample only — real risk comes from the back end).
RISK = [  # (fraction start, fraction end, level)
    [(0, .30, "low"), (.30, .42, "moderate"), (.42, .58, "severe"), (.58, .70, "high"), (.70, 1, "low")],
    [(0, .45, "low"), (.45, .60, "moderate"), (.60, 1, "low")],
    [(0, .35, "low"), (.35, .55, "moderate"), (.55, .62, "high"), (.62, 1, "low")],
]
ROUTES = []
for i, r in enumerate(SAMPLE):
    ROUTES.append({"id": "abc"[i], "name": f"Route {'ABC'[i]}", "mi": f"{round(r['length_m'] / 1609.34):,} mi",
                   "time": fmt_time(r["time_s"]), "short": fmt_time(r["time_s"]).replace(" min", "").replace(" h ", " h "),
                   "delay_s": r["traffic_delay_s"] or 0, "coords": r["coords"], "risk": RISK[i]})
# Tags from the sample: A fastest but severe stretch; B safest; C longest.
META = {
    "a": {"via": "I-80 W", "tolls": True, "events": "1 crash · 3 road works", "line": "Clear to Omaha, severe gusts for 160 mi past North Platte, then clear to Denver.", "tags": ["Fastest"], "weather": ("severe", "Severe gusts 47 mph near North Platte · Fri 16:00"), "load": ("bad", "Too windy for 38,000 lb on 160 mi")},
    "b": {"via": "I-70 W", "tolls": True, "events": "5 road works", "line": "Clear all the way. Moderate rain near Topeka around 14:00.", "tags": ["Safest"], "weather": ("low", "No severe weather on the way"), "load": ("ok", "Safe for 38,000 lb")},
    "c": {"via": "I-90 W", "tolls": True, "events": "2 slow-downs · 1 road work", "line": "Clear to Sioux Falls, high winds for 70 mi around 19:00, then clear.", "tags": [], "weather": ("high", "High winds near Sioux Falls · Fri 19:00"), "load": ("ok", "Safe for 38,000 lb")},
}


def traffic(delay_s):
    if delay_s < 300:
        return "free", "No traffic delay"
    if delay_s < 1200:
        return "slow", f"+{round(delay_s / 60)} min traffic"
    return "heavy", f"+{round(delay_s / 60)} min heavy"


ICON = {
    "car": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11v6a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H8v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" fill="currentColor"/></svg>',
    "cloud": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18a4 4 0 0 1-.6-8 6 6 0 0 1 11.4 1.5A3.5 3.5 0 0 1 17.5 18z" fill="currentColor"/></svg>',
    "truck": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7zM7 18a1.5 1.5 0 1 0 0-.01M17 18a1.5 1.5 0 1 0 0-.01" fill="currentColor"/></svg>',
    "layers": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5zm-9 9l9 5 9-5M3 16l9 5 9-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    "nav": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l7 19-7-4-7 4z" fill="currentColor"/></svg>',
    "moon": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" fill="currentColor"/></svg>',
    "info": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    "share": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    "warn": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l10 18H2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v5M12 18v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    "edit": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
}

CSS = """
*{box-sizing:border-box}
body{margin:0;background:var(--surface-sunken);color:var(--color-text);font-family:var(--font-body);font-size:var(--text-body);line-height:var(--leading-body)}
.page{padding:var(--space-inset-lg);display:grid;gap:var(--space-inset-md)}
.head h1{margin:0;font-size:var(--text-h2);line-height:var(--leading-tight);font-weight:var(--font-weight-bold)}
.head p{margin:var(--space-inset-xs) 0 0;color:var(--color-text-muted);max-width:70ch}
.frames{display:flex;gap:var(--space-inset-lg);align-items:flex-start;flex-wrap:wrap}
.cap{font-size:var(--text-small);color:var(--color-text-muted);margin:0 0 var(--space-inset-xs);font-weight:var(--font-weight-medium)}
.frame{position:relative;overflow:hidden;border-radius:var(--radius-lg);box-shadow:var(--shadow-float);background:var(--surface-base);border:var(--line-thin) solid var(--color-line)}
.desk{width:var(--layout-frame-desktop);height:47.5rem}
.phone{width:var(--layout-frame-phone);height:52.75rem}
.map{position:absolute;inset:0}
.ui{position:absolute;inset:0;pointer-events:none}
.ui>*{pointer-events:auto}
.card{background:var(--surface-raised);border-radius:var(--radius-lg);box-shadow:var(--shadow-float);border:var(--line-thin) solid var(--color-line)}
.pad{padding:var(--space-inset-sm)}
.stack{display:grid;gap:var(--space-gap-sm)}
.row{display:flex;align-items:center;gap:var(--space-gap-sm)}
.grow{flex:1;min-width:0}
.muted{color:var(--color-text-muted)}
.small{font-size:var(--text-small)}
.b{font-weight:var(--font-weight-bold)}
.tile{width:2.5rem;height:2.5rem;border-radius:var(--radius-md);display:grid;place-items:center;background:var(--tint-accent);color:var(--accent);flex:none}
.tile svg,.ibtn svg,.fact svg,.bub svg,.btn svg{width:1.25rem;height:1.25rem}
.ibtn{width:var(--tap-min);height:var(--tap-min);border-radius:var(--radius-pill);display:grid;place-items:center;background:var(--surface-raised);color:var(--color-text);border:var(--line-thin) solid var(--color-line);box-shadow:var(--shadow-card);cursor:pointer;transition:transform var(--motion-hover)}
.ibtn:hover{transform:translateY(-0.0625rem)}
.ibtn[aria-pressed=true]{background:var(--accent);color:var(--btn-primary-fg);border-color:transparent}
.btn{min-height:var(--tap-min);padding:0 var(--space-inset-sm);border-radius:var(--radius-pill);border:var(--line-thin) solid var(--color-line);background:var(--surface-raised);color:var(--color-text);font:inherit;font-weight:var(--font-weight-medium);cursor:pointer;display:inline-flex;align-items:center;gap:0.5rem;transition:transform var(--motion-hover),box-shadow var(--motion-hover)}
.btn.primary{background:var(--accent);color:var(--btn-primary-fg);border-color:transparent;font-weight:var(--font-weight-bold);box-shadow:var(--shadow-card)}
.btn:hover{transform:translateY(-0.0625rem)}
.btn:active,.ibtn:active{transform:translateY(0)}
:is(.btn,.ibtn,.rc,.bub):focus-visible{outline:0.1875rem solid var(--color-focus);outline-offset:0.125rem}
.trip{display:flex;align-items:center;gap:var(--space-gap-sm);padding:var(--space-inset-xs) var(--space-inset-sm)}
.trip .t{font-weight:var(--font-weight-bold)}
.answer{display:grid;gap:0.25rem}
.answer .k{font-size:var(--text-small);color:var(--accent);font-weight:var(--font-weight-bold);letter-spacing:var(--tracking-wide);text-transform:uppercase}
.answer .h{font-size:var(--text-lead);font-weight:var(--font-weight-bold);line-height:var(--leading-tight)}
.rc{display:grid;gap:0.375rem;padding:var(--space-inset-sm);border-radius:var(--radius-md);border:var(--line-thin) solid var(--color-line);background:var(--surface-raised);cursor:pointer;transition:box-shadow var(--motion-hover),border-color var(--motion-hover)}
.rc:hover{box-shadow:var(--shadow-card)}
.rc[aria-selected=true]{border-color:var(--accent);box-shadow:0 0 0 0.0625rem var(--accent),var(--shadow-card)}
.rc .top{display:flex;align-items:baseline;gap:var(--space-gap-sm);flex-wrap:wrap}
.rc .time{font-size:var(--text-lead);font-weight:var(--font-weight-bold)}
.tag{font-size:var(--text-small);font-weight:var(--font-weight-bold);padding:0.0625rem 0.5rem;border-radius:var(--radius-pill);background:var(--tint-accent);color:var(--accent)}
.tag.good{background:color-mix(in srgb,var(--risk-low) 16%,transparent);color:var(--risk-low)}
.fact{display:flex;gap:0.5rem;align-items:flex-start;font-size:var(--text-small)}
.fact i{width:0.625rem;height:0.625rem;border-radius:var(--radius-pill);margin-top:0.375rem;flex:none}
.lv-low{background:var(--risk-low)}.lv-moderate{background:var(--risk-moderate)}.lv-high{background:var(--risk-high)}.lv-severe{background:var(--risk-severe)}.lv-notravel{background:var(--risk-notravel)}
.ok{background:var(--risk-low)}.bad{background:var(--risk-severe)}
.tf-free{color:var(--traffic-free)}.tf-slow{color:var(--traffic-slow)}.tf-heavy{color:var(--traffic-heavy)}
.bub{display:flex;align-items:center;gap:0.375rem;padding:0.25rem 0.625rem 0.25rem 0.5rem;border-radius:var(--radius-pill);background:var(--surface-raised);color:var(--color-text);box-shadow:var(--shadow-float);border:0.125rem solid var(--surface-raised);font-size:var(--text-small);font-weight:var(--font-weight-bold);cursor:pointer;white-space:nowrap;font-family:var(--font-body)}
.bub[aria-selected=true]{background:var(--accent);color:var(--btn-primary-fg);border-color:var(--accent)}
.bub[aria-selected=true] .tf-free,.bub[aria-selected=true] .tf-slow,.bub[aria-selected=true] .tf-heavy{color:var(--btn-primary-fg)}
.bub .tg{font-weight:var(--font-weight-medium);opacity:.85}
.strip{display:flex;height:0.5rem;border-radius:var(--radius-pill);overflow:hidden;gap:0.0625rem;background:var(--surface-raised)}
.strip i{display:block}
.evt{display:inline-flex;align-items:center;gap:0.375rem;color:var(--color-text-muted)}
.evt svg{width:1rem;height:1rem;color:var(--risk-moderate)}
.layers{display:grid;gap:var(--space-gap-sm)}
.legend{display:flex;gap:var(--space-gap-sm);flex-wrap:wrap;font-size:var(--text-small)}
.legend span{display:inline-flex;align-items:center;gap:0.25rem}
.legend i{width:0.875rem;height:0.25rem;border-radius:var(--radius-pill)}
.slider{display:flex;align-items:center;gap:var(--space-gap-sm)}
.slider input{flex:1;accent-color:var(--accent);min-height:var(--tap-min)}
.sheet{position:absolute;left:0;right:0;bottom:0;border-radius:var(--radius-lg) var(--radius-lg) 0 0;background:var(--surface-raised);box-shadow:var(--shadow-float);padding:var(--space-inset-xs) var(--space-inset-sm) var(--space-inset-sm);display:grid;gap:var(--space-gap-sm)}
.grab{width:2.5rem;height:0.3125rem;border-radius:var(--radius-pill);background:var(--color-line);justify-self:center;margin:0.25rem 0}
.scroll{overflow:auto}
.hide{display:none!important}
.drive{display:grid;gap:0.25rem}
.drive .big{font-size:var(--text-h2);font-weight:var(--font-weight-bold);line-height:var(--leading-tight)}
.maplibregl-ctrl-attrib{font-size:var(--text-small)}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
"""


def bubble_html(r):
    m = META[r["id"]]
    kind, word = traffic(r["delay_s"])
    tag = " · ".join(t for t in m["tags"] if t != "Recommended")
    tag = f'<span class="tg">{tag}</span>' if tag else ""
    return (f'<button class="bub" data-route="{r["id"]}" aria-selected="{str(r["id"] == "b").lower()}">'
            f'<span>{r["short"]}</span><span class="tf-{kind}" title="{word}">{ICON["car"]}</span>{tag}</button>')


def strip(r):
    return ('<div class="strip" role="img" aria-label="Weather along the route, start to finish">' + "".join(
        f'<i class="lv-{lv}" style="flex:{round((b - a) * 100)}"></i>' for a, b, lv in r["risk"]) + '</div>')


def summary(r):
    m = META[r["id"]]
    note = " · Has tolls" if m["tolls"] else ""
    return (f'<div class="muted small b">via {m["via"]}{note}</div>{strip(r)}<div class="small">{m["line"]}</div>'
            f'<div class="evt small"><span>{ICON["warn"]}</span>{m["events"]}</div>')


def route_card(r, compact=False):
    m = META[r["id"]]
    kind, word = traffic(r["delay_s"])
    tags = "".join(f'<span class="tag{" good" if t == "Safest" else ""}">{t}</span>' for t in m["tags"])
    wl, wt = m["weather"]
    ll, lt = m["load"]
    facts = (f'<div class="fact"><i class="{ll}"></i><span>{lt}</span></div>'
             f'<div class="fact"><span class="tf-{kind}">{ICON["car"]}</span><span>{word}</span></div>')
    return (f'<div class="rc" role="option" tabindex="0" data-route="{r["id"]}" aria-selected="{str(r["id"] == "b").lower()}">'
            f'<div class="top"><span class="time">{r["time"]}</span><span class="muted small">{r["mi"]}</span>{tags}</div>'
            f'{summary(r) if not compact else ""}{"" if compact else facts}</div>')


def trip_bar():
    return (f'<div class="card trip" data-part="2"><div class="tile">{ICON["truck"]}</div><div class="grow"><div class="t">Chicago → Denver</div>'
            f'<div class="muted small">Leave Fri 12 Dec 08:00 · 38,000 lb</div></div>'
            f'<button class="ibtn" aria-label="Edit trip">{ICON["edit"]}</button></div>')


def answer():
    b = ROUTES[1]
    return ('<div class="answer" data-part="3"><span class="k">Recommended</span><span class="h">Take Route B, via I-70 W</span>'
            f'{strip(b)}<span class="small">{META["b"]["line"]}</span>'
            '<span class="muted small">Safe for your load · 2 h 35 min longer than A · Has tolls</span></div>')


def map_buttons(extra="", top="var(--space-inset-sm)"):
    return (f'<div class="stack" data-part="1" style="position:absolute;right:var(--space-inset-sm);top:{top}">'
            f'<button class="ibtn" data-layers aria-label="Map layers" aria-pressed="false">{ICON["layers"]}</button>'
            f'<button class="ibtn" data-theme-toggle aria-label="Switch light or dark">{ICON["moon"]}</button>'
            f'<button class="ibtn" data-rules aria-label="How risk is scored">{ICON["info"]}</button>{extra}</div>')


def layers_panel(pos):
    return (f'<div class="card pad layers hide" data-part="7" data-layers-panel style="position:absolute;{pos}">'
            '<div class="b">Map layers</div>'
            '<label class="row small"><input type="checkbox" data-heat> Weather over time (0–48 h)</label>'
            '<label class="row small"><input type="checkbox" data-traffic-view> Colour lines by traffic</label>'
            '<div class="legend" aria-label="Weather risk colours">'
            '<span><i class="lv-low"></i>Low</span><span><i class="lv-moderate"></i>Moderate</span><span><i class="lv-high"></i>High</span>'
            '<span><i class="lv-severe"></i>Severe</span><span><i class="lv-notravel"></i>No travel</span></div>'
            '<div class="slider hide" data-slider><input type="range" min="0" max="48" value="8" aria-label="Hours after departure" data-hour>'
            '<span class="small b" data-when>Fri 16:00 (+8 h)</span></div></div>')


def cards():
    return "".join(route_card(r) for r in ROUTES)


def start_btn():
    return f'<button class="btn primary" data-start>{ICON["nav"]} Start</button>'


def share_btn():
    return f'<button class="btn" data-part="8" data-share>{ICON["share"]} Share</button>'


OPTIONS = {
    "a": ("Apple Maps panel",
          "Like Apple Maps on a Mac: one floating panel on the left holds the trip, the answer and three route cards. Phone: a bottom sheet that peeks with the answer.",
          lambda: f'<div class="ui">{map_buttons()}{layers_panel("right:4.5rem;top:var(--space-inset-sm);width:20rem")}'
                  f'<div class="card stack pad scroll" data-dock="left" style="position:absolute;left:var(--space-inset-sm);top:var(--space-inset-sm);bottom:var(--space-inset-sm);width:var(--layout-panel)">'
                  f'{trip_bar()}{answer()}<div class="stack" role="listbox">{cards()}</div><div class="row">{start_btn()}{share_btn()}</div></div></div>',
          lambda: f'<div class="ui">{map_buttons(top="7.25rem")}{layers_panel("right:4.5rem;top:7.25rem;left:var(--space-inset-sm)")}'
                  f'<div data-dock="top" style="position:absolute;left:var(--space-inset-sm);right:var(--space-inset-sm);top:var(--space-inset-sm)">{trip_bar()}</div>'
                  f'<div class="sheet scroll" data-dock="bottom" style="max-height:40%"><div class="grab"></div>{answer()}<div class="row">{start_btn()}{share_btn()}</div><div class="stack" role="listbox">{cards()}</div></div></div>'),
    "b": ("Google Maps strip",
          "Like Google Maps: the trip sits in a card on top, the routes are bubbles on the map, and the route cards slide along the bottom. The map stays the biggest thing.",
          lambda: f'<div class="ui">{map_buttons()}{layers_panel("right:4.5rem;top:var(--space-inset-sm);width:20rem")}'
                  f'<div class="stack" data-dock="left" style="position:absolute;left:var(--space-inset-sm);top:var(--space-inset-sm);width:var(--layout-panel)">{trip_bar()}<div class="card pad">{answer()}</div></div>'
                  f'<div class="row" role="listbox" data-dock="bottom" style="position:absolute;left:var(--space-inset-sm);right:var(--space-inset-sm);bottom:var(--space-inset-sm);align-items:stretch">'
                  + "".join(f'<div class="card grow">{route_card(r)}</div>' for r in ROUTES) +
                  f'<div class="card pad stack" style="justify-content:center">{start_btn()}{share_btn()}</div></div></div>',
          lambda: f'<div class="ui">{map_buttons(top="7.25rem")}{layers_panel("right:4.5rem;top:7.25rem;left:var(--space-inset-sm)")}'
                  f'<div data-dock="top" style="position:absolute;left:var(--space-inset-sm);right:var(--space-inset-sm);top:var(--space-inset-sm)">{trip_bar()}</div>'
                  f'<div class="sheet scroll" data-dock="bottom" style="max-height:40%"><div class="grab"></div>{answer()}<div class="row scroll" role="listbox" style="align-items:stretch">'
                  + "".join(f'<div style="min-width:15rem">{route_card(r)}</div>' for r in ROUTES) +
                  f'</div><div class="row">{start_btn()}{share_btn()}</div></div></div>'),
    "c": ("Answer first, calm",
          "The quietest: one answer card and three bubbles. Everything else (route details, layers) opens only when you tap. Best for glancing.",
          lambda: f'<div class="ui">{map_buttons()}{layers_panel("right:4.5rem;top:var(--space-inset-sm);width:20rem")}'
                  f'<div style="position:absolute;left:var(--space-inset-sm);top:var(--space-inset-sm);width:var(--layout-panel)">{trip_bar()}</div>'
                  f'<div class="card pad stack" data-dock="bottom" data-answer style="position:absolute;left:50%;transform:translateX(-50%);bottom:var(--space-inset-md);width:30rem;transition:left var(--motion-reveal),transform var(--motion-reveal)">'
                  f'{answer()}<div class="row">{start_btn()}<button class="btn" data-details aria-expanded="false">Compare routes</button>{share_btn()}</div></div>'
                  f'<div class="card pad stack scroll hide" data-details-panel data-part="4" data-dock="left" role="listbox" style="position:absolute;left:var(--space-inset-sm);top:6.25rem;bottom:var(--space-inset-sm);width:var(--layout-panel)">{cards()}</div></div>',
          lambda: f'<div class="ui">{map_buttons(top="7.25rem")}{layers_panel("right:4.5rem;top:7.25rem;left:var(--space-inset-sm)")}'
                  f'<div data-dock="top" style="position:absolute;left:var(--space-inset-sm);right:var(--space-inset-sm);top:var(--space-inset-sm)">{trip_bar()}</div>'
                  f'<div class="sheet scroll" data-dock="bottom" style="max-height:70%"><div class="grab"></div>{answer()}<div class="row">{start_btn()}<button class="btn" data-details aria-expanded="false">Compare</button></div>'
                  f'<div class="stack hide" data-part="4" data-details-panel role="listbox">{cards()}</div></div></div>'),
    "d": ("Compare column",
          "For dispatchers: the three routes sit side by side in a column on the right, each with its weather, load and traffic line, so the comparison is always visible.",
          lambda: f'<div class="ui">{map_buttons("")}{layers_panel("right:28rem;top:var(--space-inset-sm);width:20rem")}'
                  f'<div style="position:absolute;left:var(--space-inset-sm);top:var(--space-inset-sm);width:var(--layout-panel)">{trip_bar()}</div>'
                  f'<div class="card pad stack scroll" data-dock="right" style="position:absolute;right:4.5rem;top:var(--space-inset-sm);bottom:var(--space-inset-sm);width:23rem">'
                  f'{answer()}<div class="stack" role="listbox">{cards()}</div><div class="row">{start_btn()}{share_btn()}</div></div></div>',
          lambda: f'<div class="ui">{map_buttons(top="7.25rem")}{layers_panel("right:4.5rem;top:7.25rem;left:var(--space-inset-sm)")}'
                  f'<div data-dock="top" style="position:absolute;left:var(--space-inset-sm);right:var(--space-inset-sm);top:var(--space-inset-sm)">{trip_bar()}</div>'
                  f'<div class="sheet scroll" data-dock="bottom" style="max-height:40%"><div class="grab"></div>{answer()}<div class="stack" role="listbox">{cards()}</div><div class="row">{start_btn()}</div></div></div>'),
    "e": ("Drive-ready",
          "Built around the drive: a big answer card at the bottom with Start, and the GPS view one tap away (big text: time left and the next risk ahead).",
          lambda: f'<div class="ui">{map_buttons()}{layers_panel("right:4.5rem;top:var(--space-inset-sm);width:20rem")}'
                  f'<div style="position:absolute;left:var(--space-inset-sm);top:var(--space-inset-sm);width:var(--layout-panel)">{trip_bar()}</div>'
                  f'<div class="card pad row" data-dock="bottom" style="position:absolute;left:var(--space-inset-sm);right:4.5rem;bottom:var(--space-inset-sm);align-items:center">'
                  f'<div style="width:22rem">{answer()}</div><div class="row grow" role="listbox" style="align-items:stretch">' + "".join(f'<div class="grow">{route_card(r, True)}</div>' for r in ROUTES) + f'</div>{start_btn()}</div>'
                  f'<div class="card pad drive hide" data-drive style="position:absolute;left:var(--space-inset-sm);top:6rem;width:var(--layout-panel)">'
                  f'<span class="muted small">Time left</span><span class="big">11 h 52 min</span><div class="fact"><i class="lv-high"></i><span>High winds in 40 mi · about 14:20. Rest area in 22 mi.</span></div></div></div>',
          lambda: f'<div class="ui">{map_buttons(top="7.25rem")}{layers_panel("right:4.5rem;top:7.25rem;left:var(--space-inset-sm)")}'
                  f'<div data-dock="top" style="position:absolute;left:var(--space-inset-sm);right:var(--space-inset-sm);top:var(--space-inset-sm)">{trip_bar()}</div>'
                  f'<div class="card pad drive hide" data-drive style="position:absolute;left:var(--space-inset-sm);right:var(--space-inset-sm);top:5.5rem">'
                  f'<span class="muted small">Time left</span><span class="big">11 h 52 min</span><div class="fact"><i class="lv-high"></i><span>High winds in 40 mi · about 14:20</span></div></div>'
                  f'<div class="sheet scroll" data-dock="bottom" style="max-height:40%"><div class="grab"></div>{answer()}<div class="stack" role="listbox">' + "".join(route_card(r, True) for r in ROUTES) + f'</div>{start_btn()}</div></div>'),
}

JS = """
<script type="module">
import * as maplibregl from "../../../../../frontend/node_modules/maplibre-gl/dist/maplibre-gl.mjs";
const ROUTES = __ROUTES__;
const STYLE = {light:'https://tiles.openfreemap.org/styles/positron', dark:'https://tiles.openfreemap.org/styles/dark'};
const tok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function interp(c, f){ // point at fraction f along coords (planar, design sample only)
  const d=[0]; for(let i=1;i<c.length;i++){d.push(d[i-1]+Math.hypot(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1]));}
  const t=f*d[d.length-1]; let i=1; while(i<d.length-1&&d[i]<t)i++;
  const k=(t-d[i-1])/((d[i]-d[i-1])||1); return [c[i-1][0]+k*(c[i][0]-c[i-1][0]), c[i-1][1]+k*(c[i][1]-c[i-1][1])];
}
function slice(c, a, b){ const n=c.length-1; const s=Math.floor(a*n), e=Math.ceil(b*n); return c.slice(s, Math.max(e+1, s+2)); }
function features(){
  const out=[]; ROUTES.forEach(r=>r.risk.forEach(([a,b,lv])=>out.push({type:'Feature',properties:{route:r.id,risk:lv},geometry:{type:'LineString',coordinates:slice(r.coords,a,b)}})));
  return {type:'FeatureCollection',features:out};
}
function heat(){ // sample weather cells around the severe stretch (design only)
  const pts=[]; const c=ROUTES[0].coords; for(let f=.3;f<=.75;f+=.01){const p=interp(c,f); for(let j=-3;j<=3;j++){pts.push({type:'Feature',properties:{w:Math.max(0,1-Math.abs(f-.5)*3-Math.abs(j)*.12)},geometry:{type:'Point',coordinates:[p[0]+j*.25,p[1]+j*.12]}});}}
  return {type:'FeatureCollection',features:pts};
}
const RISKC = () => ['match',['get','risk'],'low',tok('--risk-low'),'moderate',tok('--risk-moderate'),'high',tok('--risk-high'),'severe',tok('--risk-severe'),tok('--risk-notravel')];
window.__maps=[];
function addLayers(map, st){
  map.addSource('routes',{type:'geojson',data:features()});
  map.addSource('heat',{type:'geojson',data:heat()});
  map.addLayer({id:'heat',type:'heatmap',source:'heat',layout:{visibility:st.heat?'visible':'none'},paint:{'heatmap-weight':['get','w'],'heatmap-radius':28,'heatmap-opacity':.55,
    'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,'rgba(0,0,0,0)',.3,tok('--risk-moderate'),.6,tok('--risk-high'),.9,tok('--risk-severe')]}});
  const sel=['==',['get','route'],st.sel];
  map.addLayer({id:'casing',type:'line',source:'routes',layout:{'line-join':'round','line-cap':'round','line-sort-key':['case',sel,1,0]},paint:{'line-color':tok('--surface-raised'),'line-width':['case',sel,11,7],'line-opacity':['case',sel,1,.85]}});
  map.addLayer({id:'line',type:'line',source:'routes',layout:{'line-join':'round','line-cap':'round','line-sort-key':['case',sel,1,0]},
    paint:{'line-color': st.traffic ? tok('--traffic-free') : RISKC(),'line-width':['case',sel,6,3.5],'line-opacity':['case',sel,1,.55]}});
  map.addLayer({id:'hit',type:'line',source:'routes',paint:{'line-color':'rgba(0,0,0,0)','line-width':18}});
}
function setup(frame){
  const st={sel:'b',heat:false,traffic:false,theme:document.documentElement.dataset.theme||'light'};
  const el=frame.querySelector('.map');
  const fr=frame.getBoundingClientRect();
  const padNow=()=>{const pad={top:30,bottom:30,left:30,right:80};
  frame.querySelectorAll('[data-dock]').forEach(d=>{if(!d.offsetParent)return;const b=d.getBoundingClientRect(),k=d.dataset.dock;
    if(k==='left')pad.left=Math.max(pad.left,b.right-fr.left+30); if(k==='right')pad.right=Math.max(pad.right,fr.right-b.left+30);
    if(k==='bottom')pad.bottom=Math.max(pad.bottom,fr.bottom-b.top+30); if(k==='top')pad.top=Math.max(pad.top,b.bottom-fr.top+40);}); return pad;}; const pad=padNow();
  const all=ROUTES.flatMap(r=>r.coords), bb=[[Math.min(...all.map(c=>c[0])),Math.min(...all.map(c=>c[1]))],[Math.max(...all.map(c=>c[0])),Math.max(...all.map(c=>c[1]))]];
  const map=new maplibregl.Map({container:el,style:STYLE[st.theme==='dark'?'dark':'light'],bounds:bb,fitBoundsOptions:{padding:pad},attributionControl:{compact:true}});
  map.on('load',()=>{const a=el.querySelector('.maplibregl-ctrl-attrib');a&&a.classList.remove('maplibregl-compact-show');const br=el.querySelector('.maplibregl-ctrl-bottom-right');if(br)br.style.bottom=Math.max(0,pad.bottom-30)+'px';});
  window.__maps.push(map);
  map.on('load',()=>addLayers(map,st));
  const docks=[...frame.querySelectorAll('.ui .card,.ui .stack,.ui .sheet')].filter(d=>d.offsetParent).map(d=>d.getBoundingClientRect());
  function free(p){const q=map.project(p),x=fr.left+q.x,y=fr.top+q.y; if(x<fr.left+60||x>fr.right-60||y<fr.top+40||y>fr.bottom-40)return false; return !docks.some(b=>x>b.left-70&&x<b.right+70&&y>b.top-30&&y<b.bottom+30);}
  map.on('load',()=>ROUTES.forEach(r=>{const b=frame.querySelector('template[data-bub="'+r.id+'"]').content.firstElementChild.cloneNode(true);
    const cand=[]; for(let t=.15;t<=.85;t+=.05){const p=interp(r.coords,t); cand.push([Math.min(...ROUTES.filter(o=>o.id!==r.id).flatMap(o=>o.coords).map(c=>Math.hypot(c[0]-p[0],c[1]-p[1]))),p]);}
    cand.sort((a,b)=>b[0]-a[0]); const pick=(cand.find(c=>free(c[1]))||cand[0])[1];
    new maplibregl.Marker({element:b,anchor:'bottom'}).setLngLat(pick).addTo(map); b.addEventListener('click',()=>select(r.id));}));
  function select(id){st.sel=id; frame.querySelectorAll('[data-route]').forEach(e=>e.setAttribute('aria-selected',e.dataset.route===id));
    if(map.getLayer('line')){const sel=['==',['get','route'],id];['casing','line'].forEach(l=>map.setLayoutProperty(l,'line-sort-key',['case',sel,1,0]));
      map.setPaintProperty('casing','line-width',['case',sel,11,7]);map.setPaintProperty('line','line-width',['case',sel,6,3.5]);map.setPaintProperty('line','line-opacity',['case',sel,1,.55]);}}
  map.on('click','hit',e=>select(e.features[0].properties.route));
  map.on('mouseenter','hit',()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave','hit',()=>map.getCanvas().style.cursor='');
  frame.querySelectorAll('.rc[data-route]').forEach(e=>{e.addEventListener('click',()=>select(e.dataset.route));e.addEventListener('keydown',k=>{if(k.key==='Enter'||k.key===' '){k.preventDefault();select(e.dataset.route)}})});
  const lp=frame.querySelector('[data-layers-panel]'), lb=frame.querySelector('[data-layers]');
  lb.addEventListener('click',()=>{const on=lp.classList.toggle('hide')===false;lb.setAttribute('aria-pressed',on)});
  frame.querySelector('[data-heat]').addEventListener('change',e=>{st.heat=e.target.checked;map.setLayoutProperty('heat','visibility',st.heat?'visible':'none');frame.querySelector('[data-slider]').classList.toggle('hide',!st.heat)});
  frame.querySelector('[data-traffic-view]').addEventListener('change',e=>{st.traffic=e.target.checked;map.setPaintProperty('line','line-color',st.traffic?tok('--traffic-free'):RISKC())});
  const h=frame.querySelector('[data-hour]'),w=frame.querySelector('[data-when]');
  h.addEventListener('input',()=>{const t=8+(+h.value),d=['Fri','Sat','Sun'][Math.floor(t/24)];w.textContent=d+' '+String(t%24).padStart(2,'0')+':00 (+'+h.value+' h)';
    map.setPaintProperty('heat','heatmap-intensity',.6+.8*Math.sin(+h.value/48*Math.PI));});
  frame.querySelectorAll('[data-details]').forEach(b=>b.addEventListener('click',()=>{const open=frame.querySelector('[data-details-panel]').classList.toggle('hide')===false;
    b.setAttribute('aria-expanded',open); const ans=frame.querySelector('.desk [data-answer]')||(frame.classList.contains('desk')?frame.querySelector('[data-answer]'):null);
    if(frame.classList.contains('phone')){const st=frame.querySelector('[data-layers]').parentElement; st.classList.toggle('hide',open); frame.querySelector('[data-layers-panel]').classList.add('hide');}
    if(ans){ans.style.left=open?'calc(var(--layout-panel) + 2rem)':'50%';ans.style.transform=open?'none':'translateX(-50%)';}
    const p=padNow(); map.fitBounds(bb,{padding:p,duration:400}); const br=el.querySelector('.maplibregl-ctrl-bottom-right'); if(br)br.style.bottom=Math.max(0,p.bottom-30)+'px';}));
  frame.querySelectorAll('[data-start]').forEach(b=>b.addEventListener('click',()=>{const d=frame.querySelector('[data-drive]'); if(d){d.classList.toggle('hide')} b.lastChild.textContent=b.lastChild.textContent.trim()==='Start'?' End':' Start';}));
  frame.querySelectorAll('[data-share]').forEach(b=>b.addEventListener('click',()=>{b.lastChild.textContent=' Link copied';setTimeout(()=>b.lastChild.textContent=' Share',1500)}));
  frame.querySelectorAll('[data-rules]').forEach(b=>b.addEventListener('click',()=>alert('How risk is scored — opens the rules dialog (drawn on the canvas).')));
  frame.querySelector('[data-theme-toggle]').addEventListener('click',()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';
    window.__maps.forEach(m=>{m.setStyle(STYLE[dark?'dark':'light'],{diff:false});m.once('style.load',()=>addLayers(m,m.__st));});});
  map.__st=st;
}
const q=new URLSearchParams(location.search); if(q.get('mode')==='dark')document.documentElement.dataset.theme='dark';
document.querySelectorAll('.frame').forEach(setup);
</script>
"""

for oid, (name, blurb, desk, phone) in OPTIONS.items():
    d = OUT / oid
    d.mkdir(parents=True, exist_ok=True)
    tpl = "".join(f'<template data-bub="{r["id"]}">{bubble_html(r)}</template>' for r in ROUTES)
    left = {"a": 440, "b": 440, "c": 40, "d": 40, "e": 40}[oid]
    right = {"d": 460}.get(oid, 80)
    routes_js = json.dumps([{k: r[k] for k in ("id", "coords", "risk")} for r in ROUTES])
    html = (f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<title>Option {oid.upper()} · {name}</title><link rel="stylesheet" href="../../../../../frontend/node_modules/maplibre-gl/dist/maplibre-gl.css">'
            f'<link rel="stylesheet" href="{TOKENS}"><style>{CSS}</style></head><body><main class="page">'
            f'<div class="head"><h1>Option {oid.upper()} · {name}</h1><p>{blurb}</p></div><div class="frames">'
            f'<div><p class="cap">Desktop · 1280 wide</p><div class="frame desk" data-left="{left}" data-right="{right}"><div class="map" data-part="6"></div>{desk()}{tpl}</div></div>'
            f'<div><p class="cap">Phone · 390 wide</p><div class="frame phone"><div class="map"></div>{re.sub(r' data-part="[0-9]+"', '', phone())}{tpl}</div></div>'
            f'</div></main>{JS.replace("__ROUTES__", routes_js)}</body></html>')
    (d / "index.html").write_text(html)
    print(d / "index.html")
