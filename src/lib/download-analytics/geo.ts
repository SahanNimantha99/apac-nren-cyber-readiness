import { join } from "node:path";
import ipaddr from "ipaddr.js";
import { directory } from "./policy";
type Range = {
  hi: string;
  countryCode: string;
  region: string | null;
  city: string | null;
};
type Reader = {
  prepare(sql: string): { get(key: string): Range | undefined };
  close(): void;
};
export function locate(ip: string, file = join(directory, "city.sqlite")) {
  let reader: Reader | undefined;
  try {
    const sqlite = process.getBuiltinModule("node:sqlite") as {
      DatabaseSync: new (
        path: string,
        options: { readOnly: boolean },
      ) => Reader;
    };
    reader = new sqlite.DatabaseSync(file, { readOnly: true });
    const hex = Buffer.from(ipaddr.parse(ip).toByteArray()).toString("hex");
    const key = (hex.length === 8 ? "4:" : "6:") + hex;
    const row = reader
      .prepare(
        "SELECT hi,countryCode,region,city FROM city WHERE lo<=? ORDER BY lo DESC LIMIT 1",
      )
      .get(key);
    if (!row || row.hi < key || !/^[A-Z]{2}$/.test(row.countryCode)) return {};
    return {
      countryCode: row.countryCode,
      country: new Intl.DisplayNames("en", { type: "region" }).of(
        row.countryCode,
      ),
      region: row.region,
      city: row.city,
    };
  } catch {
    return {};
  } finally {
    reader?.close();
  }
}
