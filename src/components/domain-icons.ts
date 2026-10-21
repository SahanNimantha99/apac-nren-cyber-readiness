import { Building2, Globe, Network, Radar, ShieldCheck, Siren, Users, type LucideIcon } from "lucide-react";

/** One icon per domain, used everywhere a domain is shown. */
export const DOMAIN_ICON: Record<string, LucideIcon> = {
  GOV: Building2,
  MON: Radar,
  IR: Siren,
  RDS: Network,
  TAS: Users,
  BCP: ShieldCheck,
  COORD: Globe,
};

export const domainIcon = (key: string): LucideIcon => DOMAIN_ICON[key] ?? ShieldCheck;
