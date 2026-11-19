"""Private, read-only 2026 survey lookup. Never sends survey data to public sources."""
import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import time

from dotenv import dotenv_values
from openpyxl import load_workbook

HERE = Path(__file__).resolve().parent
CATALOG = json.loads((HERE / 'survey-catalog.json').read_text(encoding='utf-8'))
OPTIONS = json.loads((HERE / 'survey-options.json').read_text(encoding='utf-8'))
CODES = {1: '4.1', 2: '4.1', 3: '4.2', 5: '7.1', 6: '7.1', 7: '3.3', 8: '5.2'}



def norm(value):
    return ' '.join(str(value or '').replace('\u2019', "'").lower().split())


def project_root():
    # No fixed parents[2]: the Docker image keeps this module directly in /app.
    return next((p for p in HERE.parents if (p / 'package.json').is_file()
                 and (p / 'src/lib/session.ts').is_file()), None)


def setting(name):
    if name in os.environ:
        return os.environ[name]
    root = project_root()
    if root:
        # Matches Next's local-development precedence; only selected settings are read.
        for filename in ('.env.development.local', '.env.local', '.env.development', '.env'):
            values = dotenv_values(root / filename)
            if values.get(name) is not None:
                return values[name]
    return None


def principal(token):
    """Accept only short-lived, server-signed identity, never browser form claims."""
    key = setting('NREN_SURVEY_SECRET') or setting('SESSION_SECRET')
    if not token or not key or len(key) < 32:
        return None
    try:
        if len(token) > 4096:
            return None
        body, signature = token.split('.')
        expected = hmac.new(key.encode(), body.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            return None
        data = json.loads(base64.urlsafe_b64decode(body + '=' * (-len(body) % 4)))
        if not time.time() < data['exp'] <= time.time() + 90:
            return None
        if data.get('role') not in ('ADMIN', 'EDITOR', 'APPROVER') or not isinstance(data.get('uid'), str):
            return None
        return data
    except (ValueError, TypeError, KeyError):
        return None


def match_nren(name):
    matches = [n for n in CATALOG if norm(name) in
               {norm(v) for v in [n['slug'], n['name'], n['fullName'], *n.get('aliases', [])]}]
    return matches[0] if len(matches) == 1 else None


def survey_path():
    configured = setting('NREN_SURVEY_FILE')
    if configured:
        p = Path(configured)
        if p.is_absolute():
            return p
        return (project_root() or HERE) / p
    return (project_root() or HERE) / 'data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx'


def load_responses(path=None):
    """Ignore note rows; retain distinct respondents and unknown wording without coding it."""
    wb = load_workbook(path or survey_path(), read_only=True, data_only=True)
    try:
        rows = iter(wb.worksheets[0].values)
        headers = next(rows)
        columns = {}
        for i, h in enumerate(headers):
            match = re.match(r'^\s*(\d+\.\d+)\.?(?:\s|$)', str(h or ''))
            if match:
                if match[1] in columns:
                    raise ValueError('Duplicate survey question header')
                columns[match[1]] = i
        if not {'0.1', *OPTIONS}.issubset(columns):
            raise ValueError('Survey headers do not match the 2026 questionnaire')
        result = {}
        for row in rows:
            cell = lambda code: str(row[columns[code]] or '').strip() if columns[code] < len(row) else ''
            if sum(bool(cell(code)) for code in OPTIONS) < 5:
                continue
            nren = match_nren(cell('0.1'))
            # A failed identity mapping makes absence uncertain; do not label it not submitted.
            if not nren:
                raise ValueError('An NREN response needs identity mapping')
            answers = {}
            for code in set(CODES.values()):
                answer = cell(code)
                levels = [i + 1 for i, label in enumerate(OPTIONS[code]) if norm(answer) == norm(label)]
                answers[code] = {'answer': answer, 'level': levels[0] if len(levels) == 1 else None}
            result.setdefault(nren['slug'], []).append(answers)
        return result
    finally:
        wb.close()


def signed_comparison(token, identity, slug):
    key = setting('NREN_SURVEY_SECRET') or setting('SESSION_SECRET')
    try:
        if not isinstance(token, str) or len(token) > 24000 or not key or len(key) < 32: return None
        body, signature = token.split('.')
        expected = hmac.new(key.encode(), ('registry-comparison.' + body).encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected): return None
        data = json.loads(base64.urlsafe_b64decode(body + '=' * (-len(body) % 4)))
        if data.get('uid') != identity.get('uid') or data.get('slug') != slug or not time.time() < data['exp'] <= time.time() + 90: return None
        value = data['survey']
        if not isinstance(value, dict) or not isinstance(value.get('status'), str): return None
        if value['status'] == 'available':
            if not isinstance(value.get('year'), int) or not isinstance(value.get('responses'), list) or len(value['responses']) != 1: return None
            for code in set(CODES.values()):
                answer = value['responses'][0][code]
                if not isinstance(answer.get('answer'), str) or answer.get('level') not in (None, 1, 2, 3, 4, 5): return None
        return value
    except (ValueError, TypeError, KeyError): return None


def lookup(args, identity, comparison_token=None):
    if not identity:
        return {'status': 'Sign in to compare survey answers'}
    nren = match_nren(args.name)
    if not nren:
        return {'status': 'NREN not matched for survey comparison'}
    if identity['role'] != 'ADMIN' and identity.get('slug') != nren['slug']:
        return {'status': 'Survey comparison restricted to your NREN'}
    asns = re.findall(r'AS\d+', nren['asns'] or '')
    if args.domain != nren['mainDomain'] or args.country != nren['countryCode'] or (asns and args.asn not in asns):
        return {'status': 'Network details do not match the survey NREN'}
    if comparison_token is not None:
        selected = signed_comparison(comparison_token, identity, nren['slug'])
        if not selected: return {'status': 'Survey data unavailable'}
        if selected['status'] != 'baseline': return selected
    elif setting('NREN_REQUIRE_COMPARISON') == 'true':
        return {'status': 'Survey data unavailable'}
    try:
        responses = load_responses().get(nren['slug'], [])
    except Exception:
        # Never leak file paths, raw rows or respondent details to a public run or logs.
        return {'status': 'Survey data unavailable'}
    if not responses:
        return {'status': 'Survey not submitted'}
    return {'status': 'available', 'responses': responses, 'year': 2026, 'source': 'original survey'}


def describe(survey, number):
    if number not in CODES:
        return {'status': 'Not covered by survey', 'answer': '', 'level': None}
    if survey['status'] != 'available':
        return {'status': survey['status'], 'answer': '', 'level': None}
    answers = [r[CODES[number]] for r in survey['responses']]
    if any(a.get('status') for a in answers):
        return {'status': next(a['status'] for a in answers if a.get('status')), 'answer': '', 'level': None}
    texts = list(dict.fromkeys(a['answer'] for a in answers if a['answer']))
    text = ' | '.join(texts)
    levels = {a['level'] for a in answers}
    if not texts:
        status = 'Survey answer missing'
    elif any(not a['answer'] for a in answers):
        status = 'Survey answer missing in one response'
    elif None in levels:
        status = 'Survey answer unmapped'
    elif len(levels) > 1:
        status = 'Survey responses differ'
    else:
        status = 'available'
    return {'status': status, 'answer': text, 'level': next(iter(levels)) if status == 'available' else None,
            'question': CODES[number], 'response_count': len(answers)}


def comparison(survey, number, facts, missing):
    item = describe(survey, number)
    if item['status'] != 'available':
        return item['status']
    level = item['level']
    if number == 2:
        # APNIC is an external measurement, not proof of local ROV configuration.
        return 'Insufficient evidence' if missing else 'Measurement only'
    expected = None
    partial = False
    if number == 1:
        if level in (1, 2): expected = {'some_valid': False}
        if level == 3: expected = {'all_valid': True}
    elif number == 3:
        if level in (1, 2): expected = {'signed': False}
        if level == 3: expected = {'signed': True}
        if level == 4: expected, partial = {'secure': True}, True
    elif number in (5, 6):
        # Level 3 says APCERT OR FIRST; neither individual directory can disprove it.
        # Higher choices describe cooperation/leadership, not an explicit membership claim.
        if level == 1: expected = {'listed': False}
    elif number == 7:
        expected = {'status': {1: 'Not listed', 2: 'Not listed', 3: 'Listed', 4: 'Accredited', 5: 'Certified'}[level]}
    elif number == 8:
        if level in (1, 2): expected = {'idp_listed': False}
        if level == 3: expected, partial = {'idp_listed': True}, True
        if level == 4: expected, partial = {'sirtfi': True}, True
    if expected is None:
        return 'Requires manual comparison'
    if missing or any(k not in facts for k in expected):
        return 'Insufficient evidence'
    if expected == {'all_valid': True} and not facts['all_valid'] and facts.get('some_valid'):
        return 'Partially confirms'
    matches = [facts[k] == v for k, v in expected.items()]
    if partial:
        return 'Supports checked portion' if all(matches) else 'Differs on checked portion'
    return 'Confirms' if all(matches) else 'Partially confirms' if any(matches) else 'Contradicts'
