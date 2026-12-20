import json
import unittest
from unittest.mock import Mock
from stock import search

class Check(unittest.TestCase):
    def setUp(self):
        self.profile=dict(enabled=True,method='GET',search='https://example.invalid/search?query=')
        self.connect=Mock()
        self.con=self.connect.return_value
        self.res=self.con.getresponse.return_value
        self.res.status=200
        self.wh=dict(title='Минск',count_m2='23,4',soon=[dict(date='25.12',count_m2='100'),dict(date='28.12',count_m2='7,5')])
        self.obj=dict(result=dict(items=[dict(code='001',title='Дуб',cost_m2=77,phone='private',at_warehouse=[self.wh,dict(title='Брест',count_m2='0',soon=[])])]))
        self.res.read.return_value=json.dumps(self.obj).encode()

    def run_search(self,q='Дуб 12'):
        return search(self.profile,('demo','pass'),q,self.connect)
    def test_select(self):
        d=self.run_search()
        self.assertEqual(self.con.request.call_args.args,('GET','/search?query=%D0%94%D1%83%D0%B1%2012'))
        self.assertNotIn('private',str(d))
        self.assertNotIn('cost',str(d))
        warehouses=d['items'][0]['warehouses']
        self.assertEqual([x['qty'] for x in warehouses],[23.4,0])
        self.assertEqual(warehouses[0]['incoming'][1]['qty'],7.5)
    def test_reject(self):
        for q in ['','?','abc&action=save','ab#xx','%%','a'*65]:
            with self.assertRaises(ValueError): self.run_search(q)
        for k,v in [('method','POST'),('enabled',False),('search','http://example.invalid/?q=')]:
            old=self.profile[k]; self.profile[k]=v
            with self.assertRaises(RuntimeError): self.run_search()
            self.profile[k]=old
        self.connect.assert_not_called()
    def test_bad_upstream(self):
        for code in (301,302,307,401,404,500):
            self.res.status=code
            with self.assertRaises(RuntimeError): self.run_search()
        self.assertEqual(self.con.request.call_count,6)
    def test_missing_is_not_zero(self):
        self.wh['count_m2']=''
        self.res.read.return_value=json.dumps(self.obj).encode()
        with self.assertRaises(ValueError): self.run_search()
