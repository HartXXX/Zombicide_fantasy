"""Count the rules-audit rows by status, per file and in all.

    python3 -I tools/audit/audit_counts.py            # a table for docs/rules-audit/README.md
    python3 -I tools/audit/audit_counts.py --check    # fail if the README's table differs from the count

A row is a table line in docs/rules-audit/0*.md whose third cell is one of the statuses below. ZBP_REPO points at
another checkout.
"""

import glob
import os
import sys

REPO = os.environ.get("ZBP_REPO") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
STATUSES = ["Implemented", "Partial", "Missing", "N/A"]


def count() -> list[tuple[str, dict[str, int]]]:
    out = []
    for path in sorted(glob.glob(os.path.join(REPO, "docs", "rules-audit", "0*.md"))):
        counts = {s: 0 for s in STATUSES}
        for line in open(path, encoding="utf-8"):
            if not line.startswith("|"):
                continue
            cells = [c.strip().strip("*") for c in line.strip().strip("|").split("|")]
            if len(cells) >= 4 and cells[2] in counts:
                counts[cells[2]] += 1
            elif len(cells) >= 4 and cells[0] not in ("Rule", "Card", "Skill") and not set(cells[0]) <= {"-"}:
                raise SystemExit(f"{os.path.basename(path)}: unknown status '{cells[2]}' in row '{cells[0]}'")
        out.append((os.path.basename(path), counts))
    return out


def table(rows: list[tuple[str, dict[str, int]]]) -> str:
    lines = ["| File | " + " | ".join(STATUSES) + " | Rows |", "|---|" + "---|" * (len(STATUSES) + 1)]
    total = {s: 0 for s in STATUSES}
    for name, counts in rows:
        for s in STATUSES:
            total[s] += counts[s]
        lines.append(f"| [{name[:2]}]({name}) | " + " | ".join(str(counts[s]) for s in STATUSES) + f" | {sum(counts.values())} |")
    lines.append("| **All** | " + " | ".join(f"**{total[s]}**" for s in STATUSES) + f" | **{sum(total.values())}** |")
    return "\n".join(lines)


def main() -> None:
    text = table(count())
    if "--check" in sys.argv:
        readme = open(os.path.join(REPO, "docs", "rules-audit", "README.md"), encoding="utf-8").read()
        if text not in readme:
            raise SystemExit("docs/rules-audit/README.md does not hold the current counts:\n" + text)
        print("README counts match")
        return
    print(text)


if __name__ == "__main__":
    main()
