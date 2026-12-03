#!/usr/bin/env python3
"""Affiche le résumé complet d'articles PubMed, pour rédiger une fiche vérifiée.
Usage : python3 scripts/resume.py PMID [PMID ...]"""
import sys, urllib.parse, urllib.request, xml.etree.ElementTree as ET, re
ids = ",".join(a for a in sys.argv[1:] if a.isdigit())
u = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?" + urllib.parse.urlencode(
    {"db": "pubmed", "id": ids, "retmode": "xml"}) + "&tool=sante_remede_virtual_lab&email=noreply@anthropic.com"
r = ET.fromstring(urllib.request.urlopen(u, timeout=90).read())
for art in r.findall("PubmedArticle"):
    t = lambda e: re.sub(r"\s+", " ", "".join(e.itertext())).strip() if e is not None else ""
    doi = next((x.text for x in art.findall(".//ArticleId") if x.get("IdType") == "doi"), "")
    au = [a.findtext("LastName") or "" for a in art.findall(".//Author")]
    print("=" * 70)
    print(f"PMID {art.findtext('.//PMID')} · doi:{doi} · {art.findtext('.//ISOAbbreviation') or ''} "
          f"{art.findtext('.//PubDate/Year') or ''} · {au[0] if au else ''} et coll. ({len(au)} auteurs)")
    print(t(art.find(".//ArticleTitle")))
    court = "--court" in sys.argv
    garde = re.compile(r"result|conclu|interpret|finding|method|intervention|participant|patient|design|synthesis|included stud|outcome", re.I)
    for p in art.findall(".//Abstract/AbstractText"):
        lab = p.get("Label") or p.get("NlmCategory") or ""
        if court and lab and not garde.search(lab):
            continue
        txt = t(p)
        if court and len(txt) > 1400:
            txt = txt[:1400] + " […]"
        print(f"[{lab}] {txt}")
    pt = [t(x) for x in art.findall(".//PublicationType")]
    print("Types :", ", ".join(pt))
