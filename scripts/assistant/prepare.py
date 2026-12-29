"""Build the public corpus on a workstation. No URL or arbitrary input path is accepted."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public/tool-downloads"
docs = []

def document(name, title):
    path = PUBLIC / name
    record = dict(id=path.stem, title=title, url="/tool-downloads/" + name,
                  hash=hashlib.sha256(path.read_bytes()).hexdigest(), sections=[])
    docs.append(record)
    return path, record["sections"]

for name, title in [
    ("cybersecurity-improvement-guide-roadmap", "Cybersecurity Improvement Guide & Roadmap"),
    ("cybersecurity-maturity-evidence-guide", "Cybersecurity Maturity & Evidence Guide"),
    ("security-practices-verification-guide", "Security Practices & Verification Guide")]:
    path, sections = document(name + ".pdf", title)
    pages = subprocess.check_output(["pdftotext", "-layout", str(path), "-"]).decode().split("\f")
    for page, content in enumerate(pages, 1):
        lines = [line.strip() for line in content.splitlines() if line.strip()]
        if not lines:
            continue
        group = []
        for line in lines:
            if sum(map(len, group)) + len(line) > 1050 and group:
                sections.append(dict(label=f"Page {page} · {lines[0][:80]}", body="\n".join(group)))
                group = []
            group.append(line)
        if group:
            sections.append(dict(label=f"Page {page} · {lines[0][:80]}", body="\n".join(group)))

path, sections = document("cybersecurity-self-assessment-workbook.xlsx","Cybersecurity Self-Assessment Workbook")
book = load_workbook(path, read_only=True)
for row in range(5,24):
    q = [c.value for c in book["Questions"][row]]
    options = [c.value for c in book["Options"][row]][1:]
    sections.append(dict(label=f"Questions & Options row {row} · Q{q[0]} · {q[1]}",
        body=q[2]+"\n"+"\n".join(f"Level {i}: {o}" for i,o in enumerate(options,1))))
for sheet, start, end, cols in [("Start",5,27,2),("Scores",5,17,6),("Improvements",5,32,11)]:
    for number, cells in enumerate(book[sheet].iter_rows(min_row=start,max_row=end,max_col=cols,values_only=True),start):
        body="\n".join(str(c) for c in cells if c is not None)
        if body: sections.append(dict(label=f"{sheet} row {number}",body=body))
template=(ROOT/"services/registry-checker/templates/index.html").read_text()
fragment=re.search(r"Public security records.*?HTML &amp; CSV reports", template, re.S).group()
from html import unescape
body=" ".join(unescape(re.sub("<[^>]+>"," ",fragment)).split())
docs.append(dict(id="registry-checker",title="Public Registry Checker",url="/registry-checker/",
    hash=hashlib.sha256(body.encode()).hexdigest(),sections=[dict(label="Public security records",body=body)]))
# Publish only the reviewed, non-confidential technical description.
manual = (ROOT / "docs/REGISTRY_CHECKER.md").read_text()
technical = manual.split("## Technical checks\n", 1)[1].split("\n## ", 1)[0].strip()
asset = ROOT / "public/tool-downloads/registry-checker-guidance.txt"
asset.write_text(technical + "\n")
docs.append(dict(id="registry-checker-guidance", title="Registry Checker guidance",
    url="/tool-downloads/registry-checker-guidance.txt",hash=hashlib.sha256(asset.read_bytes()).hexdigest(),
    sections=[dict(label="Technical checks", body=technical)]))
(ROOT/"scripts/assistant/corpus.json").write_text(json.dumps(docs,ensure_ascii=False,indent=2)+"\n")

