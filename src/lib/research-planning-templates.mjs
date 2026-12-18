// Built-in, editable planning prompts. No template executes actions or approves a study.
const templates = [
  {
    id:'meta_analysis', label:'Meta-analysis', description:'Plan quantitative evidence synthesis',
    goal:'Plan a reproducible synthesis of comparable effect estimates, with explicit uncertainty and assumptions.',
    milestones:['Define eligibility and estimand','Register protocol and extraction plan','Extract effect estimates and variances','Assess risk of bias and comparability','Prespecify model and sensitivity analyses','Interpret heterogeneity and limitations','Report findings with transparent methods'],
    tasks:['Choose effect measure and direction','Document unit of analysis and dependent estimates','Check extracted estimates with a second reviewer','Prespecify common-effect or random-effects rationale','Evaluate heterogeneity and influence of individual studies','Consider whether small-study-effect assessment is appropriate','Export reproducible code and report uncertainty']
  },
  {
    id:'computational_research', label:'Computational Research', description:'Versioned data, code and environment',
    goal:'Develop a traceable computational study with a defined validation strategy and reproducible analysis environment.',
    milestones:['Define research question and evaluation criteria','Document data provenance and access permissions','Prepare versioned environment and dependencies','Build baseline and analysis pipeline','Validate against held-out data or reference calculations','Document uncertainty and limitations','Archive reproducibility materials'],
    tasks:['Record dataset identifiers and file hashes','Document preprocessing and exclusions','Pin dependencies and random seeds where appropriate','Define training, validation and test boundaries if applicable','Check leakage and independent validation','Run sensitivity checks','Prepare an environment manifest and reproduction instructions']
  },
  {
    id:'qualitative_study', label:'Qualitative Research', description:'Interviews, coding and reflexive analysis',
    goal:'Design a qualitative study aligned with its epistemological approach, sampling rationale and ethical safeguards.',
    milestones:['Define question and qualitative approach','Prepare sampling and ethics plan','Develop and pilot data collection guide','Collect and securely manage data','Develop and document analysis process','Review interpretations and reflexivity','Write transparent account of findings'],
    tasks:['Specify participant selection rationale','Review informed consent and confidentiality','Document researcher positionality','Define interview or observation guide','Record analytic decisions and coding revisions','Examine divergent cases where appropriate','Report context, limitations and transferability']
  },
  {
    id:'replication_study', label:'Replication Study', description:'Independent test of a reported finding',
    goal:'Plan a transparent replication of a specific reported finding and distinguish direct replication from conceptual extension.',
    milestones:['Identify original study and target effect','Obtain protocol and materials where permitted','Document replication scope and deviations','Prespecify precision and analysis plan','Collect or access data under approved conditions','Compare outcomes and uncertainty','Report results regardless of direction'],
    tasks:['Record original publication DOI and version','Identify unavailable materials and assumptions','Review sample size and precision rationale','Register primary outcome and analysis','Document deviations without retrospective relabeling','Compare effect estimates with uncertainty','Archive permitted materials and code']
  },
  {
    id:'scoping_review', label:'Scoping Review', description:'Map concepts and evidence coverage',
    goal:'Map the scope, characteristics and gaps of available evidence using a transparent search and selection process.',
    milestones:['Define question and review scope','Prepare protocol and eligibility criteria','Run documented literature searches','Screen sources and reconcile decisions','Chart relevant study characteristics','Summarize evidence coverage and limitations','Prepare review report'],
    tasks:['Choose an appropriate question framework','Record databases, search strings and dates','Deduplicate search records','Pilot screening and extraction forms','Record exclusion reasons at the appropriate stage','Distinguish evidence gaps from absence of retrieved studies','Use applicable scoping-review reporting guidance']
  },
  {
    id:'data_management', label:'Data Management Plan', description:'FAIR-oriented research data planning',
    goal:'Prepare a project-specific data management plan covering provenance, access, retention and responsible sharing.',
    milestones:['Inventory expected data and formats','Assess consent, legal and access requirements','Define documentation and versioning','Plan backup and controlled access','Review repository and licensing options','Define retention and disposal','Review plan with responsible parties'],
    tasks:['Record data owners and steward responsibilities','Separate identifiers from analytical data where appropriate','Document metadata and naming conventions','Plan secure backup and restoration testing','Assess sharing restrictions and license compatibility','Select a suitable repository if permitted','Record approval and review dates']
  }
];
export const RESEARCH_PLANNING_TEMPLATES=Object.freeze(templates.map(t=>Object.freeze({
  ...t, milestones:t.milestones.map((line,i)=>(i+1)+'. '+line).join('\n'),tasks:t.tasks.map(line=>'- '+line).join('\n')
})));
