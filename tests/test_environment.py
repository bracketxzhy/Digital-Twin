import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app import agents, environment
from backend.app.storage import TwinStore, get_store


class PermissionGateTests(unittest.TestCase):
    def setUp(self):
        self.db=TwinStore(':memory:')
        self.addCleanup(self.db.close)
        self.directory=Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.workspace=self.directory/'workspaces'
        self.enterContext(patch('backend.app.agents.PROJECT_ROOT',self.workspace))
        self.enterContext(patch('backend.app.files.PROJECT_ROOT',self.workspace))
        self.folder=self.directory/'authorized'
        self.folder.mkdir()
        self.file=self.folder/'README.md'
        self.file.write_text('Before',encoding='utf-8')
        app=FastAPI()
        app.include_router(environment.router)
        app.include_router(agents.router)
        app.dependency_overrides[get_store]=lambda:self.db
        self.client=self.enterContext(TestClient(app,headers={'X-World-Action':'interactive'}))

    def post(self,endpoint,**fields):
        r=self.client.post('/api/environment/'+endpoint,json=fields)
        self.assertTrue(r.is_success,r.text)
        return r.json()

    def state(self):
        return self.client.get('/api/environment').json()

    def prepare(self,op='modify'):
        return self.post('jobs',operation=op,name='Notebook',path=str(self.folder),filename='README.md')

    def grant(self,job):
        return self.post('jobs/'+job['id']+'/grant',permissions=['read','modify'])

    def test_A_confirmed_modification_and_replay_protection(self):
        job=self.prepare()
        self.assertEqual(job['status'],'pending')
        target='jobs/'+job['id']
        self.assertEqual(self.client.post('/api/environment/'+target+'/execute').status_code,409)
        granted=self.grant(job)
        self.assertEqual(granted['status'],'travel')
        self.assertEqual(self.state()['plots'][0]['id'],granted['resource_id'])
        preview=self.post(target+'/execute')
        self.assertEqual(preview['original'],'Before')
        self.assertEqual(self.file.read_text(),'Before')
        answer={'content':'After','revision':preview['revision'],'overwrite':True}
        self.assertEqual(self.post(target+'/confirm',**answer)['status'],'completed')
        self.assertEqual(self.file.read_text(),'After')
        self.assertEqual(self.client.post('/api/environment/'+target+'/confirm',json=answer).status_code,409)
        self.assertTrue(self.state()['plots'][0]['harvested'])
        self.assertEqual(self.state()['audit'][0]['action'],'modify')

    def test_B_denial_preserves_disk(self):
        request=self.prepare()
        result=self.post('jobs/'+request['id']+'/deny')
        self.assertEqual(result['status'],'permission_denied')
        self.assertEqual(self.file.read_text(),'Before')
        self.assertEqual(self.state()['plots'],[])

    def test_C_revoke_during_review(self):
        job=self.grant(self.prepare('read'))
        self.assertEqual(self.post('jobs/'+job['id']+'/execute')['output']['content'],'Before')
        key=self.prepare()['id']
        review=self.post('jobs/'+key+'/execute')
        self.post('resources/'+job['resource_id']+'/revoke')
        self.assertEqual(self.client.post('/api/environment/jobs/'+key+'/confirm',json={
            'revision':review['revision'],'content':'After','overwrite':True}).status_code,403)
        self.assertEqual(self.file.read_text(),'Before')
        self.assertEqual(self.prepare('read')['status'],'pending')
        self.assertFalse(self.state()['plots'])

    def test_model_draft_requires_consent_and_does_not_write(self):
        job=self.grant(self.prepare())
        target='jobs/'+job['id']
        self.post(target+'/execute')
        with patch('backend.app.environment.complete',return_value=('Draft','test')) as provider:
            self.assertEqual(self.client.post('/api/environment/'+target+'/draft',json={
                'instructions':'Improve this','share_text':False}).status_code,422)
            provider.assert_not_called()
            result=self.post(target+'/draft',instructions='Improve this',share_text=True)
            self.assertEqual(result['content'],'Draft')
            self.assertNotIn(str(self.folder),str(provider.call_args.args[2]))
            self.assertEqual(self.file.read_text(),'Before')
            self.post('resources/'+job['resource_id']+'/revoke')
            self.assertEqual(self.client.post('/api/environment/'+target+'/draft',json={
                'instructions':'Improve this','share_text':True}).status_code,403)
            self.assertEqual(provider.call_count,1)

    def test_empty_grants_after_restart(self):
        self.grant(self.prepare('connect'))
        with patch('backend.app.environment.SESSION','other-server'):
            self.assertEqual(self.state()['plots'],[])

    def test_E_no_implicit_sharing(self):
        home=self.grant(self.prepare('connect'))
        for separate in (False,True):
            peer=self.client.post('/api/agents',json={'name':str(separate),'role':'Editor','new_zone':separate}).json()
            headers={'X-Agent-Id':peer['id']}
            self.assertEqual(self.client.get('/api/environment',headers=headers).json()['plots'],[])
            self.assertEqual(self.client.post('/api/environment/jobs',headers=headers,json={
                'operation':'read','resource_id':home['resource_id'],'filename':'README.md'}).status_code,404)

    def test_copy_to_workspace_has_distinct_artifact(self):
        job=self.grant(self.prepare('copy'))
        target='jobs/'+job['id']
        self.assertEqual(self.post(target+'/execute')['status'],'delivery')
        delivered=self.post(target+'/deliver')
        self.assertEqual(delivered['status'],'completed')
        self.assertEqual(Path(delivered['output']['saved_path']).read_text(),'Before')
        self.assertEqual(self.db.get('artifact',delivered['artifact_id'])['content'],'Before')
        self.assertFalse(self.db.all('memory'))
        self.assertEqual(self.db.all('event')[0]['related_task_id'],job['id'])

    def test_only_confirmed_browser_actions(self):
        self.assertEqual(self.client.post('/api/environment/jobs',headers={'X-World-Action':'other'},json={}).status_code,403)
        self.assertEqual(self.client.post('/api/environment/jobs',headers={'Origin':'https://example.com'},json={}).status_code,403)
