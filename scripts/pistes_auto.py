#!/usr/bin/env python3
"""Moteur de pistes automatique : médicaments déjà autorisés, jamais (ou presque jamais) étudiés dans une maladie.

Méthode, pour chaque maladie du registre :
1. Open Targets : les 60 cibles biologiques les plus associées à la maladie (score d'association et
   types de preuves : génétique, modèles animaux, littérature, expression…).
2. Open Targets / ChEMBL : tous les médicaments AUTORISÉS (stade « APPROVAL ») qui agissent sur ces cibles,
   avec leur mécanisme (texte ChEMBL d'origine) et leur mode d'action (inhibiteur, agoniste…).
3. On retire les médicaments déjà en essai clinique pour cette maladie selon Open Targets.
4. PubMed : nombre de publications qui associent le médicament (nom de base, sans le sel) et la maladie
   (même requête que la bibliothèque d'essais). 0 → piste jamais étudiée ; 1 à 5 → piste à peine explorée.

Limites écrites dans chaque fichier : une association cible–maladie ne dit pas s'il faut bloquer ou activer
la cible ; une piste n'est ni une preuve d'efficacité ni de sécurité.

Usage : python3 scripts/pistes_auto.py [id_maladie ...]   → research-data/pistes-auto/<id>.json.gz
"""
import gzip, json, re, sys, time, urllib.parse, urllib.request, datetime
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
REQ = RACINE / "research-data" / "essais" / "requetes.json"
SORTIE = RACINE / "research-data" / "pistes-auto"
OT = "https://api.platform.opentargets.org/api/v4/graphql"
EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi"
SELS = {"HYDROCHLORIDE", "DIHYDROCHLORIDE", "ACETATE", "SODIUM", "POTASSIUM", "CALCIUM", "MESYLATE", "MALEATE", "TARTRATE", "BITARTRATE", "CITRATE", "SULFATE", "PHOSPHATE", "SUCCINATE", "FUMARATE", "BESYLATE", "TOSYLATE", "BROMIDE", "CHLORIDE", "HYDROBROMIDE", "MAGNESIUM", "DIPROPIONATE", "PROPIONATE", "VALERATE", "BENZOATE", "S-MALATE", "MALATE", "HYCLATE", "TROMETHAMINE", "MEGLUMINE", "HEMIFUMARATE", "MONOHYDRATE", "DIHYDRATE", "ANHYDROUS", "LYSINE", "ESYLATE", "DIMESYLATE", "NITRATE", "OXALATE", "PAMOATE", "LACTATE", "GLUCONATE", "HEXAHYDRATE", "TRIHYDRATE", "SESQUIHYDRATE", "MEDOXOMIL", "KAMEDOXOMIL", "CILEXETIL", "TANNATE", "DISODIUM", "HYDRATE", "BUTYRATE", "FUROATE", "ACETONIDE", "PIVALATE", "CYPIONATE", "ENANTHATE", "UNDECANOATE", "DECANOATE", "PALMITATE", "ARGININE", "ERBUMINE", "TERT-BUTYLAMINE", "OLAMINE", "DIETHYLAMINE"}


BLOQUE = {"INHIBITOR", "ANTAGONIST", "BLOCKER", "NEGATIVE ALLOSTERIC MODULATOR", "NEGATIVE MODULATOR", "INVERSE AGONIST", "DEGRADER", "ANTISENSE INHIBITOR", "RNAI INHIBITOR", "DISRUPTING AGENT"}
ACTIVE = {"AGONIST", "ACTIVATOR", "PARTIAL AGONIST", "POSITIVE ALLOSTERIC MODULATOR", "POSITIVE MODULATOR", "OPENER", "STABILISER", "RELEASING AGENT", "EXOGENOUS PROTEIN", "EXOGENOUS GENE"}


def sens(action):
    a = (action or "").upper().replace("_", " ")
    return "bloque" if a in BLOQUE else "active" if a in ACTIVE else ""


def sens_genetique(efo, ensembl):
    """Sens protecteur déduit des preuves génétiques Open Targets (perte ou gain de fonction → risque ou protection).
    Renvoie 'bloque' si bloquer la cible devrait aider, 'active' si l'activer devrait aider, '' si inconnu ou contradictoire."""
    rows = gql(Q_SENS, {"i": efo, "e": ensembl})["disease"]["evidences"]["rows"]
    votes = {"bloque": 0, "active": 0}
    for r in rows:
        t, tr = r.get("directionOnTarget"), r.get("directionOnTrait")
        if t in ("LoF", "GoF") and tr in ("risk", "protect"):
            aide = ("active" if t == "LoF" else "bloque") if tr == "risk" else ("bloque" if t == "LoF" else "active")
            votes[aide] += 1
    if votes["bloque"] and not votes["active"]:
        return "bloque", votes["bloque"]
    if votes["active"] and not votes["bloque"]:
        return "active", votes["active"]
    return "", 0


CANCERS = {"cancer_sein", "cancer_prostate", "cancer_foie", "cancer_col", "cancer_colorectal", "glioblastome", "cancer_pancreas",
           "melanome", "cancer_poumon", "cancers_rares", "myelome", "leucemies", "cancer_ovaire", "cancer_estomac",
           "cancer_oesophage", "cancer_orl", "lymphome"}
CYTOTOXIQUE = ("VEDOTIN", "DERUXTECAN", "MAFODOTIN", "OZOGAMICIN", "GOVITECAN", "EMTANSINE", "TESIRINE", "LU-177", "LU 177",
               "I-131", "Y-90", "RA-223", "PASUDOTOX", "RAVTANSINE", "SOTIRIMOD")


def cytotoxique(nom, mecanismes):
    n = nom.upper()
    return any(x in n for x in CYTOTOXIQUE) or any(re.search(r"disrupting agent|DNA (?:alkylating|cross-linking|inhibitor|polymerase)|topoisomerase|tubulin (?:inhibitor|polymerisation|polymerization)", m, re.I) for m in mecanismes)


def nom_base(nom):
    mots = nom.upper().split()
    while len(mots) > 1 and mots[-1] in SELS:
        mots.pop()
    return " ".join(mots)
N_CIBLES = 60
ORDRE_STADE = {"APPROVAL": 0, "PHASE_4": 1, "PHASE_3": 2, "PHASE_2_3": 3, "PHASE_2": 4, "PHASE_1_2": 5, "PHASE_1": 6, "EARLY_PHASE_1": 7}


def http(url, donnees=None, entetes=None, essais=6):
    for i in range(essais):
        try:
            req = urllib.request.Request(url, data=donnees, headers={"User-Agent": "SanteRemedeVirtualLab/1.0", **(entetes or {})})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:
            if i == essais - 1:
                raise
            time.sleep(2 * (i + 1))


def gql(q, v):
    r = json.loads(http(OT, json.dumps({"query": q, "variables": v}).encode(), {"content-type": "application/json"}))
    if "errors" in r:
        raise RuntimeError(r["errors"])
    return r["data"]


Q_MALADIE = """query($i:String!,$n:Int!){disease(efoId:$i){id name synonyms{terms}
 associatedTargets(page:{index:0,size:$n}){rows{score target{id approvedSymbol approvedName} datatypeScores{id score}}}
 drugAndClinicalCandidates{rows{maxClinicalStage drug{id name drugType mechanismsOfAction{rows{mechanismOfAction actionType targets{id}}}}}}}}"""
Q_SENS = """query($i:String!,$e:String!){disease(efoId:$i){evidences(ensemblIds:[$e],size:500){rows{datasourceId directionOnTarget directionOnTrait}}}}"""
Q_CIBLE = """query($e:String!){target(ensemblId:$e){drugAndClinicalCandidates{rows{drug{id name maximumClinicalStage drugWarnings{warningType toxicityClass}
 mechanismsOfAction{rows{mechanismOfAction actionType targets{id}}}}}}}}"""

PREUVES = {"genetic_association": "génétique humaine", "somatic_mutation": "mutations des tumeurs",
           "known_drug": "médicaments connus", "affected_pathway": "voie biologique", "rna_expression": "expression des gènes",
           "literature": "littérature", "animal_model": "modèles animaux", "genetic_literature": "génétique (littérature)",
           "clinical": "données cliniques"}


_dernier = [0.0]
ESPACEMENT = float(__import__('os').environ.get('ESPACEMENT_PUBMED', '0.36'))


def compte_pubmed(medicament, requete_maladie):
    q = f'({medicament.lower()}) AND ({requete_maladie})'
    d = time.time() - _dernier[0]
    if d < ESPACEMENT:
        time.sleep(ESPACEMENT - d)
    _dernier[0] = time.time()
    r = json.loads(http(EUTILS + "?" + urllib.parse.urlencode({"db": "pubmed", "term": q, "rettype": "count", "retmode": "json"})
                        + "&tool=sante_remede_virtual_lab&email=noreply@anthropic.com"))
    return int(r["esearchresult"]["count"]), q


def pistes(mid, req):
    d = gql(Q_MALADIE, {"i": req["ot"], "n": N_CIBLES})["disease"]
    deja = {r["drug"]["id"] for r in d["drugAndClinicalCandidates"]["rows"] if r.get("drug")}
    deja_noms = {nom_base(r["drug"]["name"]) for r in d["drugAndClinicalCandidates"]["rows"] if r.get("drug")}
    # Sens d'action des médicaments déjà essayés dans la maladie, cible par cible, et leurs mécanismes.
    sens_essayes, meca_essayes = {}, {}
    for r in d["drugAndClinicalCandidates"]["rows"]:
        dr = r.get("drug") or {}
        for m in ((dr.get("mechanismsOfAction") or {}).get("rows") or []):
            meca_essayes.setdefault(m["mechanismOfAction"], set()).add(nom_base(dr["name"]))
            for t in m.get("targets") or []:
                if sens(m.get("actionType")):
                    sens_essayes.setdefault(t["id"], set()).add(sens(m.get("actionType")))
    candidats = {}
    for row in d["associatedTargets"]["rows"]:
        cible = row["target"]
        preuves = [PREUVES.get(x["id"], x["id"]) for x in sorted(row["datatypeScores"], key=lambda x: -x["score"]) if x["score"] >= 0.1]
        t = gql(Q_CIBLE, {"e": cible["id"]})["target"]
        sg, nvotes = sens_genetique(req["ot"], cible["id"])
        for r in t["drugAndClinicalCandidates"]["rows"]:
            dr = r["drug"]
            if not dr or dr.get("maximumClinicalStage") != "APPROVAL" or dr["id"] in deja or nom_base(dr["name"]) in deja_noms:
                continue
            avert = dr.get("drugWarnings") or []
            if any(w.get("warningType") == "Withdrawn" for w in avert):
                continue  # retiré du marché dans au moins un pays
            if mid not in CANCERS and cytotoxique(dr["name"], [m["mechanismOfAction"] for m in ((dr.get("mechanismsOfAction") or {}).get("rows") or [])]):
                continue  # anticancéreux cytotoxiques : hors de propos hors cancer
            for m in ((dr.get("mechanismsOfAction") or {}).get("rows") or []):
                if any(x["id"] == cible["id"] for x in m["targets"]):
                    c = candidats.setdefault(nom_base(dr["name"]), {"chembl": dr["id"], "nom": nom_base(dr["name"]), "cibles": []})
                    tox = sorted({w["toxicityClass"] for w in avert if w.get("warningType") == "Black Box Warning" and w.get("toxicityClass")})
                    if tox:
                        c["encadre_noir"] = tox
                    sc, se = sens(m["actionType"]), sens_essayes.get(cible["id"], set())
                    if sc and sg and sc != sg:
                        c["exclu"] = "sens contraire à la génétique humaine pour " + cible["approvedSymbol"] + " (" + ("activer" if sg == "active" else "bloquer") + " la cible devrait aider)"
                    elif sc and se and sc not in se:
                        c["exclu"] = "sens contraire aux médicaments déjà essayés sur " + cible["approvedSymbol"]
                    elif se and not sc:
                        c["exclu"] = "sens d'action non précisé, alors que les médicaments déjà essayés sur " + cible["approvedSymbol"] + " ont un sens défini"
                    if not any(x["ensembl"] == cible["id"] for x in c["cibles"]):
                        c["cibles"].append({"symbole": cible["approvedSymbol"], "nom": cible["approvedName"], "ensembl": cible["id"],
                                            "score": round(row["score"], 3), "preuves": preuves,
                                            "mecanisme": m["mechanismOfAction"], "action": m["actionType"],
                                            "sens_connu": ("même sens que la génétique humaine (" + str(nvotes) + " preuves)" if sc and sg == sc else
                                                           "même sens que les médicaments déjà essayés" if sc and sc in se else
                                                           "sens non établi : à vérifier" if not se else "")})
                    if m["mechanismOfAction"] in meca_essayes:
                        c["classe_essayee"] = sorted(meca_essayes[m["mechanismOfAction"]])[:5]
    sortie = []
    exclus = [{"nom": c["nom"], "raison": c["exclu"]} for c in candidats.values() if c.get("exclu")]
    for c in [c for c in candidats.values() if not c.get("exclu")]:
        n, q = compte_pubmed(c["nom"], req["pm"])
        if n <= 5:
            c["publications"] = n
            c["requete"] = q
            c["cibles"].sort(key=lambda x: -x["score"])
            sortie.append(c)
    sortie = [c for c in sortie if acceptable(c)]
    sortie.sort(key=lambda c: (c["publications"] > 0, "classe_essayee" in c,
                               not any(x["sens_connu"].startswith("même sens que la génétique") for x in c["cibles"]), -c["cibles"][0]["score"]))
    donnees = {"maladie": mid, "date": datetime.date.today().isoformat(), "maladie_ot": {"id": d["id"], "nom": d["name"]},
               "requete_maladie": req["pm"], "medicaments_examines": len(candidats), "deja_en_essai": len(deja),
               "limites": "Association cible–maladie issue d'Open Targets ; mécanisme issu de ChEMBL (texte d'origine). "
                          "L'association ne dit pas s'il faut bloquer ou activer la cible ; les médicaments qui agissent en sens contraire des médicaments déjà essayés sur la même cible sont écartés. Compte PubMed (médicament ET maladie). "
                          "Piste jamais testée : ni preuve d'efficacité ni de sécurité.",
               "pistes": sortie, "exclus_sens_contraire": exclus,
               "deja_testes": sorted(({"chembl": r["drug"]["id"], "nom": r["drug"]["name"], "stade": r.get("maxClinicalStage") or "",
                                       "type": r["drug"].get("drugType") or "",
                                       "mecanisme": "; ".join(sorted({m["mechanismOfAction"] for m in ((r["drug"].get("mechanismsOfAction") or {}).get("rows") or [])}))}
                                      for r in d["drugAndClinicalCandidates"]["rows"] if r.get("drug")),
                                     key=lambda x: (ORDRE_STADE.get(x["stade"], 9), x["nom"]))}
    SORTIE.mkdir(parents=True, exist_ok=True)
    with gzip.open(SORTIE / f"{mid}.json.gz", "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(donnees, f, ensure_ascii=False, separators=(",", ":"))
    return len(candidats), sum(1 for c in sortie if c["publications"] == 0), sum(1 for c in sortie if c["publications"] > 0)


ACTIONS_EXCLUES = {"EXOGENOUS GENE", "HYDROLYTIC ENZYME", "VACCINE ANTIGEN", "RELEASING AGENT", "CROSS-LINKING AGENT"}


def acceptable(p):
    """Écarte les thérapies géniques, enzymes de dégradation, vaccins et libérateurs : hors de propos comme repositionnement."""
    return not any((c.get("action") or "").upper().replace("_", " ") in ACTIONS_EXCLUES for c in p["cibles"])


def nettoyer(f):
    d = json.load(gzip.open(f, "rt", encoding="utf-8"))
    avant = len(d["pistes"])
    d["pistes"] = [p for p in d["pistes"] if acceptable(p)]
    if len(d["pistes"]) != avant:
        with gzip.open(f, "wt", encoding="utf-8", compresslevel=9) as g:
            json.dump(d, g, ensure_ascii=False, separators=(",", ":"))
    return d


def indexer():
    idx = {}
    for f in sorted(SORTIE.glob("*.json.gz")):
        d = nettoyer(f)
        idx[d["maladie"]] = {"jamais": sum(1 for p in d["pistes"] if p["publications"] == 0),
                             "peu": sum(1 for p in d["pistes"] if p["publications"] > 0), "examines": d["medicaments_examines"]}
    (SORTIE / "index.json").write_text(json.dumps(idx, ensure_ascii=False, indent=1) + "\n")


def main():
    reqs = json.loads(REQ.read_text())
    for mid in sys.argv[1:] or [k for k in reqs if not k.startswith("_")]:
        t = time.time()
        try:
            n, z, p = pistes(mid, reqs[mid])
            print(f"{mid}: {n} médicaments autorisés examinés, {z} jamais étudiés, {p} à peine étudiés ({time.time() - t:.0f} s)", flush=True)
        except Exception as e:
            print(f"{mid}: ÉCHEC {e}", flush=True)
    indexer()


if __name__ == "__main__":
    main()
