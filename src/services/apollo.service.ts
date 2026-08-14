import axios from "axios";
import { env } from "../config/env";
import { Firmographics, MarketCompanyLeads, QualifiedLead } from "../types/lead.types";

interface ApolloOrganization {
  name?: unknown;
  primary_domain?: unknown;
  estimated_num_employees?: unknown;
  industry?: unknown;
  annual_revenue?: unknown;
  organization_revenue?: unknown;
  key_executives?: unknown;
}

interface ApolloPerson { id?: unknown; first_name?: unknown; last_name?: unknown; name?: unknown; title?: unknown; seniority?: unknown; linkedin_url?: unknown; organization?: { name?: unknown; primary_domain?: unknown; } }
interface ApolloCompany { name?: unknown; primary_domain?: unknown; website_url?: unknown; industry?: unknown; estimated_num_employees?: unknown; }

const asString = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;
const asNumber = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;

function executiveNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((executive) => {
    if (typeof executive !== "object" || executive === null) return [];
    const record = executive as Record<string, unknown>;
    const name = asString(record.name) ?? [asString(record.first_name), asString(record.last_name)].filter((part): part is string => part !== null).join(" ");
    return name ? [name] : [];
  });
}

export async function getFirmographics(domain: string): Promise<Firmographics> {
  try {
    const response = await axios.post<unknown>("https://api.apollo.io/api/v1/organizations/enrich", { domain }, { headers: { "Content-Type": "application/json", "X-Api-Key": env.APOLLO_API_KEY }, timeout: 15_000 });
    const body = response.data as Record<string, unknown>;
    const organization = (body.organization ?? body) as ApolloOrganization;
    return { name: asString(organization.name) ?? domain, domain: asString(organization.primary_domain) ?? domain, headcount: asNumber(organization.estimated_num_employees), industry: asString(organization.industry), estimatedRevenue: asString(organization.annual_revenue) ?? asString(organization.organization_revenue), keyExecutives: executiveNames(organization.key_executives), raw: response.data };
  } catch (error: unknown) {
    const message = axios.isAxiosError(error) ? error.response?.data : error;
    throw new Error(`Apollo enrichment failed: ${typeof message === "string" ? message : "request was rejected"}`);
  }
}

export async function findQualifiedLeads(domain: string, titles: string[], seniorities: string[], limit: number): Promise<QualifiedLead[]> {
  try {
    const response = await axios.post<unknown>("https://api.apollo.io/api/v1/mixed_people/api_search", {
      q_organization_domains_list: [domain], person_titles: titles, person_seniorities: seniorities, include_similar_titles: true, per_page: limit, page: 1
    }, { headers: { "Content-Type": "application/json", Accept: "application/json", "X-Api-Key": env.APOLLO_API_KEY }, timeout: 30_000 });
    const data = response.data as { people?: unknown };
    if (!Array.isArray(data.people)) return [];
    return data.people.flatMap((person): QualifiedLead[] => {
      if (typeof person !== "object" || person === null) return [];
      const candidate = person as ApolloPerson;
      const organization = candidate.organization;
      const fullName = asString(candidate.name) ?? [asString(candidate.first_name), asString(candidate.last_name)].filter((part): part is string => part !== null).join(" ");
      if (!fullName) return [];
      const linkedinUrl = asString(candidate.linkedin_url);
      return [{ id: asString(candidate.id) ?? fullName.toLowerCase().replace(/[^a-z0-9]+/g, "-"), fullName, title: asString(candidate.title), seniority: asString(candidate.seniority), companyName: asString(organization?.name) ?? domain, companyDomain: asString(organization?.primary_domain) ?? domain, linkedinUrl, workEmail: null, companyWebsite: `https://${domain}`, dataSources: ["Apollo People Search", "Company website", ...(linkedinUrl ? ["LinkedIn profile URL via Apollo"] : [])] }];
    });
  } catch (error: unknown) {
    const message = axios.isAxiosError(error) ? error.message : "request was rejected";
    throw new Error(`Apollo people search failed: ${message}`);
  }
}

export async function findMarketCompanies(country: string, sector: string, hsCodes: string[], limit: number): Promise<MarketCompanyLeads[]> {
  try {
    const keywords = [sector, ...hsCodes.map((code) => `HS ${code}`)];
    const response = await axios.post<unknown>("https://api.apollo.io/api/v1/mixed_companies/search", { organization_locations: [country], q_organization_keyword_tags: keywords, per_page: limit, page: 1 }, { headers: { "Content-Type": "application/json", Accept: "application/json", "X-Api-Key": env.APOLLO_API_KEY }, timeout: 30_000 });
    const data = response.data as { organizations?: unknown };
    if (!Array.isArray(data.organizations)) return [];
    return data.organizations.flatMap((organization): MarketCompanyLeads[] => {
      if (typeof organization !== "object" || organization === null) return [];
      const candidate = organization as ApolloCompany;
      const companyDomain = asString(candidate.primary_domain);
      if (!companyDomain) return [];
      return [{ companyName: asString(candidate.name) ?? companyDomain, companyDomain, companyWebsite: asString(candidate.website_url) ?? `https://${companyDomain}`, industry: asString(candidate.industry), headcount: asNumber(candidate.estimated_num_employees), leads: [] }];
    });
  } catch (error: unknown) { throw new Error(`Apollo organization search failed: ${axios.isAxiosError(error) ? error.message : "request was rejected"}`); }
}

export async function findMarketLeads(country: string, sector: string, hsCodes: string[], companyLimit: number, enrichEmails: boolean): Promise<MarketCompanyLeads[]> {
  const companies = await findMarketCompanies(country, sector, hsCodes, companyLimit);
  const titles = ["CEO", "Founder", "Co-Founder", "Chief", "VP", "Head", "Director"];
  const seniorities = ["founder", "c_suite", "vp", "head", "director"];
  const enriched = await mapWithConcurrency(companies, 3, async (company) => ({ ...company, leads: await findQualifiedLeads(company.companyDomain, titles, seniorities, 5) }));
  if (!enrichEmails) return enriched;
  return mapWithConcurrency(enriched, 3, async (company) => ({ ...company, leads: await mapWithConcurrency(company.leads, 3, enrichWorkEmail) }));
}

async function enrichWorkEmail(lead: QualifiedLead): Promise<QualifiedLead> {
  try {
    const response = await axios.post<unknown>("https://api.apollo.io/api/v1/people/match", undefined, { params: { id: lead.id, reveal_personal_emails: false }, headers: { Accept: "application/json", "X-Api-Key": env.APOLLO_API_KEY }, timeout: 30_000 });
    const data = response.data as { person?: { email?: unknown } };
    const email = asString(data.person?.email);
    return email ? { ...lead, workEmail: email, dataSources: [...lead.dataSources, "Apollo People Enrichment"] } : lead;
  } catch { return lead; }
}

async function mapWithConcurrency<T, U>(items: T[], concurrency: number, mapper: (item: T) => Promise<U>): Promise<U[]> {
  const output: U[] = new Array(items.length);
  let nextIndex = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const item = items[currentIndex];
      if (item === undefined) return;
      output[currentIndex] = await mapper(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return output;
}
