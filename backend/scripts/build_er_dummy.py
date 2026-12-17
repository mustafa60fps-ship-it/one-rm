"""
Builds frontend/src/features/er/data/erData.ts: a DUMMY list of ERs for the CA Platform ER dashboard.
No real ER data exists yet. Replace this file's output with real data later
(same field names) and the dashboard keeps working.

Usage (from the backend folder):  python scripts/build_er_dummy.py
No extra packages needed. Fixed random seed, so the output is the same every run.

Fields per ER:
  code, scope (CCER..SYER), sbu, description
  cases: accounts flagged per quarter [Q4 2025, Q1 2026, Q2 2026, Q3 2026]
  newAccount + recurringAccount = total accounts in the current quarter (Q3 2026)
  falsePositive, recurringIssue, missingAccount (in Q2 2026, not in Q3 2026)
  regulatory, financial          : impact flags (Yes / No)
  reviewedLast2Years, neverReviewed
  proposedReview, tested         : ER Proposed Review Q3 2026 / ER Tested in Q3 2026
  auditedLast3Q                  : audited in the last 3 quarters
  needConfirmation, issue        : outcome flags for selected ERs
  exposureB                      : current exposure, Rp billion
"""
import json
import random
from pathlib import Path

from paths import FEATURES

random.seed(20261210)
N = 383
N_NO_ACCOUNT = 170
SELECT_SCORE = 40   # minimum score for 'Selected ER' (must match frontend/src/features/er/ErDashboard.tsx)
QUARTERS = ['Q4 2025', 'Q1 2026', 'Q2 2026', 'Q3 2026']

SCOPES = [('CDER', 0.36), ('OPER', 0.20), ('DBER', 0.12), ('FDER', 0.10), ('CCER', 0.08), ('RR', 0.08), ('SYER', 0.06)]
SBU_BY_SCOPE = {
    'CDER': [('Mortgage', 0.45), ('Personal Loan', 0.30), ('Credit Card', 0.15), ('Corporate Service', 0.10)],
    'OPER': [('Cons Liability', 0.45), ('Corporate Service', 0.30), ('No Product', 0.25)],
    'DBER': [('Cons Liability', 0.45), ('Credit Card', 0.30), ('No Product', 0.25)],
    'FDER': [('Credit Card', 0.40), ('Personal Loan', 0.30), ('Cons Liability', 0.30)],
    'CCER': [('Credit Card', 0.85), ('No Product', 0.15)],
    'RR':   [('Mortgage', 0.55), ('Personal Loan', 0.45)],
    'SYER': [('Syariah Staff Loan', 0.60), ('Mortgage', 0.40)],
}
DESCRIPTIONS = {
    'CDER': ['Retail Loan {c} Appraisal ({x})', 'Mortgage Disbursement Without {d}', 'Personal Loan DBR Above Limit ({x})',
             'Credit Card Limit Increase Without {d}', 'Loan Restructured More Than Twice ({x})'],
    'OPER': ['Dormant Account Reactivated Without {d}', 'Manual Fee Waiver Above Authority', 'Account Opening Without {d}',
             'Back-dated Transaction Posting', 'Interest Rate Override Without Approval'],
    'DBER': ['Digital Onboarding Duplicate Device', 'Mobile Banking Limit Change Without {d}', 'Digital Loan Approved Outside Score Band'],
    'FDER': ['Multiple Applications Same Address', 'Rapid Fund Movement After Opening', 'Collateral Document Mismatch ({x})'],
    'CCER': ['Credit Card Payment Reversal Pattern', 'Card Limit Above Income Multiple', 'Cash Advance Exceeding Policy'],
    'RR':   ['Restructured Loan Re-default ({x})', 'Restructuring Without Updated Appraisal', 'Grace Period Extended Twice'],
    'SYER': ['Syariah Staff Loan Above Grade Limit', 'Syariah Financing Without {d}', 'Staff Loan Settlement Irregularity'],
}
FILL = {'c': ['Building Collateral', 'Land Collateral', 'Apartment Collateral'],
        'x': ['NPL > 6 Months', 'DPD > 90', 'Kol 2 > 3 Months', 'LTV > 80%'],
        'd': ['Supporting Document', 'Approval', 'Verification', 'Updated Appraisal']}


def pick(weighted):
    r, acc = random.random(), 0.0
    for v, w in weighted:
        acc += w
        if r <= acc:
            return v
    return weighted[-1][0]


def describe(scope):
    t = random.choice(DESCRIPTIONS[scope])
    for k, opts in FILL.items():
        t = t.replace('{' + k + '}', random.choice(opts))
    return t


# --- scoring (must match frontend/src/features/er/ErDashboard.tsx) ---
def score(e):
    total = e['newAccount'] + e['recurringAccount']
    q2, q3 = e['cases'][2], e['cases'][3]
    trend = (q3 - q2) / q2 if q2 else (1.0 if q3 else 0.0)
    g = 30 if trend > 0.5 else 20 if trend > 0.2 else 10 if trend >= 0 else 0
    v = 25 if total > 1000 else 15 if total >= 500 else 5
    fp = e['falsePositive'] / total if total else 0
    f = 5 if fp <= 0.10 else 0 if fp <= 0.25 else -5 if fp <= 0.50 else -10 if fp <= 0.75 else -15
    return g + v + f + (20 if e['regulatory'] else 0) + (15 if e['financial'] else 0) + \
        (-10 if e['reviewedLast2Years'] else 0) + (10 if e['neverReviewed'] else 0)


ers, used = [], set()
for i in range(N):
    scope = pick(SCOPES)
    while True:
        code = f'{scope}{random.randint(1, 16):03d}_{random.randint(1, 30):03d}'
        if code not in used:
            used.add(code)
            break
    ers.append({'code': code, 'scope': scope, 'sbu': pick(SBU_BY_SCOPE[scope]), 'description': describe(scope)})

# keep the ER shown in the reference screenshot
ref_idx = next(i for i, e in enumerate(ers) if e['scope'] == 'CDER')
clash = next((e for e in ers if e['code'] == 'CDER006_003'), None)
if clash is not None and clash is not ers[ref_idx]:
    clash['code'] = 'CDER006_031'
ers[ref_idx].update(code='CDER006_003', sbu='Mortgage', description='Retail Loan Building Collateral Appraisal (NPL > 6 Months)')

no_account = set(random.sample([i for i in range(N) if i != ref_idx], N_NO_ACCOUNT))
for idx, e in enumerate(ers):
    base = int(random.lognormvariate(4.9, 1.1))           # median ~130 accounts
    if idx in no_account:
        q2 = base if random.random() < 0.5 else 0
        cases = [int(q2 * random.uniform(0.6, 1.3)) if random.random() < 0.6 else 0,
                 int(q2 * random.uniform(0.7, 1.2)) if q2 else 0, q2, 0]
    else:
        mode = random.choices(['new', 'up', 'flat', 'down'], [0.30, 0.03, 0.51, 0.16])[0]
        if mode == 'new':                                   # first flagged this quarter
            q2, q3 = 0, max(1, base)
        else:
            q2 = max(1, base)
            q3 = int(q2 * {'up': random.uniform(1.15, 2.2), 'flat': random.uniform(0.92, 1.08), 'down': random.uniform(0.4, 0.88)}[mode]) or 1
        q1 = int(q2 * random.uniform(0.6, 1.1)) if q2 and random.random() < 0.6 else 0
        q0 = int(q1 * random.uniform(0.6, 1.1)) if q1 and random.random() < 0.6 else 0
        cases = [q0, q1, q2, q3]
    e['cases'] = cases
    q2, q3 = cases[2], cases[3]
    recurring = int(min(q2, q3) * random.uniform(0.3, 0.8)) if q3 and q2 and random.random() < 0.75 else 0
    e['recurringAccount'] = recurring
    e['newAccount'] = q3 - recurring
    e['missingAccount'] = max(0, q2 - recurring) if q3 else 0
    e['falsePositive'] = 0
    e['recurringIssue'] = 0
    e['regulatory'] = random.random() < 0.08
    e['financial'] = random.random() < 0.35
    r = random.random()
    e['reviewedLast2Years'] = r < 0.30
    e['neverReviewed'] = r > 0.62
    e['auditedLast3Q'] = random.random() < 0.50
    e['exposureB'] = round(random.uniform(0.1, 1.6) * (1 + q3 / 400), 1) if q3 else 0.0
    e['proposedReview'] = False
    e['tested'] = False
    e['needConfirmation'] = False
    e['issue'] = False

active = [e for e in ers if e['cases'][3] > 0]
for e in random.sample(active, 30):                         # ERs with false positives
    total = e['cases'][3]
    e['falsePositive'] = max(1, int(total * random.choice([0.05, 0.15, 0.35, 0.6, 0.85]) * random.uniform(0.8, 1.2)))
    e['falsePositive'] = min(e['falsePositive'], total)
for e in random.sample([x for x in active if x['recurringAccount'] > 0], 12):
    e['recurringIssue'] = random.choice([1, 1, 1, 2, 3, 21, 31, 67])
for e in random.sample(active, 30):
    e['proposedReview'] = True
for e in random.sample([x for x in active if x['proposedReview']], 15):
    e['tested'] = True

# outcome flags for ERs that pass the selection (not audited in last 3 quarters, score >= SELECT_SCORE)
selected = sorted([e for e in active if not e['auditedLast3Q'] and score(e) >= SELECT_SCORE], key=score, reverse=True)
for e in selected[:10]:
    e['needConfirmation'] = True
for e in selected[:5]:
    e['issue'] = True

# scale exposure so the active book adds up to about Rp 200 B
tot = sum(e['exposureB'] for e in ers) or 1
for e in ers:
    e['exposureB'] = round(e['exposureB'] * 200 / tot, 1)

out = FEATURES / 'er' / 'data' / 'erData.ts'
payload = {'quarters': QUARTERS, 'currentQuarter': QUARTERS[-1], 'ers': ers}
out.write_text('// GENERATED DUMMY DATA by scripts/build_er_dummy.py. Not real ERs.\n'
               '// Replace with real ER data using the same field names.\n'
               'const erData = ' + json.dumps(payload, separators=(',', ':'), ensure_ascii=False) + ';\n\nexport default erData;\n',
               encoding='utf-8')
print(f'Wrote {out}: {len(ers)} ERs, {len(active)} with accounts, {len(selected)} selected by the rule')
