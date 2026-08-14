export interface ProfileRequest {
  domain: string;
  clientCriteria?: string;
}

export interface Firmographics {
  name: string;
  domain: string;
  headcount: number | null;
  industry: string | null;
  estimatedRevenue: string | null;
  keyExecutives: string[];
  raw: unknown;
}

export interface SearchIntel {
  companyNews: string[];
  hiringTrends: string[];
  productUpdates: string[];
  sources: string[];
}

export interface LeadSynthesis {
  company_overview: string;
  icp_match_score: number;
  icp_score_rationale: string;
  detected_pain_points: string[];
  recent_signals: string[];
  personalized_sales_hook: string;
}

export interface ProfileResponse {
  profileId: string;
  domain: string;
  firmographics: Firmographics;
  intelligence: SearchIntel;
  synthesis: LeadSynthesis;
}

export interface MarketAnalysisRequest {
  country: string;
  sector: string;
  hsCodes?: string[];
  clientCriteria?: string;
}

export interface MarketSynthesis {
  market_overview: string;
  opportunity_score: number;
  opportunity_rationale: string;
  market_drivers: string[];
  buyer_pain_points: string[];
  recent_signals: string[];
  recommended_outreach_angle: string;
}

export interface MarketAnalysisResponse {
  analysisId: string;
  country: string;
  sector: string;
  hsCodes: string[];
  intelligence: SearchIntel;
  synthesis: MarketSynthesis;
}

export interface LeadSearchRequest {
  domain: string;
  titles?: string[];
  seniorities?: string[];
  limit?: number;
}

export interface QualifiedLead {
  id: string;
  fullName: string;
  title: string | null;
  seniority: string | null;
  companyName: string;
  companyDomain: string;
  linkedinUrl: string | null;
  workEmail: string | null;
  companyWebsite: string;
  dataSources: string[];
}

export interface LeadSearchResponse {
  domain: string;
  leads: QualifiedLead[];
}

export interface MarketLeadSearchRequest {
  country: string;
  sector: string;
  hsCodes?: string[];
  companyLimit?: number;
  enrichEmails?: boolean;
}

export interface MarketCompanyLeads {
  companyName: string;
  companyDomain: string;
  companyWebsite: string;
  industry: string | null;
  headcount: number | null;
  leads: QualifiedLead[];
}

export interface MarketLeadSearchResponse {
  country: string;
  sector: string;
  hsCodes: string[];
  companies: MarketCompanyLeads[];
  totalLeads: number;
}

export type BatchStatus = "queued" | "processing" | "completed" | "completed_with_errors";
export type BatchItemStatus = "queued" | "processing" | "completed" | "failed";

export interface BatchSummary {
  batchId: string;
  status: BatchStatus;
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  createdAt: string;
  completedAt: string | null;
}

export interface BatchItemResult {
  id: number;
  domain: string;
  status: BatchItemStatus;
  attempts: number;
  error: string | null;
  profile: ProfileResponse | null;
}

export interface BatchDetails extends BatchSummary {
  items: BatchItemResult[];
}
