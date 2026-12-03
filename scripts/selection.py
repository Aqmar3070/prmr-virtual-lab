#!/usr/bin/env python3
"""Sélection des études les plus pertinentes d'une maladie dans la bibliothèque collectée.

Trie les méta-analyses, revues systématiques et essais randomisés récents dont la conclusion
annonce un effet (ou une absence d'effet), pour les relire et en faire des fiches vérifiées.

Usage : python3 scripts/selection.py <id_maladie> [nombre] [--type m|r] [--mot X]
"""
import gzip, json, re, sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
EFFET = re.compile(r"\b(significant|improv|reduc|increas|superior|effective|efficac|benefit|no difference|did not|failed|lower|higher|safe|cure[ds]?|remission|resolution|prevent)", re.I)
REVUES = ("lancet", "n engl j med", "jama", "bmj", "cochrane", "ann intern med", "nat med", "circulation", "eur heart", "j clin oncol", "gut", "gastroenterology", "blood", "kidney int", "j am soc nephrol", "diabetes care", "lancet", "ann rheum", "jama intern", "jama netw", "lancet respir", "lancet neurol", "lancet oncol", "lancet diabetes", "eclinicalmedicine", "nat rev")


HORS = re.compile(r"\bprevalence|incidence|burden|epidemiolog|risk factor|global|cost|quality of (?:reporting|care)|validation|diagnostic accuracy|machine learning|artificial intelligence|questionnaire|scale|guideline|bibliometric|protocol for|survey|awareness|knowledge, attitude|comorbidit|seasonal|trends", re.I)
INTERV = re.compile(r"\b(treatment|therap|versus|vs\.?|compared|efficacy|effectiveness|randomi[sz]ed|trial|supplement|surgery|surgical|diet|exercise|vaccin|prophyla|drug|dose|regimen|intervention|management|placebo)", re.I)


def main():
    mid = sys.argv[1]
    n = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 25
    typ = sys.argv[sys.argv.index("--type") + 1] if "--type" in sys.argv else None
    mot = sys.argv[sys.argv.index("--mot") + 1].lower() if "--mot" in sys.argv else None
    d = json.load(gzip.open(RACINE / "research-data" / "essais" / f"{mid}.json.gz", "rt", encoding="utf-8"))
    reg = json.load(open(RACINE / "research-data" / "maladies.json"))
    mal = next(m for m in reg["maladies"] if m["id"] == mid)
    deja = {s.get("source") for s in mal["substances"]} | {s.get("source2") for s in mal["substances"]}
    # le titre doit nommer la maladie (mots du libellé ClinicalTrials.gov, ou --sujet)
    sujet = sys.argv[sys.argv.index("--sujet") + 1] if "--sujet" in sys.argv else None
    req = json.load(open(RACINE / "research-data" / "essais" / "requetes.json"))[mid]
    cles = [w.lower() for w in re.findall(r"[A-Za-z]{4,}", sujet or req["ct"]) if w.lower() not in ("disease", "chronic", "acute", "human", "type")]
    urls = " ".join((reg["sources"].get(s) or {}).get("url", "") for s in deja if s)

    lignes = []
    for pmid, doi, annee, t, revue, titre, concl, retire in d["pubmed"]:
        if retire or not concl or (typ and t != typ) or t in ("e", "c"):
            continue
        if doi and doi in urls:
            continue
        if mot and mot not in (titre + " " + concl).lower():
            continue
        if cles and not any(k in titre.lower() for k in cles):
            continue
        if not EFFET.search(concl) or HORS.search(titre) or not INTERV.search(titre + " " + concl):
            continue
        score = (2 if t == "m" else 0) + (2 if any(r in revue.lower() for r in REVUES) else 0) + min((annee - 2010) / 8, 2)
        lignes.append((score, annee, t, revue, titre, concl, pmid, doi))
    lignes.sort(key=lambda x: -x[0] - x[1] / 1000)
    print(f"# {mid} — {len(lignes)} candidates sur {len(d['pubmed'])}")
    for s, annee, t, revue, titre, concl, pmid, doi in lignes[:n]:
        print(f"\n[{t}] {annee} {revue} · PMID {pmid} · doi:{doi}\n{titre}\n> {concl}")


if __name__ == "__main__":
    main()
