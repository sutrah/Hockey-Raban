"""Événements horodatés de HockeyFrance.TV (plateforme Live Arena) pour les matchs de D2 -> data/hftv/
Usage : py hftv.py           (télécharge les nouveaux matchs, puis affiche le bilan de couverture)
Données publiques (sans compte) : liste des diffusions + événements (buts, pénalités, changements de gardien...)
avec l'heure réelle de saisie ; position dans la vidéo ~= heure - streamStart."""
import json, os, sqlite3, sys, time, urllib.parse, urllib.request
from collections import Counter

API = "https://api.livearenasports.com/"
HDR = {"User-Agent": "Mozilla/5.0", "site-id": "FFHG", "x-site-id": "FFHG",
       "Origin": "https://www.hockeyfrance.tv", "Referer": "https://www.hockeyfrance.tv/"}
ICI = os.path.dirname(os.path.abspath(__file__))
OUT, DB = os.path.join(ICI, "data", "hftv"), os.path.join(ICI, "docs", "data", "d2.sqlite")


def get(path, **q):
    url = API + path + ("?" + urllib.parse.urlencode(q) if q else "")
    for essai in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HDR), timeout=60) as r:
                return json.loads(r.read().decode("utf-8") or "null")
        except Exception:
            if essai == 3: raise
            time.sleep(2 ** essai)


def diffusions(debut="2026-09-01T00:00:00.000Z"):
    """Toutes les diffusions FFHG terminées depuis le début de saison (par pages de 100)."""
    fin, tout = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()), []
    for page in range(200):
        lot = get("broadcast/", **{"page-index": page, "page-size": 100, "start-to": fin, "start-from": debut,
                                   "include-live": "false", "sort-column": "start", "sort-order": "Descending"})
        if not lot: break
        tout += lot
        if len(lot) < 100: break
        time.sleep(0.5)
    return tout


def main():
    os.makedirs(OUT, exist_ok=True)
    db = sqlite3.connect(DB)
    ids = {r[0] for r in db.execute("SELECT id FROM matchs WHERE saison=2027 AND phase='P' AND etat='T'")}
    bc = {}
    for b in diffusions():
        if b.get("extId", "").isdigit() and int(b["extId"]) in ids: bc[int(b["extId"])] = b
    for mid, b in sorted(bc.items()):
        f = os.path.join(OUT, f"{mid}.json")
        if os.path.exists(f) and "--force" not in sys.argv: continue
        ev = get("match-event", **{"broadcast-id": b["id"]}) or []
        json.dump({"broadcast": b, "events": ev}, open(f, "w", encoding="utf-8"), ensure_ascii=False)
        time.sleep(0.5)
    bilan(db, ids, bc)


def bilan(db, ids, bc):
    tot, typ = Counter(), Counter()
    print(f"Matchs de D2 joués cette saison : {len(ids)} ; diffusés sur HockeyFrance.TV : {len(bc)}")
    for mid in sorted(ids):
        f = os.path.join(OUT, f"{mid}.json")
        if not os.path.exists(f): continue
        ev = json.load(open(f, encoding="utf-8"))["events"]
        c = Counter(e["eventType"] for e in ev); typ.update(c)
        bf = db.execute("SELECT COUNT(*) FROM buts WHERE match_id=?", (mid,)).fetchone()[0]
        pf = db.execute("SELECT COUNT(*) FROM penalites WHERE match_id=?", (mid,)).fetchone()[0]
        tf = db.execute("SELECT COUNT(*) FROM tirs WHERE match_id=?", (mid,)).fetchone()[0]
        tot.update({"matchs": 1, "buts_ffhg": bf, "buts_tv": min(c["GOAL"], bf), "pen_ffhg": pf, "pen_tv": min(c["PENALTY"], pf),
                    "tirs_ffhg": tf, "tirs_tv": c["SHOT"] + c["SAVE"], "avec_evts": 1 if ev else 0})
    print("Types d'événements :", dict(typ))
    print(dict(tot))


if __name__ == "__main__":
    main()
