import sys,unittest,tempfile,sqlite3,threading,json,http.client,time,copy,random,statistics,platform
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import server
from algorithms import HashTable,merge_sort,kmp,LinkedQueue
SEED=json.loads((ROOT/'dist/seed.json').read_text(encoding='utf-8'))
class Algorithms(unittest.TestCase):
    def test_hash_collisions_and_update(self):
        h=HashTable(1)
        for i in range(100):h.put(str(i),i)
        h.put('50',999)
        self.assertEqual(h.get('50'),999);self.assertEqual(h.get('99'),99);self.assertIsNone(h.get('missing'))
    def test_merge_stable_and_reverse(self):
        rows=[('a',2),('b',1),('c',2),('d',1)]
        self.assertEqual(merge_sort(rows,key=lambda x:x[1]),[('b',1),('d',1),('a',2),('c',2)])
        self.assertEqual(merge_sort(rows,key=lambda x:x[1],reverse=True),[('a',2),('c',2),('b',1),('d',1)])
        self.assertEqual(rows[0],('a',2));self.assertEqual(merge_sort([]),[])
    def test_kmp_unicode_and_repetition(self):
        for source,needle in [('林知夏','知'),('ABABABABC','ababc'),('aaaab','aaab'),('abc',''),('abc','z'),('','x')]:self.assertEqual(kmp(source,needle),needle.lower() in source.lower())
    def test_queue_fifo_and_reuse(self):
        q=LinkedQueue();self.assertIsNone(q.dequeue())
        for i in range(100):q.enqueue(i)
        self.assertEqual([q.dequeue() for _ in range(100)],list(range(100)))
        q.enqueue('again');self.assertEqual(q.dequeue(),'again');self.assertIsNone(q.tail)

class API(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory();server.DB=Path(cls.tmp.name)/'test.sqlite3';server.init_db(server.DB)
        cls.http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler);cls.port=cls.http.server_port
        cls.thread=threading.Thread(target=cls.http.serve_forever,daemon=True);cls.thread.start()
    @classmethod
    def tearDownClass(cls):cls.http.shutdown();cls.http.server_close();cls.tmp.cleanup()
    def setUp(self):
        with server.LOCK,closing(sqlite3.connect(server.DB)) as conn, conn:server.save_state(conn,copy.deepcopy(SEED))
        server.SESSIONS.clear();server.ATTEMPTS.clear()
    def req(self,path,body=None,session=None,csrf=True):
        conn=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10);headers={}
        if body is not None:headers['Content-Type']='application/json'
        if session:
            headers['Cookie']=session['cookie']
            if csrf:headers['X-CSRF-Token']=session['csrf']
        conn.request('POST' if body is not None else 'GET',path,json.dumps(body) if body is not None else None,headers)
        response=conn.getresponse();raw=response.read();status=response.status;cookie=response.getheader('Set-Cookie');conn.close()
        try:data=json.loads(raw)
        except:data=raw.decode('utf-8')
        return status,data,cookie
    def login(self,username):
        status,data,cookie=self.req('/api/login',{'username':username,'password':'Demo@123'});self.assertEqual(status,200)
        return {'cookie':cookie.split(';')[0],'csrf':data['csrf'],'user':data['user']}
    def action(self,session,type,payload):return self.req('/api/action',{'type':type,'payload':payload},session)
    def test_authentication_and_logout(self):
        self.assertEqual(self.req('/api/state')[0],401)
        self.assertEqual(self.req('/api/login',{'username':"admin' OR 1=1--",'password':'x'})[0],401)
        s=self.login('admin');self.assertEqual(self.req('/api/state',session=s)[0],200)
        self.assertEqual(self.req('/api/logout',{},s)[0],200);self.assertEqual(self.req('/api/state',session=s)[0],401)
    def test_csrf_denial(self):
        s=self.login('admin');self.assertEqual(self.req('/api/action',{'type':'grade.save','payload':{}},s,False)[0],400)
    def test_student_data_isolation(self):
        s=self.login('20240001');status,data,_=self.req('/api/state',session=s)
        self.assertEqual(status,200);self.assertEqual(len(data['students']),1)
        self.assertTrue(all(x['studentId']=='20240001' for k in ['grades','attendance','records','questions','submissions'] for x in data[k]))
        self.assertTrue(all(c['studentIds']==['20240001'] for c in data['courses']));self.assertEqual(data['audit'],[])
    def test_campus_roster_weights_and_checkin(self):
        admin=self.login('admin');teacher=self.login('T001');other=self.login('T007')
        original=self.req('/api/state',session=admin)[1]
        self.assertEqual((len(original['students']),len(original['teachers']),len(original['courses'])),(600,30,60))
        self.assertEqual(len({s['className'] for s in original['students']}),20)
        c=dict(SEED['courses'][0],id='NEW101',studentIds=[],name='教学同步测试',prerequisites=[])
        self.assertEqual(self.action(admin,'course.save',c)[0],200)
        sid='NEW601'
        self.assertEqual(self.action(admin,'student.save',dict(id=sid,name='新增学生',className='计算机2401'))[0],200)
        student=self.login(sid)
        view=self.req('/api/state',session=teacher)[1]
        self.assertIn(sid,next(x for x in view['courses'] if x['id']=='NEW101')['studentIds'])
        self.assertFalse(any(x['id']==sid for x in self.req('/api/state',session=other)[1]['students']))
        p=dict(courseId='NEW101')
        self.assertEqual(self.action(other,'checkin.open',p)[0],400)
        self.assertEqual(self.action(teacher,'checkin.open',p)[0],200)
        for _ in range(2):
            signed=self.action(student,'checkin.sign',p)
            self.assertEqual(signed[0],200)
            self.assertEqual(len([a for a in signed[1]['attendance'] if a.get('signedAt')]),1)
        self.assertEqual(self.action(teacher,'checkin.close',p)[0],200)
        self.assertEqual(self.action(student,'checkin.sign',p)[0],400)
        self.assertEqual(self.action(other,'weights.save',dict(p,regular=40,midterm=0,final=60))[0],400)
        self.assertEqual(self.action(teacher,'weights.save',dict(p,regular=40,midterm=0,final=61))[0],400)
        self.assertEqual(self.action(teacher,'weights.save',dict(p,regular=40,midterm=0,final=60))[0],200)
        self.assertEqual(self.action(teacher,'grade.save',dict(p,studentId=sid,regular=80,midterm=0,final=95))[0],200)
        totals=self.req('/api/search?kind=grades&courseId=NEW101&field=total&q=89',session=student)[1]['rows']
        self.assertEqual([x['studentId'] for x in totals],[sid])

    def test_student_cannot_grade(self):
        s=self.login('20240001');self.assertEqual(self.action(s,'grade.save',dict(studentId='20240001',courseId='CS201',regular=100,midterm=100,final=100))[0],400)
    def test_teacher_scope(self):
        with closing(sqlite3.connect(server.DB)) as conn, conn:
            data=server.read_state(conn);data['courses'][0]['teacherIds']=['T002','T003','T004'];server.save_state(conn,data)
        s=self.login('T001');self.assertEqual(self.action(s,'grade.save',dict(studentId='20240001',courseId='CS201',regular=100,midterm=100,final=100))[0],400)
    def test_grade_validation_and_transaction(self):
        s=self.login('T001');p=dict(studentId='20240001',courseId='CS201',regular=88,midterm=80,final=92)
        self.assertEqual(self.action(s,'grade.save',p)[0],200);p['regular']=101;self.assertEqual(self.action(s,'grade.save',p)[0],400)
        data=self.req('/api/state',session=s)[1];self.assertEqual(next(x for x in data['grades'] if x['id']=='CS201:20240001')['regular'],88)
    def test_minimum_size_and_cycle(self):
        s=self.login('admin');p=copy.deepcopy(SEED['courses'][0]);p['teacherIds']=['T001','T002'];self.assertEqual(self.action(s,'course.save',dict(p,intent='update'))[0],400)
        p=copy.deepcopy(SEED['courses'][0]);p['classNames']=[];p['studentIds']=p['studentIds'][:19];self.assertEqual(self.action(s,'course.save',dict(p,intent='update'))[0],400)
        p=copy.deepcopy(SEED['courses'][1]);p['prerequisites']=['CS301'];self.assertEqual(self.action(s,'course.save',dict(p,intent='update'))[0],400)
        self.assertEqual(self.req('/api/state',session=s)[1]['courses'][1]['prerequisites'],[])
    def test_assignment_submission_grading_flow(self):
        teacher=self.login('T001');deadline='2099-01-01T23:59';self.assertEqual(self.action(teacher,'assignment.save',dict(id='TESTA',courseId='CS201',title='测试作业',description='实现链表',deadline=deadline))[0],200)
        student=self.login('20240030');status,data,_=self.action(student,'submission.save',dict(assignmentId='TESTA',studentId='20240002',content='链表完成'))
        self.assertEqual(status,200);sub=next(x for x in data['submissions'] if x['assignmentId']=='TESTA');self.assertEqual(sub['studentId'],'20240030')
        self.assertEqual(self.action(teacher,'submission.grade',dict(id=sub['id'],score=95,feedback='思路清晰'))[0],200)
        self.assertEqual(self.action(student,'submission.save',dict(assignmentId='TESTA',content='覆盖已批改作业'))[0],400)
        self.assertEqual(self.action(student,'submission.save',dict(assignmentId='A002',content='过期提交'))[0],400)
    def test_attendance_idempotency(self):
        s=self.login('T001');p=dict(courseId='CS201',date='2026-10-14',entries=[dict(studentId='20240001',status='迟到')])
        self.assertEqual(self.action(s,'attendance.save',p)[0],200);p['entries'][0]['status']='出勤';data=self.action(s,'attendance.save',p)[1]
        rows=[x for x in data['attendance'] if x['id']=='CS201:2026-10-14:20240001'];self.assertEqual(len(rows),1);self.assertEqual(rows[0]['status'],'出勤')
    def test_notice_outbox_and_no_fake_email(self):
        s=self.login('T001');data=self.action(s,'notice.save',dict(title='实验通知',content='明天实验',courseId='CS201',channel='站内+邮件'))[1]
        self.assertEqual(len(data['deliveries']),66);self.assertEqual(sum(x['status']=='已送达' for x in data['deliveries']),33)
        data=self.action(s,'queue.process',{})[1];self.assertEqual(sum(x['status']=='待配置' for x in data['deliveries']),33)
    def test_exact_fuzzy_queries(self):
        s=self.login('admin');self.assertEqual(self.req('/api/search?kind=students&mode=exact&q=20240001',session=s)[1]['rows'][0]['name'],'林知夏')
        self.assertEqual({r['id'] for r in self.req('/api/search?kind=students&q=%E6%9E%97',session=s)[1]['rows']},{r['id'] for r in SEED['students'] if '林' in r['name']})
        rows=self.req('/api/search?kind=grades&sort=regular&desc=1',session=s)[1]['rows']
        self.assertEqual(rows[0]['regular'],max(x['regular'] for x in SEED['grades']))
    def test_import_atomic_rollback(self):
        s=self.login('admin');rows=[dict(studentId='20240001',courseId='CS201',regular=90,midterm=90,final=90),dict(studentId='20240002',courseId='CS201',regular=101,midterm=90,final=90)]
        self.assertEqual(self.action(s,'batch.import',dict(kind='grades',rows=rows))[0],400)
        state=self.req('/api/state',session=s)[1];self.assertEqual(next(x for x in state['grades'] if x['id']=='CS201:20240001')['regular'],next(g['regular'] for g in SEED['grades'] if g['id']=='CS201:20240001'))
        rows.pop();self.assertEqual(self.action(s,'batch.import',dict(kind='grades',rows=rows))[0],200)
    def test_parallel_mutations_no_lost_updates(self):
        s=self.login('T001')
        def write(i):return self.action(s,'grade.save',dict(studentId=f'202400{i+1:02}',courseId='CS201',regular=90+i,midterm=80,final=85))[0]
        with ThreadPoolExecutor(max_workers=6) as pool:self.assertEqual(list(pool.map(write,range(6))),[200]*6)
        data=self.req('/api/state',session=s)[1]
        for i in range(6):self.assertEqual(next(g for g in data['grades'] if g['id']==f'CS201:202400{i+1:02}')['regular'],90+i)
    def test_static_path_protection(self):
        self.assertEqual(self.req('/../server.py')[0],404);self.assertEqual(self.req('/%2e%2e/server.py')[0],404);self.assertEqual(self.req('/seed.json')[0],200)
    def test_question_answer_and_records(self):
        s=self.login('20240001');data=self.action(s,'question.save',dict(courseId='CS201',title='如何分析树高',content='请说明最坏情况',priority=1))[1]
        q=next(x for x in data['questions'] if x['title']=='如何分析树高');t=self.login('T001');self.assertEqual(self.action(t,'answer.save',dict(id=q['id'],answer='退化树的树高为 n。'))[0],200)
        self.assertEqual(self.action(t,'record.save',dict(studentId='20240001',type='竞赛',title='算法比赛',description='已报名',date='2026-10-13',severity=3))[0],200)

    def test_score_search_and_enrollment(self):
        admin=self.login('admin')
        path='/api/search?kind=grades&courseId=CS201&field=raw&q=88'
        rows=self.req(path,session=admin)[1]['rows']
        self.assertEqual(len(rows),2)
        self.assertTrue(all(88 in [g['regular'],g['midterm'],g['final']] for g in rows))
        for c in SEED['courses']:
            self.assertEqual((len(set(c['teacherIds'])),len(set(c['studentIds']))),(3,30))
        good=dict(SEED['courses'][0],intent='update',classNames=[],studentIds=SEED['courses'][0]['studentIds'][:20])
        self.assertEqual(self.action(admin,'course.save',good)[0],200)

    def test_duplicate_and_edit(self):
        admin=self.login('admin')
        p=dict(SEED['students'][0],name='姓名修改')
        self.assertEqual(self.action(admin,'student.save',p)[0],400)
        self.assertEqual(self.action(admin,'student.save',dict(p,id='t001'))[0],400)
        self.assertEqual(self.action(admin,'student.save',dict(p,id='admin'))[0],400)
        self.assertEqual(self.action(admin,'student.save',dict(p,intent='update'))[0],200)
        self.assertEqual(self.login(p['id'])['user']['name'],'姓名修改')

    def test_course_scoped_read_and_lesson(self):
        with closing(sqlite3.connect(server.DB)) as conn, conn:
            state=server.read_state(conn)
            for c in state['courses']:
                if c['id']!='CS201' and 'T001' in c['teacherIds']:c['teacherIds'].remove('T001')
            server.save_state(conn,state)
        teacher=self.login('T001')
        s=self.req('/api/state',session=teacher)[1]
        self.assertEqual([c['id'] for c in s['courses']],['CS201'])
        self.assertFalse(s['audit'])
        self.assertTrue(all('email' not in p and 'phone' not in p for p in s['students']))
        self.assertTrue(all(x['courseId']=='CS201' for k in ['grades','assignments','attendance','questions'] for x in s[k]))
        self.assertFalse(self.req('/api/search?kind=grades&courseId=CS101',session=teacher)[1]['rows'])
        p=dict(courseId='CS201',date='2026-11-29',topic='排序稳定性')
        self.assertEqual(self.action(teacher,'lesson.create',p)[0],200)
        self.assertEqual(self.action(teacher,'lesson.create',dict(p,courseId='CS101'))[0],400)
        student=self.login('20240001')
        lesson=self.req('/api/state',session=student)[1]['lessons'][0]
        self.assertEqual((lesson['teacherId'],lesson['date'],lesson['topic']),('T001',p['date'],p['topic']))

    def test_mail_protocol_without_external_network(self):
        from unittest.mock import patch
        admin=self.login('admin')
        p=dict(SEED['students'][0],email='learner@example.test',intent='update')
        self.assertEqual(self.action(admin,'student.save',p)[0],200)
        notice=dict(title='实验安排',content='周三讨论树的遍历',courseId='CS201',channel='邮件')
        state=self.action(admin,'notice.save',notice)[1]
        row=next(d for d in state['deliveries'] if d['recipientId']==p['id'])
        env={'ZHIXU_SMTP_HOST':'mock','ZHIXU_SMTP_FROM':'sender@example.test','ZHIXU_SMTP_USER':'test','ZHIXU_SMTP_PASSWORD':'test'}
        with patch.dict(server.os.environ,env),patch.object(server.smtplib,'SMTP') as factory:
            state=self.action(admin,'queue.process',{'id':row['id']})[1]
            msg=factory.return_value.__enter__.return_value.send_message.call_args.args[0]
            self.assertEqual(msg.get_content().strip(),notice['content'])
            self.assertEqual(str(msg['To']),p['email'])
            self.assertEqual(sum('acceptedAt' in d for d in state['deliveries']),1)
            self.action(admin,'queue.process',{'id':row['id']})
            self.assertEqual(factory.call_count,1)
        self.assertEqual(self.action(self.login(p['id']),'mail.confirm',dict(id=row['id'],receivedAt=server.stamp()))[0],200)

    def test_recovery_and_mode_separation(self):
        from maintenance import copy_database
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);backup=root/'copy.db';restored=root/'restored.db'
            copy_database(server.DB,backup);copy_database(backup,restored)
            with closing(sqlite3.connect(server.DB)) as original, closing(sqlite3.connect(restored)) as copydb:
                self.assertEqual(server.read_state(original),server.read_state(copydb))
                self.assertEqual(list(original.execute('SELECT * FROM accounts')),list(copydb.execute('SELECT * FROM accounts')))
            bad=root/'damaged.db';bad.write_bytes(b'broken')
            with self.assertRaisesRegex(ValueError,'停服'):server.init_db(bad)
            self.assertEqual(bad.read_bytes(),b'broken')
            with self.assertRaises(ValueError):copy_database(backup,bad)
            prod=root/'prod.db'
            with self.assertRaises(ValueError):server.init_db(prod,'production','Demo@123')
            try:
                server.init_db(prod,'production','local-test-password')
                with closing(sqlite3.connect(prod)) as conn:
                    self.assertEqual(conn.execute('SELECT count(*) FROM accounts').fetchone()[0],1)
                    self.assertFalse(server.read_state(conn)['students'])
                with self.assertRaises(ValueError):server.init_db(prod,'demo')
            finally:server.MODE='demo'



def benchmark():
    results=[]
    for n in [1000,10000,50000]:
        rng=random.Random(42);rows=[{'id':str(i),'score':rng.randrange(101)} for i in range(n)]
        index=HashTable(n*2+1)
        for row in rows:index.put(row['id'],row)
        samples={'sort':[],'hash':[],'scan':[],'kmp':[]}
        for _ in range(5):
            start=time.perf_counter();ordered=merge_sort(rows,lambda x:x['score']);samples['sort'].append((time.perf_counter()-start)*1000)
            assert ordered==sorted(rows,key=lambda x:x['score'])
            start=time.perf_counter()
            for j in range(200):assert index.get(str(n-1-j)) is not None
            samples['hash'].append((time.perf_counter()-start)*1000)
            start=time.perf_counter()
            for j in range(200):
                target=str(n-1-j);next(x for x in rows if x['id']==target)
            samples['scan'].append((time.perf_counter()-start)*1000)
            start=time.perf_counter();[x for x in rows if kmp(x['id'],'999')];samples['kmp'].append((time.perf_counter()-start)*1000)
        results.append({'n':n,**{key+'_ms':round(statistics.median(v),3) for key,v in samples.items()}})
    return results
if __name__=='__main__':
    suite=unittest.defaultTestLoader.loadTestsFromModule(sys.modules[__name__]);start=time.perf_counter();result=unittest.TextTestRunner(verbosity=2).run(suite)
    report={'time':server.stamp(),'environment':platform.platform(),'python':platform.python_version(),'tests':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'elapsed_s':round(time.perf_counter()-start,3),'benchmark':benchmark()}
    output=ROOT/'evidence';output.mkdir(exist_ok=True);(output/'test-results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(report,ensure_ascii=False));sys.exit(0 if result.wasSuccessful() else 1)
