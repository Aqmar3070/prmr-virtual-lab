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
import gzip, json, sys, time, urllib.parse, urllib.request, datetime
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
REQ = RACINE / "research-data" / "essais" / "requetes.json"
SORTIE = RACINE / "research-data" / "pistes-auto"
OT = "https://api.platform.opentargets.org/api/v4/graphql"
EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi"
SELS = {"HYDROCHLORIDE", "DIHYDROCHLORIDE", "ACETATE", "SODIUM", "POTASSIUM", "CALCIUM", "MESYLATE", "MALEATE", "TARTRATE", "BITARTRATE", "CITRATE", "SULFATE", "PHOSPHATE", "SUCCINATE", "FUMARATE", "BESYLATE", "TOSYLATE", "BROMIDE", "CHLORIDE", "HYDROBROMIDE", "MAGNESIUM", "DIPROPIONATE", "PROPIONATE", "VALERATE", "BENZOATE", "S-MALATE", "MALATE", "HYCLATE", "TROMETHAMINE", "MEGLUMINE", "HEMIFUMARATE", "MONOHYDRATE", "DIHYDRATE", "ANHYDROUS", "LYSINE", "ESYLATE", "DIMESYLATE", "NITRATE", "OXALATE", "PAMOATE", "LACTATE", "GLUCONATE", "HEXAHYDRATE", "TRIHYDRATE", "SESQUIHYDRATE", "MEDOXOMIL", "KAMEDOXOMIL", "CILEXETIL", "TANNATE", "DISODIUM", "HYDRATE", "BUTYRATE", "FUROATE", "ACETONIDE", "PIVALATE", "CYPIONATE", "ENANTHATE", "UNDECANOATE", "DECANOATE", "PALMITATE"}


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
 drugAndClinicalCandidates{rows{maxClinicalStage drug{id name drugType mechanismsOfAction{rows{mechanismOfAction}}}}}}}"""
Q_CIBLE = """query($e:String!){target(ensemblId:$e){drugAndClinicalCandidates{rows{drug{id name maximumClinicalStage
 mechanismsOfAction{rows{mechanismOfAction actionType targets{id}}}}}}}}"""

PREUVES = {"genetic_association": "génétique humaine", "somatic_mutation": "mutations des tumeurs",
           "known_drug": "médicaments connus", "affected_pathway": "voie biologique", "rna_expression": "expression des gènes",
           "literature": "littérature", "animal_model": "modèles animaux", "genetic_literature": "génétique (littérature)",
           "clinical": "données cliniques"}


_dernier = [0.0]


def compte_pubmed(medicament, requete_maladie):
    q = f'({medicament.lower()}) AND ({requete_maladie})'
    d = time.time() - _dernier[0]
    if d < 0.36:
        time.sleep(0.36 - d)
    _dernier[0] = time.time()
    r = json.loads(http(EUTILS + "?" + urllib.parse.urlencode({"db": "pubmed", "term": q, "rettype": "count", "retmode": "json"})
                        + "&tool=sante_remede_virtual_lab&email=noreply@anthropic.com"))
    return int(r["esearchresult"]["count"]), q


def pistes(mid, req):
    d = gql(Q_MALADIE, {"i": req["ot"], "n": N_CIBLES})["disease"]
    deja = {r["drug"]["id"] for r in d["drugAndClinicalCandidates"]["rows"] if r.get("drug")}
    deja_noms = {nom_base(r["drug"]["name"]) for r in d["drugAndClinicalCandidates"]["rows"] if r.get("drug")}
    candidats = {}
    for row in d["associatedTargets"]["rows"]:
        cible = row["target"]
        preuves = [PREUVES.get(x["id"], x["id"]) for x in sorted(row["datatypeScores"], key=lambda x: -x["score"]) if x["score"] >= 0.1]
        t = gql(Q_CIBLE, {"e": cible["id"]})["target"]
        for r in t["drugAndClinicalCandidates"]["rows"]:
            dr = r["drug"]
            if not dr or dr.get("maximumClinicalStage") != "APPROVAL" or dr["id"] in deja or nom_base(dr["name"]) in deja_noms:
                continue
            for m in ((dr.get("mechanismsOfAction") or {}).get("rows") or []):
                if any(x["id"] == cible["id"] for x in m["targets"]):
                    c = candidats.setdefault(nom_base(dr["name"]), {"chembl": dr["id"], "nom": nom_base(dr["name"]), "cibles": []})
                    if not any(x["ensembl"] == cible["id"] for x in c["cibles"]):
                        c["cibles"].append({"symbole": cible["approvedSymbol"], "nom": cible["approvedName"], "ensembl": cible["id"],
                                            "score": round(row["score"], 3), "preuves": preuves,
                                            "mecanisme": m["mechanismOfAction"], "action": m["actionType"]})
    sortie = []
    for c in candidats.values():
        n, q = compte_pubmed(c["nom"], req["pm"])
        if n <= 5:
            c["publications"] = n
            c["requete"] = q
            c["cibles"].sort(key=lambda x: -x["score"])
            sortie.append(c)
    sortie.sort(key=lambda c: (c["publications"] > 0, -c["cibles"][0]["score"]))
    donnees = {"maladie": mid, "date": datetime.date.today().isoformat(), "maladie_ot": {"id": d["id"], "nom": d["name"]},
               "requete_maladie": req["pm"], "medicaments_examines": len(candidats), "deja_en_essai": len(deja),
               "limites": "Association cible–maladie issue d'Open Targets ; mécanisme issu de ChEMBL (texte d'origine). "
                          "L'association ne dit pas s'il faut bloquer ou activer la cible. Compte PubMed (médicament ET maladie). "
                          "Piste jamais testée : ni preuve d'efficacité ni de sécurité.",
               "pistes": sortie,
               "deja_testes": sorted(({"chembl": r["drug"]["id"], "nom": r["drug"]["name"], "stade": r.get("maxClinicalStage") or "",
                                       "type": r["drug"].get("drugType") or "",
                                       "mecanisme": "; ".join(sorted({m["mechanismOfAction"] for m in ((r["drug"].get("mechanismsOfAction") or {}).get("rows") or [])}))}
                                      for r in d["drugAndClinicalCandidates"]["rows"] if r.get("drug")),
                                     key=lambda x: (ORDRE_STADE.get(x["stade"], 9), x["nom"]))}
    SORTIE.mkdir(parents=True, exist_ok=True)
    with gzip.open(SORTIE / f"{mid}.json.gz", "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(donnees, f, ensure_ascii=False, separators=(",", ":"))
    return len(candidats), sum(1 for c in sortie if c["publications"] == 0), sum(1 for c in sortie if c["publications"] > 0)


def indexer():
    idx = {}
    for f in sorted(SORTIE.glob("*.json.gz")):
        d = json.load(gzip.open(f, "rt", encoding="utf-8"))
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
