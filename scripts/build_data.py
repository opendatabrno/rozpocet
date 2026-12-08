#!/usr/bin/env python3
"""Sestaví data.json z otevřených dat MONITORu Státní pokladny (výkaz FIN 2-12 M, plnění rozpočtu ÚSC).

Skript se zeptá katalogu MONITORu, jaké měsíční extrakty existují, pro každý rok vezme ten nejnovější,
stáhne ho (zip, 15–30 MB) a vybere z něj řádky Statutárního města Brna. Stažené soubory si ukládá do
.cache/ (není v gitu), takže při dalším spuštění stahuje jen to, co je nové.

Výstup (částky v tis. Kč, vždy po konsolidaci, tj. bez převodů mezi vlastními účty a fondy města):
  ob    oblasti (oddíly odvětvového třídění)          s = krátký název, n = plný název
  yrs   roky, mes = poslední měsíc v datech za rok (12 = celý rok)
  sch   schválený rozpočet výdajů po oblastech, sk = skutečné výdaje po oblastech
  z     Kč z každých 1000 Kč skutečných výdajů
  prij  skutečné příjmy celkem (třídy 1–4), psch = schválené příjmy, pmes = měsíc příjmů
  infl  průměrná roční inflace ČSÚ v % (z data/inflace.csv), pro přepočet do stálých cen
Při jakékoli nesrovnalosti skončí chybou, takže se nikdy nezveřejní poškozená data.
"""
import csv, datetime, io, json, pathlib, re, sys, urllib.error, urllib.request, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
ICO = "44992785"                      # Statutární město Brno
FIRST_YEAR = 2010
API = "https://monitor.statnipokladna.gov.cz/api/transakcni-data?aktivni=true"
FILES = "https://monitor.statnipokladna.gov.cz/data/extrakty/csv/"

# oddíly odvětvového třídění (první dvě číslice paragrafu) -> řádek v grafech
ROWS = [  # (krátký název, plný název, oddíly)
    ("Doprava", "Doprava", ["22"]),
    ("Státní správa a samospráva", "Státní moc, státní správa, územní samospráva a politické strany", ["61"]),
    ("Kultura a církve", "Kultura, církve a sdělovací prostředky", ["33"]),
    ("Bydlení a komunální služby", "Bydlení, komunální služby a územní rozvoj", ["36"]),
    ("Školství", "Vzdělávání a školské služby", ["31", "32"]),
    ("Sport a volný čas", "Sport a zájmová činnost", ["34"]),
    ("Sociální služby", "Sociální služby a společné činnosti v sociálním zabezpečení a politice zaměstnanosti", ["43"]),
    ("Životní prostředí", "Ochrana životního prostředí", ["37"]),
    ("Vodní hospodářství", "Vodní hospodářství", ["23"]),
    ("Bezpečnost a pořádek", "Bezpečnost a veřejný pořádek", ["53"]),
    ("Finanční operace", "Finanční operace", ["63"]),
    ("Zdravotnictví", "Zdravotnictví", ["35"]),
    ("Ostatní činnosti", "Ostatní činnosti", ["64"]),
    ("Požární ochrana", "Požární ochrana a integrovaný záchranný systém", ["55"]),
    ("Průmysl a obchod", "Průmysl, stavebnictví, obchod a služby", ["21"]),
    ("Služby pro fyzické osoby", "Ostatní činnosti související se službami pro fyzické osoby", ["39"]),
    ("Výzkum a vývoj", "Ostatní výzkum a vývoj", ["38"]),
    ("Zemědělství a lesnictví", "Zemědělství, lesní hospodářství a rybářství", ["10"]),
    ("Jiné veřejné služby", "Jiné veřejné služby a činnosti", ["62"]),
    ("Dávky (jen 2010–2012)", "Dávky a podpory v sociálním zabezpečení (jen 2010–2012)", ["41"]),
    ("Mimo výběr (ostatní oddíly)", "Ostatní oddíly mimo výběr", []),
]
ODDIL = {o: k for k, r in enumerate(ROWS) for o in r[2]}
REM = len(ROWS) - 1
KNOWN_REM = {"24", "42", "51", "52", "54"}   # spoje, politika zaměstnanosti, obrana, krizové řízení: záměrně mimo výběr

# Konsolidace: převody mezi vlastními rozpočtovými účty a fondy města se v příjmech i výdajích
# vyskytují dvakrát, MONITOR je v souhrnných číslech nezapočítává. Výdaje: paragraf 6330.
# Příjmy: od 2015 paragraf 6330, do 2014 se tytéž převody účtovaly bez paragrafu (0000), proto i podle položky.
# Výjimkou jsou převody z hospodářské činnosti, z ostatních vlastních fondů a do sociálního fondu (4131, 4132, 5341, 5343),
# které jsou skutečným příjmem/výdajem rozpočtu.
KONS_PAR = "6330"
KONS_KEEP = {"4131", "4132", "5341", "5343"}
KONS_POL = {"4133", "4134", "4135", "4136", "4137", "4138", "4139"}


def konsolidace(par, pol):
    return (par == KONS_PAR and pol not in KONS_KEEP) or pol in KONS_POL


def log(*a):
    print(*a, flush=True)


def catalog():
    """{rok: [(měsíc, cesta k zipu, datum úpravy), ...]} – extrakty FIN 2-12 M (obce a kraje), nejnovější první."""
    with urllib.request.urlopen(API, timeout=60) as r:
        items = json.load(r)
    cat = {}
    for st in items:
        # FIN 2-12 M plnění rozpočtu ÚSC; od roku 2026 samostatná řada FinM2026 (jiná struktura souboru)
        if not str(st.get("extractDir") or "").startswith("FinM") or "MC" in st["extractDir"]:
            continue
        for e in st.get("dataExtracts") or []:
            if e.get("format") != "CSV" or not e.get("active", True) or not e.get("year") or not e.get("month"):
                continue
            y = int(e["year"])
            if y >= FIRST_YEAR:
                cat.setdefault(y, []).append((int(e["month"]), e["filenamePeriod"], str(e.get("modified") or "")))
    if not cat:
        sys.exit("Katalog MONITORu nevrátil žádné extrakty FIN 2-12 M; změnilo se API?")
    for v in cat.values():
        v.sort(reverse=True)
    return cat


def fetch(path, modified=""):
    """Stáhne extrakt do .cache/; datum úpravy v názvu zajistí, že se opravený extrakt stáhne znovu.
    Vrátí None, když soubor na serveru není (katalog občas uvádí neexistující soubor)."""
    CACHE.mkdir(exist_ok=True)
    f = CACHE / ((modified + "_" if modified else "") + path.replace("/", "_"))
    if not f.exists() or f.stat().st_size < 1000:
        log(f"  stahuji {path}")
        tmp = f.with_suffix(".part")
        try:
            with urllib.request.urlopen(FILES + path, timeout=600) as r, open(tmp, "wb") as o:
                while chunk := r.read(1 << 20):
                    o.write(chunk)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                log(f"  UPOZORNĚNÍ: {path} v katalogu je, ale na serveru chybí; zkouším starší měsíc")
                return None
            raise
        tmp.replace(f)
    return f


def newest(versions):
    """První (nejnovější) extrakt roku, který jde stáhnout: (měsíc, cesta, soubor)."""
    for mo, path, modified in versions:
        f = fetch(path, modified)
        if f:
            return mo, path, f
    sys.exit(f"Žádný z extraktů {[v[1] for v in versions]} nejde stáhnout")


def num(s):
    s = s.strip()
    if not s:
        return 0.0
    neg = s.endswith("-")
    v = float(s.rstrip("-").replace(",", "."))
    return -v if neg else v


def brno_rows(zpath):
    """Řádky Brna z tabulky rozpočtových příjmů a výdajů: (paragraf, položka, schváleno, skutečnost) v Kč."""
    with zipfile.ZipFile(zpath) as z:
        # od 2023 jsou v balíku i soubory městských částí Prahy (_MC), ty nechceme
        names = [n for n in z.namelist() if re.match(r"FINM(201|01_UJ)[_.]", n.upper()) and "_MC" not in n.upper()]
        if len(names) != 1:
            sys.exit(f"{zpath.name}: nenalezen soubor FINM201/FINM01_UJ ({z.namelist()})")
        with z.open(names[0]) as raw:
            rd = csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig", errors="replace"), delimiter=";", quotechar="\x00")
            head = [h.rsplit(":", 1)[-1].strip() for h in next(rd)]
            try:
                ci = {k: head.index(c) for k, c in
                      (("ico", "ZC_ICO"), ("par", "0FUNC_AREA"), ("pol", "ZCMMT_ITM"), ("sch", "ZU_ROZSCH"), ("sk", "ZU_ROZKZ"))}
            except ValueError as e:
                sys.exit(f"{zpath.name}: chybí sloupec {e}; hlavička {head}")
            out = []
            for r in rd:
                if len(r) > ci["sk"] and r[ci["ico"]].lstrip("0") == ICO:   # starší roky mají IČO na 10 míst
                    out.append((r[ci["par"]], r[ci["pol"]], num(r[ci["sch"]]), num(r[ci["sk"]])))
    if not out:
        sys.exit(f"{zpath.name}: žádné řádky pro IČO {ICO}")
    return out


UKAZATELE = "https://monitor.statnipokladna.gov.cz/api/ukazatele?ic=" + ICO + "&obdobi={:02d}{:02d}"
ROZVAHA = {"majetek": "aktiva", "zavazky": "cizi_zdroje", "dluh": "dluh_celkem", "uspory": "stav_bu_celkem"}


def rozvaha(y, m):
    """Majetek, závazky, dluh a peníze na účtech z rozvahy (čtvrtletně) přes API ukazatelů MONITORu.
    Vrátí nejnovější čtvrtletí do zadaného měsíce a stav ke konci předchozího roku; při chybě None
    (doplňkový údaj, kvůli němu se sestavení nezastaví)."""
    def get(yy, mm):
        try:
            with urllib.request.urlopen(UKAZATELE.format(yy % 100, mm), timeout=60) as r:
                d = json.load(r)
        except Exception as e:
            log(f"UPOZORNĚNÍ: ukazatele {yy}-{mm:02d} nejdou načíst ({e})")
            return None
        v = {k: (d.get(src) or {}).get("value") for k, src in ROZVAHA.items()}
        return {k: round(x / 1000, 1) for k, x in v.items()} if all(v.values()) else None
    for mm in range(m, 0, -1):
        cur = get(y, mm)
        if cur:
            prev = get(y - 1, 12) if mm < 12 else None
            out = {"obdobi": f"{y}-{mm:02d}", **cur}
            if prev:
                out["predchozi"] = {"obdobi": f"{y - 1}-12", **prev}
            log(f"rozvaha {y}-{mm:02d}: majetek {cur['majetek'] / 1e6:.1f} mld. Kč, dluh {cur['dluh'] / 1e6:.2f} mld. Kč")
            return out
    return None


CSU_ISC = "https://data.csu.gov.cz/opendata/sady/CEN0101E/distribuce/csv"


def inflace():
    """Průměrná roční míra inflace v % podle roků.
    Roky od 2015 se stahují z otevřených dat ČSÚ (sada CEN0101E, indexy spotřebitelských cen), takže nový
    rok přibude sám, jakmile ho ČSÚ v lednu zveřejní. data/inflace.csv drží starší roky, které v sadě nejsou,
    a slouží jako záloha, když ČSÚ není dostupný."""
    f = ROOT / "data" / "inflace.csv"
    out = {r["rok"]: float(r["inflace_pct"]) for r in csv.DictReader(f.open(encoding="utf-8")) if r["inflace_pct"].strip()} if f.exists() else {}
    try:
        with urllib.request.urlopen(CSU_ISC, timeout=300) as r:
            rd = csv.DictReader(io.TextIOWrapper(r, encoding="utf-8-sig"))
            csu = {}
            for row in rd:
                if (row["Typ indexu"] == "Míra inflace" and row["CZCOICOP2.CZCOP1"] == "0" and not row["CZCOICOP2.CZCOP23"]
                        and row["EKAKTIOCDS"] == "0" and row["UZ02P"] == "CZ" and re.fullmatch(r"\d{4}", row["CASMKMQRM12"])):
                    csu[row["CASMKMQRM12"]] = float(row["Hodnota"])
    except Exception as e:
        log(f"UPOZORNĚNÍ: inflaci z ČSÚ nejde načíst ({e}); použita jen data/inflace.csv")
        return out
    if not csu:
        log("UPOZORNĚNÍ: v datech ČSÚ nenalezena roční míra inflace (změnila se struktura sady?); použita jen data/inflace.csv")
        return out
    for y, v in csu.items():
        if y in out and abs(out[y] - v) > 0.05:
            log(f"UPOZORNĚNÍ: inflace {y}: ČSÚ {v} %, data/inflace.csv {out[y]} %; použita hodnota ČSÚ")
        out[y] = v
    log(f"inflace ČSÚ: {min(csu)}–{max(csu)}, poslední rok {max(csu)} {csu[max(csu)]} %")
    return dict(sorted(out.items()))


def main():
    cat = catalog()
    out = {"ob": [{"s": s, "n": n} for s, n, _ in ROWS], "yrs": [], "mes": {}, "z": {}, "sch": {}, "sk": {},
           "prij": {}, "psch": {}, "pmes": {}}
    zdroj = {}
    for y in sorted(cat):
        mo, path, f = newest(cat[y])
        zdroj[str(y)] = path
        rows = brno_rows(f)
        sch, sk = [0.0] * len(ROWS), [0.0] * len(ROWS)
        inc = inc_sch = 0.0
        unknown = set()
        for par, pol, a, b in rows:
            if konsolidace(par, pol):
                continue
            if pol[:1] in "1234":
                inc += b; inc_sch += a
            elif pol[:1] in "56":
                k = ODDIL.get(par[:2])
                if k is None:
                    k = REM
                    if par[:2] not in KNOWN_REM:
                        unknown.add(par[:2])
                sch[k] += a; sk[k] += b
        if unknown:
            log(f"UPOZORNĚNÍ {y}: neznámé oddíly {sorted(unknown)} zařazeny do '{ROWS[REM][1]}'")
        tot = sum(sk)
        if not (1e9 < tot < 1e12) or not (1e9 < inc < 1e12):
            sys.exit(f"{y}: výdaje {tot:,.0f} Kč / příjmy {inc:,.0f} Kč mimo rozumný rozsah; změnil se formát dat?")
        ys = str(y)
        out["yrs"].append(y); out["mes"][ys] = mo; out["pmes"][ys] = mo
        out["sch"][ys] = [round(v / 1000, 1) for v in sch]
        out["sk"][ys] = [round(v / 1000, 1) for v in sk]
        out["z"][ys] = [round(v / tot * 1000, 1) for v in sk]
        out["prij"][ys] = round(inc / 1000, 1); out["psch"][ys] = round(inc_sch / 1000, 1)
        log(f"{y}-{mo:02d}: výdaje {tot / 1e9:6.2f} mld. Kč, příjmy {inc / 1e9:6.2f} mld. Kč")
    yrs = out["yrs"]
    if yrs != list(range(yrs[0], yrs[-1] + 1)):
        sys.exit(f"V řadě chybí roky: {yrs}")
    out["infl"] = inflace()
    rz = rozvaha(yrs[-1], out["mes"][str(yrs[-1])])
    if rz:
        out["rozvaha"] = rz
    out["zdroj"] = zdroj
    out["generovano"] = datetime.date.today().isoformat()
    (ROOT / "data.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log("data.json OK:", len(yrs), "let", f"({yrs[0]}–{yrs[-1]}, poslední měsíc {out['mes'][str(yrs[-1])]})")


if __name__ == "__main__":
    main()
