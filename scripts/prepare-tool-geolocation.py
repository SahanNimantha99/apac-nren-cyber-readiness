"""Convert an official DB-IP City Lite CSV.GZ to a local range index."""
import csv
import gzip
import ipaddress
import os
from pathlib import Path
import sqlite3
import sys
import tempfile


def convert(source, output):
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=output.parent)
    os.close(fd)
    try:
        db = sqlite3.connect(tmp)
        try:
            with db, gzip.open(source, "rt", encoding="utf-8-sig", newline="") as feed:
                db.execute("CREATE TABLE city(lo TEXT PRIMARY KEY,hi TEXT,countryCode TEXT,region TEXT,city TEXT) WITHOUT ROWID")
                def rows():
                    for start, end, _, country, region, city, *_ in csv.reader(feed):
                        a, b = ipaddress.ip_address(start), ipaddress.ip_address(end)
                        if a.version != b.version or int(a) > int(b):
                            raise ValueError("Invalid address range")
                        prefix = str(a.version) + ":"
                        yield prefix+a.packed.hex(), prefix+b.packed.hex(), country, region[:160] or None, city[:160] or None
                db.executemany("INSERT INTO city VALUES(?,?,?,?,?)", rows())
                if not db.execute("SELECT 1 FROM city LIMIT 1").fetchone():
                    raise ValueError("Empty database")
        finally:
            db.close()
        os.chmod(tmp, 0o644)
        os.replace(tmp, output)
    finally:
        Path(tmp).unlink(missing_ok=True)


if __name__ == "__main__":
    convert(*sys.argv[1:])
