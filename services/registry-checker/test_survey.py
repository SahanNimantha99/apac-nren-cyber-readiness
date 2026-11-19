import base64
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import tempfile
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zipfile

import app as web
import survey

KEY = 'test-only-survey-signing-secret-123456789'
DATA = dict(name='LEARN', asn='AS38229', domain='learn.ac.lk', country='LK', aliases=[])


def identity(role='EDITOR', slug='learn', uid='test-user', exp=None):
    data = dict(uid=uid, role=role, slug=slug, exp=exp or time.time()+60)
    body = base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip('=')
    return body+'.'+hmac.new(KEY.encode(), body.encode(), hashlib.sha256).hexdigest()


def response(level=3):
    return {code: dict(answer=survey.OPTIONS[code][level-1], level=level) for code in set(survey.CODES.values())}


class SurveyTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, NREN_SURVEY_SECRET=KEY)
        self.env.start()

    def tearDown(self):
        self.env.stop()

    def test_final_workbook_federation_level_four_does_not_require_eccs(self):
        data = dict(status='available', responses=[response(4)])
        self.assertEqual(survey.comparison(data, 8, {'sirtfi': True, 'eccs_pass': False}, False), 'Supports checked portion')
        self.assertEqual(survey.comparison(data, 8, {'sirtfi': False, 'eccs_pass': True}, False), 'Differs on checked portion')

    def test_identity_signature_and_expiry(self):
        self.assertEqual(survey.principal(identity())['slug'], 'learn')
        for token in ('', 'invalid', identity()+'x', identity(exp=time.time()-60), identity(role='PENDING')):
            self.assertIsNone(survey.principal(token))

    def test_27_unique_catalog_entries(self):
        self.assertEqual(len(survey.CATALOG), 27)
        self.assertEqual(len({n['slug'] for n in survey.CATALOG}), 27)
        for n in survey.CATALOG:
            self.assertEqual(survey.match_nren(n['name'])['slug'], n['slug'])
        self.assertIsNone(survey.match_nren('LEARN extended'))

    def test_public_and_other_nren_cannot_read_workbook(self):
        args, _ = web.validate(DATA)
        with patch.object(survey, 'load_responses') as reader:
            self.assertIn('Sign in', survey.lookup(args, None)['status'])
            self.assertIn('restricted', survey.lookup(args, dict(role='EDITOR', slug='aarnet'))['status'])
            reader.assert_not_called()

    def test_project_viewer_cannot_read_private_survey_even_with_nren_link(self):
        args, _ = web.validate(DATA)
        with patch.object(survey, 'load_responses') as reader:
            principal = survey.principal(identity(role='VIEWER', slug='learn'))
            self.assertIsNone(principal)
            self.assertNotEqual(survey.lookup(args, principal)['status'], 'available')
            reader.assert_not_called()

    def test_target_identifiers_must_match(self):
        args, _ = web.validate({**DATA, 'domain': 'other.example'})
        with patch.object(survey, 'load_responses') as reader:
            self.assertIn('do not match', survey.lookup(args, dict(role='ADMIN'))['status'])
            reader.assert_not_called()

    def test_missing_source_is_not_no_submission(self):
        args, _ = web.validate(DATA)
        with patch.object(survey, 'load_responses', side_effect=FileNotFoundError('private path')):
            self.assertEqual(survey.lookup(args, dict(role='ADMIN')), {'status':'Survey data unavailable'})
        with patch.object(survey, 'load_responses', return_value={}):
            self.assertEqual(survey.lookup(args, dict(role='ADMIN')), {'status':'Survey not submitted'})

    def test_not_covered_is_independent_of_participation(self):
        for status in ('available', 'Survey not submitted', 'Sign in to compare survey answers'):
            self.assertEqual(survey.comparison({'status':status}, 4, {}, True), 'Not covered by survey')

    def test_duplicate_agreement_and_conflict(self):
        data = {'status':'available', 'responses':[response(), response()]}
        self.assertEqual(survey.describe(data, 1)['response_count'], 2)
        self.assertEqual(survey.comparison(data,1,{'all_valid':True},False), 'Confirms')
        data['responses'][1] = response(2)
        self.assertEqual(survey.comparison(data,1,{'all_valid':True},False), 'Survey responses differ')

    def test_unmapped_and_blank_are_not_negative(self):
        data = {'status':'available', 'responses':[response()]}
        data['responses'][0]['4.1'] = {'answer':'Uncoded wording', 'level':None}
        self.assertEqual(survey.comparison(data,1,{'all_valid':False},False), 'Survey answer unmapped')
        data['responses'][0]['4.1']['answer'] = ''
        self.assertEqual(survey.comparison(data,1,{},False), 'Survey answer missing')

    def test_membership_or_is_not_two_separate_claims(self):
        data = {'status':'available', 'responses':[response(3)]}
        for number in (5,6):
            self.assertEqual(survey.comparison(data,number,{'listed':False},False), 'Requires manual comparison')

    def test_higher_levels_do_not_imply_unstated_claims(self):
        data = {'status':'available', 'responses':[response(4)]}
        self.assertEqual(survey.comparison(data,1,{'all_valid':False},False),'Requires manual comparison')
        self.assertEqual(survey.comparison(data,2,{'filtering_percent':100},False),'Measurement only')
        self.assertEqual(survey.comparison(data,3,{'secure':True},False),'Supports checked portion')
        data['responses'] = [response(5)]
        self.assertEqual(survey.comparison(data,8,{'idp_listed':True},False),'Requires manual comparison')

    def test_partial_and_unavailable_evidence(self):
        data = {'status':'available', 'responses':[response()]}
        self.assertEqual(survey.comparison(data,1,{'all_valid':False,'some_valid':True},False),'Partially confirms')
        self.assertEqual(survey.comparison(data,1,{'all_valid':False},True),'Insufficient evidence')

    def test_parser_ignores_notes_and_preserves_unknowns(self):
        codes = list(survey.OPTIONS)
        headers = ['0.1. NREN name', *[code+'. Question' for code in codes]]
        values = [survey.OPTIONS[c][0] for c in codes]
        values[codes.index('7.1')] = 'An uncoded answer'
        rows = [headers, ['LEARN', *values], ['LEARN', *values], ['A notes row', 'Some notes']]
        book = SimpleNamespace(worksheets=[SimpleNamespace(values=rows)], close=lambda:None)
        with patch.object(survey,'load_workbook',return_value=book):
            parsed = survey.load_responses('unused')
            self.assertEqual(len(parsed['learn']),2)
            self.assertIsNone(parsed['learn'][0]['7.1']['level'])
        rows[1][0] = 'Unrecognised organisation'
        with patch.object(survey,'load_workbook',return_value=book):
            with self.assertRaises(ValueError): survey.load_responses('unused')

    def test_no_manual_claims_accepted(self):
        _, claims = web.validate({**DATA, 'claims':{'1':{'answer':'forged','all_valid':'yes'}}})
        self.assertEqual(claims,{})


class PrivateRunTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, NREN_SURVEY_SECRET=KEY)
        self.env.start()
        self.app = web.create_app(self.tmp.name)
        self.app.testing = True
        self.app.config['SESSION_COOKIE_PATH'] = '/'
        self.client = self.app.test_client()

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def run_job(self, data=DATA, token=None, responses=None):
        headers = {'X-NREN-Identity':token} if token else {}
        self.client.get('/',headers=headers)
        with self.client.session_transaction() as session:
            headers['X-CSRF-Token'] = session['csrf']
        with patch.object(survey,'load_responses',return_value=responses or {}), \
             patch.object(web.WebClient,'get',side_effect=web.core.Unavailable('Network unavailable')):
            result = self.client.post('/api/runs',json=data,headers=headers)
            self.assertEqual(result.status_code,202)
            jid = result.json['id']
            for _ in range(500):
                result = self.client.get('/api/runs/'+jid,headers=headers)
                if result.json['state'] in ('complete','error'): break
                time.sleep(.01)
        self.assertEqual(result.json['state'],'complete')
        self.assertEqual(len(result.json['rows']),8)
        return jid, headers, result.json

    def test_all_27_nrens_keep_all_eight_checks(self):
        import re
        for n in survey.CATALOG:
            with self.subTest(nren=n['slug']):
                # MMREN has no recorded ASN: test supplies an explicit test ASN, never infers one.
                asns = re.findall(r'AS\d+',n['asns'] or '')
                data = {**DATA,'name':n['name'],'domain':n['mainDomain'],'country':n['countryCode'],'asn':asns[0] if asns else 'AS64512'}
                _,_,result = self.run_job(data,identity(role='ADMIN'),{'learn':[response()]})
                expected = 'Insufficient evidence' if n['slug']=='learn' else 'Survey not submitted'
                self.assertEqual(result['rows'][0]['verdict'],expected)
                self.assertEqual(result['rows'][3]['verdict'],'Not covered by survey')

    def test_private_reports_and_logout_role_change_are_protected(self):
        answers = response()
        answers['7.1'] = dict(answer='<script>confidential sample</script>',level=None)
        jid, headers, result = self.run_job(token=identity(role='ADMIN'),responses={'learn':[answers]})
        self.assertEqual(result['rows'][4]['verdict'],'Survey answer unmapped')
        for kind in ('report','summary','csv','json','zip'):
            route = '/api/runs/'+jid+'/download/'+kind
            self.assertEqual(self.client.get(route,headers=headers).status_code,200)
            self.assertEqual(self.client.get(route).status_code,404)
            self.assertEqual(self.client.get(route,headers={'X-NREN-Identity':identity(slug='aarnet')}).status_code,404)
            self.assertEqual(self.client.get(route,headers={'X-NREN-Identity':identity(uid='other-user')}).status_code,404)
        report=self.client.get('/api/runs/'+jid+'/download/report',headers=headers).data
        self.assertIn(b'&lt;script&gt;',report)
        self.assertNotIn(b'<script>',report)
        self.assertEqual(self.client.post('/api/runs/'+jid+'/review/5',json={'note':'review','listed':'no'},headers=headers).status_code,200)
        bundle=self.client.get('/api/runs/'+jid+'/download/zip',headers=headers).data
        with zipfile.ZipFile(io.BytesIO(bundle)) as z:
            self.assertFalse(any(n.endswith('.xlsx') for n in z.namelist()))

    def test_public_runs_do_not_reveal_private_answers(self):
        _,_,result=self.run_job(responses={'learn':[response()]})
        self.assertTrue(all(not r['survey_answer'] for r in result['rows']))
        self.assertIn('Sign in',result['rows'][0]['verdict'])

    def test_private_source_is_not_served(self):
        for path in ('/survey-catalog.json','/survey-options.json','/data/private/responses.xlsx','/survey/responses.xlsx'):
            self.assertEqual(self.client.get(path).status_code,404)
        self.assertNotIn(b'data-claim',self.client.get('/').data)


class AnnualComparisonTests(PrivateRunTests):
    def signed(self, value, uid='test-user', slug='learn', expiry=None):
        body=base64.urlsafe_b64encode(json.dumps(dict(uid=uid,slug=slug,exp=expiry or time.time()+60,survey=value)).encode()).decode().rstrip('=')
        return body+'.'+hmac.new(KEY.encode(),('registry-comparison.'+body).encode(),hashlib.sha256).hexdigest()
    def test_annual_report_year_and_private_downloads(self):
        value=dict(status='available',year=2030,source='approved assessment',responses=[response(4)])
        with patch.object(survey,'load_responses') as reader:
            jid,headers,result=self.run_job(data={**DATA,'_survey':self.signed(value)},token=identity())
            reader.assert_not_called()
        self.assertEqual(result['survey_year'],2030)
        for kind in ('report','summary','csv','json'):
            route='/api/runs/'+jid+'/download/'+kind
            self.assertIn(b'2030',self.client.get(route,headers=headers).data)
            self.assertEqual(self.client.get(route).status_code,404)
    def test_signature_binding_expiry_and_baseline(self):
        args,_=web.validate(DATA);who=survey.principal(identity());value=dict(status='baseline')
        for token in [self.signed(value)+'x',self.signed(value,uid='other'),self.signed(value,slug='other'),self.signed(value,expiry=time.time()-1)]:
            with patch.object(survey,'load_responses') as reader:
                self.assertEqual(survey.lookup(args,who,token)['status'],'Survey data unavailable');reader.assert_not_called()
        with patch.object(survey,'load_responses',return_value={'learn':[response()]}):self.assertEqual(survey.lookup(args,who,self.signed(value))['year'],2026)
        with patch.dict(os.environ,NREN_REQUIRE_COMPARISON='true'):self.assertEqual(survey.lookup(args,who)['status'],'Survey data unavailable')


@unittest.skipUnless(os.environ.get('NREN_TEST_SURVEY'), 'Set NREN_TEST_SURVEY to test the original private workbook')
class OriginalWorkbookTests(unittest.TestCase):
    def test_original_responses_and_known_dry_run_counts(self):
        path = os.environ['NREN_TEST_SURVEY']
        parsed = survey.load_responses(path)
        self.assertEqual(len(parsed),9)
        self.assertEqual(sum(map(len,parsed.values())),10)
        self.assertEqual(len(parsed['learn']),2)
        self.assertEqual(survey.describe({'status':'available','responses':parsed['learn']},1)['status'],'available')
        self.assertEqual(survey.describe({'status':'available','responses':parsed['learn']},5)['status'],'Survey responses differ')
        self.assertEqual(sum(a['level'] is None and bool(a['answer']) for rows in parsed.values() for row in rows for a in row.values()),2)


if __name__ == '__main__':
    unittest.main()
