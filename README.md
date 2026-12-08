# Hospodaření Brna v číslech

Interaktivní přehled příjmů, výdajů a rozpočtu Statutárního města Brna od roku 2010. Do článku na
[data.brno.cz](https://data.brno.cz/pages/rozpocet-mesta) se vkládá jako jeden iframe s dashboardem nahoře
(`brno-dashboard.html`). Pod ním můžou být v textu jednotlivé grafy jako ilustrace (`brno-grafy.html?graf=…`).
Celý přehled je na https://opendatabrno.github.io/rozpocet/.

## Data se aktualizují sama

Skript [`scripts/build_data.py`](scripts/build_data.py) stáhne z [datového katalogu MONITORu](https://monitor.statnipokladna.gov.cz/datovy-katalog/transakcni-data)
výkaz FIN 2-12 M (plnění rozpočtu ÚSC) za každý rok od 2010, vybere řádky Brna (IČO 44992785) a sestaví `data.json`.
Workflow [`static.yml`](.github/workflows/static.yml) ho spouští každé pondělí, při každém pushi do `main`
a ručně (Actions → Sestavení dat a nasazení webu → Run workflow). Když MONITOR zveřejní další měsíc,
na webu se objeví nejpozději do týdne. Nic se nemusí stahovat ani nahrávat ručně.

Když se něco nesrovná (změní se formát dat, chybí rok, součty jsou mimo rozsah), workflow skončí chybou
a na webu zůstanou předchozí data.

**Inflace** se stahuje také automaticky z [otevřených dat ČSÚ](https://csu.gov.cz/produkty/isc_cr) (sada CEN0101E,
průměrná roční míra inflace od roku 2015). Nový rok přibude sám, jakmile ho ČSÚ v lednu zveřejní.
[`data/inflace.csv`](data/inflace.csv) obsahuje starší roky 2010–2014, které v sadě nejsou, a slouží jako záloha,
když ČSÚ není dostupný.

### Jak se čísla počítají
- **Výdaje** = položky tříd 5 a 6, **příjmy** = třídy 1–4, vždy sloupec „výsledek od počátku roku“.
- **Konsolidace:** převody mezi vlastními účty a fondy města (paragraf 6330, kromě položek 4131, 4132 a 5341)
  se vynechávají, aby se tytéž peníze nepočítaly dvakrát. Výsledek přesně odpovídá exportům „Odvětvový“
  a „Souhrnný rozklikávací rozpočet“ z MONITORu, které se používaly dřív (ověřeno pro 2010–2026).
- **Oblasti** = oddíly odvětvového třídění (první dvě číslice paragrafu), 31 a 32 se slučují do Školství.

## Stránky a grafy k vložení

| Adresa | Co obsahuje | Výška iframe |
|---|---|---|
| `index.html` | celý přehled: dashboard, metodika a kódy pro vložení | – |
| `brno-dashboard.html` | **dashboard k vložení nad článek**: klíčová čísla a všechny grafy v záložkách, přepínač „na 1000 Kč“, stahování dat a obrázků | 980 |
| `brno-grafy.html?graf=prehled` | **Hospodaření Brna v kostce**: příjmy, výdaje a saldo letos a za poslední celý rok | 750 |
| `brno-grafy.html?graf=prijmy` | **Příjmy a výdaje města** po letech | 720 |
| `brno-grafy.html?graf=cashflow` | **Přebytek, nebo schodek?** roční saldo | 740 |
| `brno-grafy.html?graf=plan` | **Kolik se naplánovalo a kolik utratilo** (`&oblast=0`) | 820 |
| `brno-grafy.html?graf=bankovka` | **Kam jde každá tisícikoruna** (`&rok=2016`, `&auto=1`, `&mira=kc` v miliardách korun) | 1020 |
| `brno-grafy.html?graf=zmena` | **Kdo získal a kdo ztratil z každé tisícikoruny** (`&od=2010&do=2025`, `&mira=kc` změna v miliardách) | 1060 |
| `brno-grafy.html?graf=vyvoj` | **Jak se mění podíl oblastí na výdajích** (`&oblasti=0,2,5`) | 870 |
| `brno-grafy.html?graf=vydaje` | **Kolik město utrácí za jednotlivé oblasti** (`&oblasti=0,2,5`) | 870 |
| `brno-grafy.html?graf=inflace` | **Víc korun, nebo víc peněz?** výdaje v běžných a stálých cenách | 750 |
| `brno-grafy.html?graf=rust` | **Kde výdaje rostly i po inflaci** (`&od=2015&do=2025`) | 960 |

Dashboard otevře zvolený graf podle `#graf` nebo `?graf=` (např. `brno-dashboard.html#plan`), `?mira=kc` vypne přepočet na 1000 Kč.
Výchozí je přepočet na každou tisícikorunu, po odškrtnutí přepínače se ukážou skutečné částky v miliardách korun.

Pod každým grafem je **stažení** obrázku (PNG, SVG, s nadpisem a zdrojem) a dat zobrazených v grafu (CSV).
Pod dashboardem jsou ke stažení kompletní data (výdaje podle oblastí a příjmy, výdaje a inflace po letech).
CSV mají středník a desetinnou čárku, v českém Excelu se otevřou rovnou.

Pro všechny: `&nadpis=0` skryje nadpis, `&ovladani=0` ovládání, `&popis=0` rámeček „Jak číst“, `&stahnout=0` odkazy ke stažení,
`&tema=tmave` tmavý vzhled (`&tema=auto` podle zařízení). Výchozí je světlý vzhled, aby graf ladil s článkem.
Stránka posílá rodičovskému oknu zprávu `{typ: 'rozpocet-vyska', vyska}`, web s podporou si podle ní může iframe zvětšit.

Starší adresy fungují dál: `brno-bankovka-vyvoj-2010-2026.html` přesměruje na `graf=bankovka`,
`brno-po-inflaci.html` na kapitolu o inflaci v přehledu.

Nadpisy, podtituly a doporučené výšky jsou na jednom místě v `GRAFY` v [`spolecne/grafy.js`](spolecne/grafy.js),
barvy a písmo v [`spolecne/styl.css`](spolecne/styl.css). Každá oblast má ve všech grafech stejnou barvu.

## Místní náhled
```
python scripts/build_data.py
python -m http.server
```
a otevřít http://localhost:8000/ (stránky načítají `data.json`, přes `file://` nefungují).
První spuštění stáhne asi 400 MB do `.cache/` (není v gitu), další už jen nové měsíce.
