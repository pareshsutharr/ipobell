#!/usr/bin/env python3
"""Send KFintech's list of issues (id and name) to the BeIPOReady importer.

Runs on the owner's own computer, with the owner's PEEK project. PEEK reads the list from KFintech's
status page; this script only passes that list on. No PAN is read, used or sent.

  python3 send_kfintech_issues.py /path/to/PEEK            # send the list
  python3 send_kfintech_issues.py /path/to/PEEK --print    # only show the list, send nothing

Settings come from ~/.config/beipoready/registrar-import.env (never from the command line, never in git):
  REGISTRAR_IMPORT_KEY=...     the same value as the server secret REGISTRAR_IMPORT_KEY
  IMPORT_URL=https://<project>.supabase.co/functions/v1/import-registrar-issues
"""
import asyncio
import json
import os
import sys
import urllib.error
import urllib.request

SETTINGS = os.path.expanduser("~/.config/beipoready/registrar-import.env")


def settings() -> dict:
    out = {}
    try:
        with open(SETTINGS, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, value = line.split("=", 1)
                    out[key.strip()] = value.strip().strip('"')
    except FileNotFoundError:
        pass
    return out


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    only_print = "--print" in sys.argv
    if len(args) != 1 or not os.path.isdir(os.path.join(args[0], "app", "registrars")):
        print("Usage: send_kfintech_issues.py /path/to/PEEK [--print]", file=sys.stderr)
        return 2
    sys.path.insert(0, os.path.abspath(args[0]))
    from app.registrars.kfintech import KFintechAdapter  # the owner's PEEK project

    refs = asyncio.run(KFintechAdapter().discover())
    issues = [{"id": str(r.client_id), "name": str(r.name)} for r in refs]
    print(f"KFintech lists {len(issues)} issues.")
    if only_print:
        for i in issues:
            print(f"{i['id']} | {i['name']}")
        return 0

    cfg = settings()
    url, key = cfg.get("IMPORT_URL"), cfg.get("REGISTRAR_IMPORT_KEY")
    if not url or not key:
        print(f"Missing IMPORT_URL or REGISTRAR_IMPORT_KEY in {SETTINGS}", file=sys.stderr)
        return 2
    req = urllib.request.Request(
        url,
        data=json.dumps({"driver": "kfintech", "issues": issues}).encode("utf-8"),
        headers={"content-type": "application/json", "x-import-key": key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            body = json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        print(f"The importer answered HTTP {e.code}.", file=sys.stderr)
        return 1
    except Exception as e:  # network problems
        print(f"Could not reach the importer ({e.__class__.__name__}).", file=sys.stderr)
        return 1

    for s in body.get("stored", []):
        print(f"stored: {s['ipo']} = {s['id']}")
    print(f"already stored: {body.get('unchanged', 0)}")
    for name in body.get("unclear", []):
        print(f"unclear, enter by hand in the admin panel: {name}")
    for c in body.get("conflicts", []):
        print(f"different id already stored, left as it is: {c['ipo']} (stored {c['stored']}, list says {c['listed']})")
    for name in body.get("not_listed", []):
        print(f"not on KFintech's list yet: {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
