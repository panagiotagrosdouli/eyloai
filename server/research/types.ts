export type ResearchWarning = {
  provider: string;
  code: string;
  message: string;
};

export type ResearchPaper = {
  index: number;
  title: string;
  abstract: string;
  year: number | null;
  citationCount: number;
  score: number;
  kept: boolean;
  tier: 'foundational' | 'frontier' | 'supporting';
  url: string;
  source: string;
};

export type ResearchPathway = {
  research_directions: Array<{ title: string; description: string; key_researcher_names: string[]; evidence: number[] }>;
  pathway: { start_here: Array<{ paper_index: number; reason: string }>; current_frontier: Array<{ paper_index: number; reason: string }> };
  goal_analysis: string;
  data_summary: { total_papers: number; total_researchers: number; date_range: string; top_researcher: string };
  key_findings: Array<{ finding: string; evidence: number[]; confidence: 'HIGH' | 'MEDIUM' | 'LOW' }>;
  research_gaps: string[];
  trends: Array<{ title: string; description: string; evidence: number[]; year_range: string }>;
  funding_opportunities: Array<{ title: string; type: string; description: string; match_reason: string; source: string; url: string }>;
  suggested_roles: Array<{ role: string; expertise: string; why_needed: string; evidence: number[] }>;
  roadmap: Array<{ timeframe: string; title: string; tasks: string[] }>;
  keywords: string[];
  confidence_overall: 'HIGH' | 'MEDIUM' | 'LOW';
};

export type ResearchPathwayResponse = {
  query: string;
  understanding: Record<string, unknown>;
  papers: ResearchPaper[];
  researchers: Array<Record<string, unknown>>;
  institutions: Array<Record<string, unknown>>;
  pathway: ResearchPathway;
  warnings: ResearchWarning[];
  meta: { cache: 'HIT' | 'MISS'; queries_used: string[]; generated_at: string; evidence_only: boolean };
};
