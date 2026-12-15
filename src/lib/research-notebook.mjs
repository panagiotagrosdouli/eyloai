import { PAIRED_DESCRIPTIVE_CELL } from './research-notebook-paired.mjs';

/** Export a local, dependency-free Python notebook; never execute or upload user code. */
export function buildResearchNotebook({sha256,byteLength,rowCount,columnCount}) {
  if(typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256)||!Number.isSafeInteger(byteLength)||byteLength<1||byteLength>5*1024*1024||!Number.isSafeInteger(rowCount)||rowCount<1||rowCount>10000||!Number.isSafeInteger(columnCount)||columnCount<1||columnCount>50) throw new Error('A valid local CSV fingerprint and dimensions are required.');
  const markdown = (id,source)=>({cell_type:'markdown',id,metadata:{},source});
  const code = (id,source)=>({cell_type:'code',id,metadata:{},execution_count:null,outputs:[],source});
  return {
    nbformat:4,nbformat_minor:5,
    metadata:{kernelspec:{display_name:'Python 3',language:'python',name:'python3'},language_info:{name:'python'},eylo:{scope:'Local descriptive analysis starter; not a replay of EYLO statistical results',sha256,file_bytes:byteLength,data_rows:rowCount,columns:columnCount,raw_data_included:false}},
    cells:[
      markdown('instructions','# EYLO reproducibility starter\nEdit the local filename and column below. Run the cells in order in your own trusted Python environment. No file is embedded. The hash may identify predictable private files; do not share this notebook without review. If either input check fails, subsequent analysis is blocked until both checks succeed again. The analysis is a simple independent descriptive example, not an exact reproduction of EYLO parsing or statistics.'),
      code('file-identity',[
        'identity_verified = False','parse_verified = False','raw = None','header = None','rows = None',
        'from pathlib import Path','import hashlib, csv, io, math, statistics, sys',
        'FILE = Path("dataset.csv")  # Change to the original local CSV',
        'EXPECTED_SHA256 = "'+sha256+'"','EXPECTED_BYTES = '+byteLength,
        'with FILE.open("rb") as handle:','    raw = handle.read(EXPECTED_BYTES + 1)',
        'if len(raw) != EXPECTED_BYTES or hashlib.sha256(raw).hexdigest() != EXPECTED_SHA256:','    raise ValueError("File identity does not match the recorded CSV")',
        'identity_verified = True',
        'print("Exact file hash and size match. Python:", sys.version.split()[0])'
      ].join('\n')),
      code('parse-csv',[
        'parse_verified = False','header = None','rows = None',
        'if not globals().get("identity_verified", False) or raw is None:',
        '    raise ValueError("Run a successful file identity check first")',
        'if len(raw) != EXPECTED_BYTES or hashlib.sha256(raw).hexdigest() != EXPECTED_SHA256:',
        '    raise ValueError("Verified input bytes changed; repeat the identity check")',
        'reader = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)',
        'header = next(reader, [])','rows = list(reader)',
        'if len(header) != '+columnCount+' or len(rows) != '+rowCount+' or any(len(row) != len(header) for row in rows):','    raise ValueError("Parsed dimensions differ from EYLO; review CSV parser conventions")',
        'if any(not name.strip() for name in header) or len(set(header)) != len(header):','    raise ValueError("Empty or duplicate column names; resolve before analysis")',
        'parse_verified = True',
        'print("Rows:", len(rows), "Columns:", len(header))'
      ].join('\n')),
      markdown('analysis-notes','## Descriptive statistics\nSet COLUMN to an exact numeric header. Blank values are missing; nonnumeric or nonfinite values stop analysis. The sample standard deviation uses n−1. Results may disclose sensitive data. This example does not test assumptions or perform inference.'),
      code('descriptive',[
        'if not globals().get("identity_verified", False) or not globals().get("parse_verified", False):',
        '    raise ValueError("Complete successful identity and parse checks before analysis")',
        'if raw is None or len(raw) != EXPECTED_BYTES or hashlib.sha256(raw).hexdigest() != EXPECTED_SHA256:',
        '    raise ValueError("Input bytes changed; repeat identity and parse checks")',
        'COLUMN = None  # Replace with the exact column name, as a Python string',
        'if COLUMN not in header:','    raise ValueError("Set COLUMN to an existing header first")',
        'index = header.index(COLUMN)','values = []','missing = 0',
        'for row in rows:','    text = row[index].strip()','    if not text:','        missing += 1','        continue',
        '    number = float(text)','    if not math.isfinite(number):','        raise ValueError("Nonfinite numeric observation")','    values.append(number)',
        'if not values:','    raise ValueError("No numeric observations")',
        'print({"n": len(values), "missing": missing, "mean": statistics.mean(values), "median": statistics.median(values), "sample_sd": statistics.stdev(values) if len(values) > 1 else None})'
      ].join('\n')),
      markdown('paired-notes','## Optional paired descriptive statistics\nSet BEFORE and AFTER to distinct numeric headers. Each row must represent one matched unit; verify this yourself. Differences are AFTER minus BEFORE. Rows with either value missing are excluded and counted; nonnumeric or nonfinite observations stop analysis. The sample SD of differences uses n−1. No hypothesis test, confidence interval or causal conclusion is computed.'),
      code('paired-descriptive', PAIRED_DESCRIPTIVE_CELL)
    ]
  };
}
