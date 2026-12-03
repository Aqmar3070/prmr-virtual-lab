#!/usr/bin/env python3
"""Collecte automatique des études publiées et des essais enregistrés, maladie par maladie.

Sources :
- PubMed (NCBI E-utilities) : essais randomisés, méta-analyses, revues systématiques,
  essais cliniques et cas rapportés de rémission ou de guérison.
- ClinicalTrials.gov (API v2) : essais interventionnels enregistrés.

Aucune donnée n'est reformulée : titre et conclusion sont copiés tels quels depuis PubMed.
Les publications rétractées sont marquées.

Usage : python3 scripts/collecte_essais.py [id_maladie ...]
Sortie : research-data/essais/<id>.json.gz
"""
import gzip, json, re, sys, time, urllib.parse, urllib.request, datetime
import xml.etree.ElementTree as ET
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / "research-data" / "essais"
EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
CTGOV = "https://clinicaltrials.gov/api/v2/studies"
OUTIL = "&tool=sante_remede_virtual_lab&email=noreply@anthropic.com"

TYPES = ('"randomized controlled trial"[pt] OR "meta-analysis"[pt] OR "systematic review"[pt] '
         'OR "clinical trial"[pt] OR "clinical trial, phase ii"[pt] OR "clinical trial, phase iii"[pt] '
         'OR ("case reports"[pt] AND (remission[tiab] OR cured[tiab] OR cure[tiab] OR regression[tiab] OR resolution[tiab]))')
LIMITE = 9000
_dernier = [0.0]


def _attendre(ecart=0.36):
    d = time.time() - _dernier[0]
    if d < ecart:
        time.sleep(ecart - d)
    _dernier[0] = time.time()


def http(url, donnees=None, essais=6):
    for i in range(essais):
        _attendre()
        try:
            req = urllib.request.Request(url, data=donnees, headers={"User-Agent": "SanteRemedeVirtualLab/1.0"})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read()
        except Exception as e:  # réessayer avec attente croissante (limite de débit, coupure)
            if i == essais - 1:
                raise
            time.sleep(2 * (i + 1))


def esearch(terme, mindate=None, maxdate=None, retmax=0):
    p = {"db": "pubmed", "term": terme, "retmax": retmax, "retmode": "json"}
    if mindate:
        p.update({"datetype": "pdat", "mindate": mindate, "maxdate": maxdate})
    r = json.loads(http(EUTILS + "esearch.fcgi?" + urllib.parse.urlencode(p) + OUTIL))
    return int(r["esearchresult"]["count"]), r["esearchresult"].get("idlist", [])


def pmids(terme, debut=1800, fin=None):
    fin = fin or datetime.date.today().year
    n, _ = esearch(terme, str(debut), str(fin))
    if n == 0:
        return []
    if n <= LIMITE or debut == fin:
        _, ids = esearch(terme, str(debut), str(fin), retmax=min(n, 9999))
        return ids
    if debut < 1990 and fin > 1990:
        coupure = 1990
    else:
        coupure = (debut + fin) // 2
    return pmids(terme, debut, coupure) + pmids(terme, coupure + 1, fin)


ETIQ_CONCL = re.compile(r"conclu|interpretation|implication|summary|discussion|significance", re.I)


def texte(el):
    return re.sub(r"\s+", " ", "".join(el.itertext())).strip() if el is not None else ""


def conclusion(article):
    parts = article.findall(".//Abstract/AbstractText")
    if not parts:
        return ""
    for p in parts:
        lab = (p.get("Label") or "") + " " + (p.get("NlmCategory") or "")
        if ETIQ_CONCL.search(lab) and not re.search(r"background|method|result", lab, re.I):
            t = texte(p)
            if t:
                return t[:900]
    tout = " ".join(texte(p) for p in parts)
    phrases = re.split(r"(?<=[.!?])\s+(?=[A-Z])", tout)
    return " ".join(phrases[-2:])[:900]


def code_type(types):
    t = {x.lower() for x in types}
    if "meta-analysis" in t or "systematic review" in t:
        return "m"
    if "randomized controlled trial" in t:
        return "r"
    if "case reports" in t:
        return "c"
    return "e"


def efetch(ids):
    sortie = []
    for i in range(0, len(ids), 200):
        lot = ids[i:i + 200]
        for essai in range(6):  # réponse parfois tronquée : on redemande
            xml = http(EUTILS + "efetch.fcgi?" + urllib.parse.urlencode(
                {"db": "pubmed", "id": ",".join(lot), "retmode": "xml"}) + OUTIL)
            try:
                racine = ET.fromstring(xml)
                break
            except ET.ParseError:
                if essai == 5:
                    raise
                time.sleep(3 * (essai + 1))
        for art in racine.findall("PubmedArticle"):
            pmid = art.findtext(".//MedlineCitation/PMID")
            a = art.find(".//Article")
            titre = texte(a.find("ArticleTitle"))
            doi = ""
            for aid in art.findall(".//PubmedData/ArticleIdList/ArticleId"):
                if aid.get("IdType") == "doi":
                    doi = (aid.text or "").strip()
            annee = art.findtext(".//Article/Journal/JournalIssue/PubDate/Year") or \
                (art.findtext(".//Article/Journal/JournalIssue/PubDate/MedlineDate") or "")[:4]
            revue = art.findtext(".//Article/Journal/ISOAbbreviation") or art.findtext(".//Article/Journal/Title") or ""
            types = [texte(x) for x in art.findall(".//PublicationTypeList/PublicationType")]
            retire = 1 if any(x.lower() in ("retracted publication", "retraction of publication") for x in types) else 0
            sortie.append([pmid, doi, int(annee) if annee.isdigit() else 0, code_type(types), revue, titre, conclusion(art), retire])
        print(f"   PubMed {min(i + 200, len(ids))}/{len(ids)}", file=sys.stderr, flush=True)
    return sortie


def essais_enregistres(condition):
    champs = "NCTId,BriefTitle,OverallStatus,Phase,StartDate,InterventionName,HasResults,EnrollmentCount"
    jeton, sortie = None, []
    while True:
        p = {"query.cond": condition, "filter.advanced": "AREA[StudyType]INTERVENTIONAL",
             "fields": champs, "pageSize": 1000, "format": "json"}
        if jeton:
            p["pageToken"] = jeton
        r = json.loads(http(CTGOV + "?" + urllib.parse.urlencode(p)))
        for s in r.get("studies", []):
            ps = s.get("protocolSection", {})
            ident = ps.get("identificationModule", {})
            stat = ps.get("statusModule", {})
            plan = ps.get("designModule", {})
            arms = ps.get("armsInterventionsModule", {})
            debut = (stat.get("startDateStruct") or {}).get("date", "")
            sortie.append([ident.get("nctId", ""), ident.get("briefTitle", ""), stat.get("overallStatus", ""),
                           "/".join(plan.get("phases", []) or []), int(debut[:4]) if debut[:4].isdigit() else 0,
                           "; ".join(sorted({i.get("name", "") for i in arms.get("interventions", []) or []}))[:300],
                           1 if s.get("hasResults") else 0,
                           (plan.get("enrollmentInfo") or {}).get("count", 0)])
        jeton = r.get("nextPageToken")
        print(f"   ClinicalTrials.gov {len(sortie)}", file=sys.stderr, flush=True)
        if not jeton:
            return sortie


def collecter(mid, req):
    terme = f"({req['pm']}) AND ({TYPES})"
    ids = pmids(terme)
    pub = efetch(ids)
    pub.sort(key=lambda x: (-x[2], x[0]))
    ct = essais_enregistres(req["ct"])
    ct.sort(key=lambda x: -x[4])
    donnees = {"maladie": mid, "date": datetime.date.today().isoformat(),
               "requete_pubmed": terme, "requete_ct": req["ct"],
               "colonnes_pubmed": ["pmid", "doi", "annee", "type", "revue", "titre", "conclusion", "retire"],
               "colonnes_ct": ["nct", "titre", "statut", "phase", "annee", "interventions", "resultats", "effectif"],
               "pubmed": pub, "ct": ct}
    with gzip.open(DOSSIER / f"{mid}.json.gz", "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(donnees, f, ensure_ascii=False, separators=(",", ":"))
    return len(pub), len(ct)


def indexer():
    """Écrit research-data/essais/index.json : nombre d'études par maladie et par type."""
    total, detail = {}, {}
    for f in sorted(DOSSIER.glob("*.json.gz")):
        d = json.load(gzip.open(f, "rt", encoding="utf-8"))
        c = {}
        for x in d["pubmed"]:
            c[x[3]] = c.get(x[3], 0) + 1
        c["ct"] = len(d["ct"])
        detail[d["maladie"]] = c
        total[d["maladie"]] = len(d["pubmed"]) + len(d["ct"])
    (DOSSIER / "index.json").write_text(json.dumps({"total": total, "detail": detail}, ensure_ascii=False, indent=1) + "\n")


def main():
    reqs = json.loads((DOSSIER / "requetes.json").read_text())
    cibles = sys.argv[1:] or [k for k in reqs if not k.startswith("_")]
    reprise = "--reprise" in cibles
    cibles = [c for c in cibles if c != "--reprise"]
    for mid in cibles:
        if reprise and (DOSSIER / f"{mid}.json.gz").exists():
            continue
        if mid not in reqs:
            print("inconnue", mid)
            continue
        t = time.time()
        try:
            n, c = collecter(mid, reqs[mid])
        except Exception as e:
            print(f"{mid}: ÉCHEC {e}", flush=True)
            continue
        print(f"{mid}: {n} publications, {c} essais enregistrés ({time.time() - t:.0f} s)", flush=True)
    indexer()


if __name__ == "__main__":
    main()
