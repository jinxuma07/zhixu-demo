"""知序本地后端。Python 3.10+，仅标准库，无需 pip 安装。"""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from http.cookies import SimpleCookie
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote
from datetime import datetime, timezone, timedelta
import ssl, re
import argparse, json, sqlite3, secrets, hashlib, hmac, threading, time, os, mimetypes, smtplib
from email.message import EmailMessage
from contextlib import closing
from algorithms import HashTable, merge_sort, kmp, LinkedQueue

ROOT=Path(__file__).resolve().parent
INSTANCE_ID=hashlib.sha256(os.path.normcase(str(ROOT)).encode('utf-8')).hexdigest()
KINDS=['students','teachers','courses','grades','assignments','submissions','attendance','records','questions','notices','deliveries','audit','lessons','checkins']
DEFAULT_WEIGHTS={'regular':30,'midterm':20,'final':50}
LOCK=threading.RLock()
SESSIONS={}
ATTEMPTS={}
DB=None
CHINA=timezone(timedelta(hours=8))
def stamp(): return datetime.now(CHINA).strftime('%Y-%m-%d %H:%M')
def uid(prefix): return prefix+secrets.token_hex(8)
def require(condition,message):
    if not condition: raise ValueError(message)
def text(value,maximum=200):
    require(isinstance(value,str) and 0<len(value.strip())<=maximum,f'文本长度应为 1 至 {maximum} 字')
    return value.strip()
def number(value,low=0,high=100):
    value=float(value)
    require(low<=value<=high,'数值超出有效范围')
    return value
def read_state(conn):
    state={k:[] for k in KINDS};state['version']=1
    for kind,payload in conn.execute('SELECT kind,payload FROM entities ORDER BY rowid'):
        if kind in state: state[kind].append(json.loads(payload))
    rev=conn.execute("SELECT value FROM settings WHERE key='revision'").fetchone()
    state['revision']=int(rev[0]) if rev else 0
    return state
def save_state(conn,state):
    conn.execute('DELETE FROM entities')
    conn.executemany('INSERT INTO entities(kind,id,payload) VALUES(?,?,?)',[(k,x['id'],json.dumps(x,ensure_ascii=False)) for k in KINDS for x in state.get(k,[])])
MODE='demo'

def check_db(path):
    """以只读方式检查完整性与应用表结构，检查失败时保留原文件。"""
    try:
        with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True)) as conn:
            require(conn.execute('PRAGMA integrity_check').fetchall()==[('ok',)], '完整性检查失败')
            conn.execute('SELECT kind,id,payload FROM entities LIMIT 0')
            conn.execute('SELECT username,salt,password_hash,role,name,person_id FROM accounts LIMIT 0')
            for kind, rid, payload in conn.execute('SELECT kind,id,payload FROM entities'):
                row=json.loads(payload)
                require(isinstance(row,dict) and row.get('id')==rid and kind in KINDS,'业务记录无效')
            require(conn.execute("SELECT 1 FROM accounts WHERE role='admin'").fetchone(),'缺少管理员账号')
    except (sqlite3.Error,ValueError) as exc:
        raise ValueError(f'数据库无法读取：{path}。请停服保留原库及同名 -wal、-shm 文件，用 maintenance.py 从完整 SQLite 备份恢复到新路径。JSON 仅为业务快照。') from exc

def password_hash(password,salt):
    return hashlib.pbkdf2_hmac('sha256',password.encode(),salt.encode(),120000).hex()

def add_account(conn,username,role,name,password):
    require(not conn.execute('SELECT 1 FROM accounts WHERE username=? COLLATE NOCASE',(username,)).fetchone(),'登录账号编号已占用')
    salt=secrets.token_hex(16)
    conn.execute('INSERT INTO accounts VALUES(?,?,?,?,?,?)',(username,salt,password_hash(password,salt),role,name,username))

def private_password(value):
    require(isinstance(value,str) and 12<=len(value)<=128 and value.strip()==value,'正式账号须设置 12 至 128 位密码')
    return value

def init_db(path,mode='demo',admin_password=None):
    global MODE
    require(mode in ('demo','production'),'未知运行模式')
    existing=path.exists()
    if existing:
        check_db(path)
    elif mode=='production':
        private_password(admin_password)
    path.parent.mkdir(parents=True,exist_ok=True)
    with closing(sqlite3.connect(path)) as conn, conn:
        conn.execute('BEGIN IMMEDIATE')
        if existing:
            tables={r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            saved=conn.execute("SELECT value FROM settings WHERE key='mode'").fetchone() if 'settings' in tables else ('demo',)
            require(saved and saved[0]==mode,'数据库运行模式不匹配，请选择对应目录')
        else:
            conn.execute('CREATE TABLE entities(kind TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(kind,id))')
            conn.execute('CREATE TABLE accounts(username TEXT PRIMARY KEY,salt TEXT NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,name TEXT NOT NULL,person_id TEXT NOT NULL)')
            add_account(conn,'admin','admin','教务管理员',admin_password if mode=='production' else 'Demo@123')
            if mode=='demo':
                seed=json.loads((ROOT/'dist/seed.json').read_text(encoding='utf-8'))
                save_state(conn,seed)
                for kind,role in [('students','student'),('teachers','teacher')]:
                    for person in seed[kind]:
                        add_account(conn,person['id'],role,person['name'],'Demo@123')
        conn.execute('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)')
        conn.execute("INSERT OR IGNORE INTO settings VALUES('mode',?)",(mode,))
        conn.execute("INSERT OR IGNORE INTO settings VALUES('revision','0')")
        if mode=='demo' and not conn.execute("SELECT 1 FROM settings WHERE key='campus-v1'").fetchone():
            if existing:
                expand_demo_db(conn)
            conn.execute("INSERT INTO settings VALUES('campus-v1','1')")
    MODE=mode

def expand_demo_db(conn):
    seed=json.loads((ROOT/'dist/seed.json').read_text(encoding='utf-8'))
    state=read_state(conn)
    original={k:{v['id']:v for v in state[k]} for k in ('students','teachers','courses','grades')}
    added_courses={}
    for kind,legacy_count in [('students',30),('teachers',3),('courses',3),('grades',90)]:
        for index,row in enumerate(seed[kind]):
            old=original[kind].get(row['id'])
            if index<legacy_count:
                if old and kind=='students' and old['className'] in ('计算机2401','软件工程2402'):
                    old.update({k:row[k] for k in ('year','major','className')})
                if old and kind=='courses' and set(old['studentIds'])==set(row['studentIds']):
                    old.setdefault('classNames',row['classNames'])
            elif not old:
                if kind in ('students','teachers'):
                    if conn.execute('SELECT 1 FROM accounts WHERE username=? COLLATE NOCASE',(row['id'],)).fetchone():continue
                    add_account(conn,row['id'],kind[:-1],row['name'],'Demo@123')
                if kind=='courses':
                    row['studentIds']=[s['id'] for s in state['students'] if s['className'] in row['classNames']]
                    if not all(any(t['id']==tid for t in state['teachers']) for tid in row['teacherIds']):continue
                    added_courses[row['id']]=set(row['studentIds'])
                if kind=='grades' and row['studentId'] not in added_courses.get(row['courseId'],()):continue
                state[kind].append(row)
    save_state(conn,state)

def visible(state,user):
    if user['role']=='admin': return state
    own=user['id']
    teacher=user['role']=='teacher'
    courses=[c.copy() for c in state['courses'] if own in c['teacherIds' if teacher else 'studentIds']]
    ids={c['id'] for c in courses}
    students={sid for c in courses for sid in c['studentIds']} if teacher else {own}
    teachers={tid for c in courses for tid in c['teacherIds']}
    if teacher: teachers.add(own)
    out=dict(state,courses=courses,audit=[])
    for kind in ['grades','attendance','questions','assignments','lessons','checkins']:
        out[kind]=[x for x in state.get(kind,[]) if x['courseId'] in ids and ('studentId' not in x or x['studentId'] in students)]
    assignments={a['id'] for a in out['assignments']}
    out['submissions']=[x for x in state['submissions'] if x['assignmentId'] in assignments and x['studentId'] in students]
    out['records']=[x for x in state['records'] if x['studentId'] in students]
    for kind,allowed in [('students',students),('teachers',teachers)]:
        out[kind]=[{k:v for k,v in x.items() if x['id']==own or k not in ('email','phone')} for x in state[kind] if x['id'] in allowed]
    for c in courses:
        c['prerequisites']=[cid for cid in c['prerequisites'] if cid in ids]
        if not teacher:
            c['enrollmentCount']=len(c['studentIds']);c['studentIds']=[own];c.pop('individualIds',None)
    out['notices']=[n for n in state['notices'] if not n['courseId'] or n['courseId'] in ids]
    course_notices={n['id'] for n in out['notices'] if n['courseId']}
    out['deliveries']=[{k:v for k,v in x.items() if k not in ('email','error') or x['recipientId']==own}
        for x in state['deliveries'] if x['recipientId']==own or (teacher and x['noticeId'] in course_notices)]
    return out

def apply_action(s,u,action,p):
    role=u['role']
    if action=='batch.import':
        require(role in ['admin','teacher'],'没有导入权限')
        require(p.get('kind') in ['students','grades'],'不支持此导入类型')
        require(p['kind']!='students' or role=='admin','只有管理员可导入学生')
        require(isinstance(p.get('rows'),list) and 0<len(p['rows'])<=1000,'每次导入 1 至 1000 条记录')
        for row in p['rows']:
            if p['kind']=='students':require(row.get('intent','create')=='create','导入学生仅支持新增')
            apply_action(s,u,'student.save' if p['kind']=='students' else 'grade.save',row)
        return s
    if role=='student': require(action in ['submission.save','question.save','mail.confirm','checkin.sign'],'没有此操作权限')
    if role=='teacher': require(action not in ['student.save','teacher.save','course.save','delete','reset'],'没有此操作权限')
    def find(kind,id): return next((x for x in s[kind] if x['id']==id),None)
    def put(kind,row):
        s[kind]=[x for x in s[kind] if x['id']!=row['id']];s[kind].append(row)
    def course(cid):
        c=find('courses',cid);require(c,'课程不存在')
        if role=='teacher': require(u['id'] in c['teacherIds'],'不能操作未任教的课程')
        return c
    def student(sid): require(find('students',sid),'学生不存在')
    def enrolled(sid,cid):
        student(sid);require(sid in course(cid)['studentIds'],'学生未选修该课程')
    if action in ('student.save','teacher.save','course.save'):
        kind={'student.save':'students','teacher.save':'teachers','course.save':'courses'}[action]
        rid=text(p['id'],24)
        intent=p.get('intent','create')
        require(intent in ('create','update'),'请选择新增或编辑')
        old=find(kind,rid)
        require(old is not None if intent=='update' else old is None,'编辑目标不存在' if intent=='update' else '编号已存在，新增不能覆盖旧档')
        if kind!='courses':
            require(re.fullmatch(r'[A-Za-z0-9_-]+',rid),'账号编号格式错误')
            require(rid.lower()!='admin' and not any(x['id'].lower()==rid.lower() for k in ('students','teachers') for x in s[k] if not (k==kind and x['id']==rid and old)), '师生登录账号编号已占用')
    detail=p.get('title',p.get('id',p.get('studentId','')))
    if action=='student.save':
        sid=text(p['id'],24);require(re.fullmatch(r'[A-Za-z0-9_-]+',sid),'学号格式错误')
        label=text(p['className'],40)
        peer=next((s1 for s1 in s['students'] if s1['className']==label and s1.get('year') and s1.get('major')), {})
        year=str(p.get('year') or peer.get('year') or (old or {}).get('year') or '')
        major=p.get('major') or peer.get('major') or (old or {}).get('major') or ''
        require(re.fullmatch(r'\d{4}',year),'请输入四位入学年份，或选择已有班级')
        major=text(major,50)
        require(not peer or (year==peer['year'] and major==peer['major']),'同一班级的年级、专业须一致')
        put('students',dict(id=sid,name=text(p['name'],30),year=year,major=major,className=label,email=str(p.get('email',''))[:150],phone=str(p.get('phone',''))[:30],status=p.get('status','在读')))
        for c in s['courses']:
            classes=c.get('classNames',[])
            if label in classes and sid not in c['studentIds']:c['studentIds'].append(sid)
            elif old and old['className'] in classes and label not in classes and sid in c['studentIds'] and sid not in c.get('individualIds',[]):
                require(len(c['studentIds'])>20,'转班后原课程人数不足 20 人')
                c['studentIds'].remove(sid)
        
    elif action=='teacher.save':
        put('teachers',dict(id=text(p['id'],24),name=text(p['name'],30),title=text(p['title'],30),department=text(p['department'],50),email=str(p.get('email',''))[:150],rating=number(p['rating'],0,5)))
    elif action=='course.save':
        c=dict(id=text(p['id'],24),name=text(p['name'],60),credits=number(p['credits'],0.5,10),teacherIds=list(dict.fromkeys(p['teacherIds'])),studentIds=list(dict.fromkeys(p.get('studentIds',[]))),progress=number(p['progress']),room=text(p['room'],60),schedule=text(p['schedule'],60),description=str(p.get('description',''))[:3000],prerequisites=p.get('prerequisites',[]))
        classes=list(dict.fromkeys(p.get('classNames',[])))
        require(set(classes)<={x['className'] for x in s['students']},'教学班级不存在')
        members=[x['id'] for x in s['students'] if x['className'] in classes]
        individual=list(dict.fromkeys(p.get('individualIds',[sid for sid in c['studentIds'] if sid not in members])))
        c.update(classNames=classes,individualIds=individual,studentIds=list(dict.fromkeys(members+individual)),weights=(old or {}).get('weights',DEFAULT_WEIGHTS))
        require(len(c['teacherIds'])>=3 and len(c['studentIds'])>=20,'每门课程至少 3 名教师与 20 名学生')
        require(all(find('teachers',id) for id in c['teacherIds']) and all(find('students',id) for id in c['studentIds']),'教师或学生不存在')
        put('courses',c)
        # DFS 检测有向图环，避免非法先修关系进入存储。
        visiting,visited=set(),set()
        def visit(cid):
            require(cid not in visiting,'先修课程存在循环依赖')
            if cid in visited:return
            visiting.add(cid);node=find('courses',cid);require(node,'先修课程不存在')
            for prev in node.get('prerequisites',[]):visit(prev)
            visiting.remove(cid);visited.add(cid)
        for row in s['courses']:visit(row['id'])
    elif action=='weights.save':
        c=course(p['courseId']);weights={k:number(p[k]) for k in DEFAULT_WEIGHTS}
        require(all(v.is_integer() for v in weights.values()) and sum(weights.values())==100,'三项权重须为整数且合计 100%')
        c['weights']=weights
    elif action in ('checkin.open','checkin.close','checkin.sign'):
        c=course(p['courseId']);date=stamp()[:10];key=c['id']+':'+date
        entry=find('checkins',key)
        if action=='checkin.sign':
            require(role=='student','仅学生可本人签到')
            sid=u['id'];enrolled(sid,c['id']);require(entry and entry['open'],'今日签到尚未开放或已结束')
            rid=key+':'+sid;prior=find('attendance',rid)
            require(not prior or prior.get('signedAt'),'已有考勤记录，请联系任课教师')
            if not prior:put('attendance',dict(id=rid,studentId=sid,courseId=c['id'],date=date,status='出勤',signedAt=stamp()))
        else:
            require(action=='checkin.open' or entry,'今日尚未发起签到')
            put('checkins',dict(id=key,courseId=c['id'],date=date,open=action=='checkin.open',teacherId=u['id']))
        detail=key
    elif action=='lesson.create':
        c=course(p['courseId'])
        tid=u['id'] if role=='teacher' else p['teacherId']
        require(tid in c['teacherIds'],'授课人须为任课教师')
        datetime.strptime(p['date'],'%Y-%m-%d')
        s['lessons'].append(dict(id=uid('L'),courseId=c['id'],date=p['date'],teacherId=tid,topic=text(p['topic'],200)))
    elif action=='assignment.save':
        old=find('assignments',p.get('id'))
        if old: course(old['courseId'])
        course(p['courseId']);datetime.fromisoformat(p['deadline'])
        put('assignments',dict(id=p.get('id') or uid('A'),courseId=p['courseId'],title=text(p['title'],100),description=text(p['description'],3000),deadline=p['deadline'],maxScore=100,teacherId=u['id'] if role=='teacher' else course(p['courseId'])['teacherIds'][0]))
    elif action=='submission.save':
        a=find('assignments',p['assignmentId']);require(a,'作业不存在')
        sid=u['id'] if role=='student' else p['studentId'];enrolled(sid,a['courseId'])
        require(datetime.now(CHINA).replace(tzinfo=None)<=datetime.fromisoformat(a['deadline']).replace(tzinfo=None),'已超过提交截止时间')
        id=a['id']+':'+sid;old=find('submissions',id)
        require(old is None or old['score'] is None,'已批改作业不可覆盖提交')
        put('submissions',dict(id=id,assignmentId=a['id'],studentId=sid,content=text(p['content'],10000),submittedAt=stamp(),score=None,feedback=''))
    elif action=='submission.grade':
        row=find('submissions',p['id']);require(row,'提交不存在');course(find('assignments',row['assignmentId'])['courseId'])
        row['score']=number(p['score']);row['feedback']=text(p['feedback'],2000)
    elif action=='grade.save':
        enrolled(p['studentId'],p['courseId']);put('grades',dict(id=p['courseId']+':'+p['studentId'],studentId=p['studentId'],courseId=p['courseId'],regular=number(p['regular']),midterm=number(p['midterm']),final=number(p['final'])))
    elif action=='attendance.save':
        c=course(p['courseId']);datetime.strptime(p['date'],'%Y-%m-%d');require(0<len(p['entries'])<=10000,'考勤条目数无效')
        for row in p['entries']:
            sid=row['studentId'];enrolled(sid,c['id']);require(row['status'] in ['出勤','迟到','缺勤','请假'],'考勤状态无效')
            rid=c['id']+':'+p['date']+':'+sid
            put('attendance',dict(find('attendance',rid) or {},id=rid,studentId=sid,courseId=c['id'],date=p['date'],status=row['status']))
        detail=p['date']
    elif action=='record.save':
        if role=='teacher':
            taught={sid for c in s['courses'] if u['id'] in c['teacherIds'] for sid in c['studentIds']}
            old=find('records',p.get('id'))
            require(p['studentId'] in taught and (not old or old['studentId'] in taught),'仅可维护任教学生档案')
        student(p['studentId']);require(p['type'] in ['获奖','竞赛','学术交流','不良记录'],'记录类型无效');datetime.strptime(p['date'],'%Y-%m-%d')
        put('records',dict(id=p.get('id') or uid('R'),studentId=p['studentId'],type=p['type'],title=text(p['title'],100),description=text(p['description'],2000),date=p['date'],severity=number(p['severity'],1,3) if p['type']=='不良记录' else 0))
    elif action=='question.save':
        sid=u['id'] if role=='student' else p['studentId'];enrolled(sid,p['courseId'])
        put('questions',dict(id=uid('Q'),studentId=sid,courseId=p['courseId'],title=text(p['title'],100),content=text(p['content'],3000),priority=number(p['priority'],1,3),createdAt=stamp(),answer='',teacherId=''))
    elif action=='answer.save':
        q=find('questions',p['id']);require(q,'问题不存在');course(q['courseId']);q['answer']=text(p['answer'],5000);q['teacherId']=u['id'] if role=='teacher' else course(q['courseId'])['teacherIds'][0]
    elif action=='notice.save':
        require(role=='admin' or p.get('courseId'),'全校通知仅限管理员');c=course(p['courseId']) if p.get('courseId') else None;require(p['channel'] in ['站内','邮件','站内+邮件'],'通知渠道无效')
        n=dict(id=uid('N'),title=text(p['title'],100),content=text(p['content'],5000),courseId=p.get('courseId',''),channel=p['channel'],createdAt=stamp(),author=u['name']);s['notices'].insert(0,n)
        queue=LinkedQueue()
        for person in s['students']+s['teachers']:
            if c and person['id'] not in c['studentIds']+c['teacherIds']:continue
            for channel in ['站内','邮件'] if p['channel']=='站内+邮件' else [p['channel']]:
                queue.enqueue(dict(id=uid('D'),noticeId=n['id'],recipientId=person['id'],recipient=person['name'],email=person['email'],channel=channel,status='已送达' if channel=='站内' else ('待发送' if os.environ.get('ZHIXU_SMTP_HOST') else '待配置'),createdAt=stamp()))
        while queue.head:s['deliveries'].append(queue.dequeue())
    elif action=='mail.confirm':
        row=find('deliveries',p['id'])
        require(row and row['recipientId']==u['id'] and row['channel']=='邮件' and row['status']=='SMTP 已接受','请选择本人已获 SMTP 接受的邮件')
        received=datetime.fromisoformat(p['receivedAt'])
        received=received.replace(tzinfo=CHINA) if received.tzinfo is None else received.astimezone(CHINA)
        require(datetime.fromisoformat(row['createdAt']).replace(tzinfo=CHINA)<=received<=datetime.now(CHINA),'到箱时间须在发布后且不晚于当前时间')
        row.update(status='收件人已确认',receivedAt=received.isoformat(timespec='seconds'),confirmedAt=datetime.now(CHINA).isoformat(timespec='seconds'))
    elif action=='queue.process':
        # 邮件状态仅在 SMTP 服务器确认接受后记录为已送达；不代表收件人已阅读。
        course_by_id={c['id']:c for c in s['courses']}
        for row in s['deliveries']:
            if p.get('id') and row['id']!=p['id']:continue
            notice=find('notices',row['noticeId'])
            if role=='teacher' and (not notice or not notice['courseId'] or u['id'] not in course_by_id.get(notice['courseId'],{}).get('teacherIds',[])):continue
            if row['channel']!='邮件' or row['status'] in ('已送达','SMTP 已接受','收件人已确认'):continue
            host=os.environ.get('ZHIXU_SMTP_HOST')
            if not host:
                row['status']='待配置';row['error']='尚未配置 SMTP';continue
            try:
                require('@' in row['email'] and not row['email'].endswith('.invalid'),'演示地址不可真实投递')
                n=find('notices',row['noticeId']);msg=EmailMessage();msg['Subject']=n['title'];msg['From']=os.environ['ZHIXU_SMTP_FROM'];msg['To']=row['email'];msg.set_content(n['content'])
                with smtplib.SMTP(host,int(os.environ.get('ZHIXU_SMTP_PORT','587')),timeout=8) as smtp:
                    smtp.starttls(context=ssl.create_default_context());smtp.login(os.environ['ZHIXU_SMTP_USER'],os.environ['ZHIXU_SMTP_PASSWORD']);smtp.send_message(msg)
                row['status']='SMTP 已接受';row['acceptedAt']=datetime.now(CHINA).isoformat(timespec='seconds');row['error']=''
            except Exception as exc:row['status']='失败';row['error']=str(exc)[:160]
        detail='处理邮件队列'
    elif action=='delete':
        kind,id=p['collection'],p['id'];require(kind in ['students','teachers','courses','assignments','records'],'不支持删除此类型');require(find(kind,id),'条目不存在')
        if kind=='teachers':require(not any(id in c['teacherIds'] for c in s['courses']),'教师仍有关联课程')
        if kind=='courses':
            require(not any(x.get('courseId')==id for k in ['grades','assignments','attendance','questions','lessons','notices','checkins'] for x in s[k]),'课程仍有业务记录')
            require(not any(id in c.get('prerequisites',[]) for c in s['courses']),'课程仍被其他课程引用')
        if kind=='students':
            require(not any(id in c['studentIds'] and len(c['studentIds'])<=20 for c in s['courses']),'删除后课程人数不足 20 人')
            for c in s['courses']:
                c['studentIds']=[sid for sid in c['studentIds'] if sid!=id]
                if id in c.get('individualIds',[]):c['individualIds'].remove(id)
            for k in ['grades','submissions','attendance','records','questions']:s[k]=[x for x in s[k] if x['studentId']!=id]
        if kind=='assignments':s['submissions']=[x for x in s['submissions'] if x['assignmentId']!=id]
        s[kind]=[x for x in s[kind] if x['id']!=id]
    else:raise ValueError('未知操作')
    s['audit'].insert(0,dict(id=uid('L'),time=stamp(),actor=u['name'],action=action,detail=str(detail)[:120]));s['audit']=s['audit'][:500]
    return s

class Handler(BaseHTTPRequestHandler):
    server_version='Zhixu/1.0'
    def log_message(self,fmt,*args):
        # 不记录请求体、密码和会话令牌。
        print(f'[{stamp()}] {self.command} {urlparse(self.path).path} {args[1] if len(args)>1 else ""}')
    def respond(self,status,obj,cookie=None):
        data=json.dumps(obj,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff')
        if cookie:self.send_header('Set-Cookie',cookie)
        self.end_headers();self.wfile.write(data)
    def session(self):
        cookie=SimpleCookie();cookie.load(self.headers.get('Cookie',''));token=cookie.get('zhixu_session');sess=SESSIONS.get(token.value if token else '')
        if not sess or sess['expires']<time.time():return None
        return sess
    def do_GET(self):
        path=urlparse(self.path).path
        if path=='/api/health':return self.respond(200,{'backend':True,'smtp':bool(os.environ.get('ZHIXU_SMTP_HOST')),'instance':INSTANCE_ID,'mode':MODE})
        if path.startswith('/api/'):
            sess=self.session()
            if not sess:return self.respond(401,{'error':'请先登录'})
            if path=='/api/session':return self.respond(200,{'user':sess['user'],'csrf':sess['csrf']})
            if path=='/api/revision':
                with closing(sqlite3.connect(DB)) as conn:
                    revision=conn.execute("SELECT value FROM settings WHERE key='revision'").fetchone()
                return self.respond(200,{'revision':int(revision[0]) if revision else 0})
            with LOCK,closing(sqlite3.connect(DB)) as conn, conn:state=visible(read_state(conn),sess['user'])
            if path=='/api/state':return self.respond(200,state)
            if path=='/api/search':
                query=parse_qs(urlparse(self.path).query);kind=query.get('kind',['students'])[0];require_kind=kind in ['students','teachers','grades','records']
                if not require_kind:return self.respond(400,{'error':'无效查询类型'})
                rows=state[kind];term=query.get('q',[''])[0];mode=query.get('mode',['fuzzy'])[0]
                field=query.get('field',[''])[0]
                if kind=='grades' and query.get('courseId'):
                    rows=[r for r in rows if r['courseId']==query['courseId'][0]]
                if kind=='grades' and field:
                    if field not in ('raw','regular','midterm','final','total'):return self.respond(400,{'error':'无效成绩字段'})
                    if term:
                        try: score=number(term)
                        except ValueError:return self.respond(400,{'error':'请输入 0 至 100 的分数'})
                        def matches(row):
                            if field=='raw':return any(row[k]==score for k in ('regular','midterm','final'))
                            if field=='total':
                                import math
                                weights=next(c for c in state['courses'] if c['id']==row['courseId']).get('weights',DEFAULT_WEIGHTS)
                                return math.floor(sum(row[k]*weights[k] for k in DEFAULT_WEIGHTS)/10+.5)/10==score
                            return row[field]==score
                        rows=[row for row in rows if matches(row)]
                elif mode=='exact' and term:
                    index=HashTable(max(97,len(rows)*2+1))
                    for row in rows:index.put(row['id'],row)
                    found=index.get(term);rows=[found] if found else []
                elif term:rows=[x for x in rows if any(kmp(v,term) for v in x.values() if isinstance(v,(str,int,float)))]
                sort=query.get('sort',['id'])[0]
                def sort_key(x):
                    value=x.get(sort,'')
                    return (0,float(value)) if isinstance(value,(int,float)) else (1,str(value))
                rows=merge_sort(rows,sort_key,query.get('desc',['0'])[0]=='1')
                return self.respond(200,{'rows':rows,'algorithm':'HashTable / KMP / MergeSort'})
            return self.respond(404,{'error':'接口不存在'})
        target=(ROOT/'dist'/unquote(path.lstrip('/') or 'index.html')).resolve()
        if not target.is_relative_to((ROOT/'dist').resolve()) or target.suffix not in ['.html','.css','.js','.mjs','.json','.svg','.png'] or not target.is_file():return self.respond(404,{'error':'文件不存在'})
        data=target.read_bytes();self.send_response(200);mime=mimetypes.guess_type(target.name)[0] or 'application/octet-stream'
        if target.suffix in ['.mjs','.js']:mime='text/javascript'
        self.send_header('Content-Type',mime+'; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cache-Control','no-cache');self.end_headers();self.wfile.write(data)
    def do_POST(self):
        try:
            length=int(self.headers.get('Content-Length','0'));require(0<length<=2_000_000,'请求大小无效')
            origin=self.headers.get('Origin')
            require(not origin or urlparse(origin).netloc==self.headers.get('Host'),'请求来源无效')
            p=json.loads(self.rfile.read(length));path=urlparse(self.path).path
            if path=='/api/login':
                ip=self.client_address[0];recent=[t for t in ATTEMPTS.get(ip,[]) if t>time.time()-60];ATTEMPTS[ip]=recent
                if len(recent)>=8:return self.respond(429,{'error':'尝试过于频繁，请一分钟后再试'})
                with closing(sqlite3.connect(DB)) as conn, conn:
                    row=conn.execute('SELECT * FROM accounts WHERE username=?',(p.get('username',''),)).fetchone()
                    if row and row[3] in ['student','teacher']:
                        exists=conn.execute('SELECT 1 FROM entities WHERE kind=? AND id=?',('students' if row[3]=='student' else 'teachers',row[5])).fetchone()
                        if not exists:row=None
                digest=hashlib.pbkdf2_hmac('sha256',str(p.get('password','')).encode(),(row[1] if row else 'dummy').encode(),120000).hex()
                if not row or not hmac.compare_digest(row[2],digest):recent.append(time.time());return self.respond(401,{'error':'账号或密码错误'})
                token=secrets.token_urlsafe(32);sess={'user':{'id':row[5],'role':row[3],'name':row[4]},'csrf':secrets.token_urlsafe(24),'expires':time.time()+28800};SESSIONS[token]=sess
                return self.respond(200,{'user':sess['user'],'csrf':sess['csrf']},f'zhixu_session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800')
            sess=self.session()
            if not sess:return self.respond(401,{'error':'请先登录'})
            require(hmac.compare_digest(self.headers.get('X-CSRF-Token',''),sess['csrf']),'安全校验失败，请刷新后重试')
            if path=='/api/logout':
                cookie=SimpleCookie();cookie.load(self.headers.get('Cookie',''));SESSIONS.pop(cookie['zhixu_session'].value,None)
                return self.respond(200,{'ok':True},'zhixu_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
            if path!='/api/action':return self.respond(404,{'error':'接口不存在'})
            with LOCK,closing(sqlite3.connect(DB,timeout=30)) as conn, conn:
                conn.execute('BEGIN IMMEDIATE')
                if sess['user']['role'] in ['student','teacher']:
                    require(conn.execute('SELECT 1 FROM entities WHERE kind=? AND id=?',('students' if sess['user']['role']=='student' else 'teachers',sess['user']['id'])).fetchone(),'账号关联人员不存在，请重新登录')
                state=apply_action(read_state(conn),sess['user'],p['type'],p.get('payload',{}));save_state(conn,state)
                state['revision']+=1
                conn.execute("UPDATE settings SET value=? WHERE key='revision'",(str(state['revision']),))
                people=[]
                if p['type'] in ['student.save','teacher.save']:
                    people=[(p['payload'],p['type'].split('.')[0])]
                if p['type']=='batch.import' and p['payload']['kind']=='students':
                    people=[(v,'student') for v in p['payload']['rows']]
                for v,account_role in people:
                    rid=v['id'].strip()
                    if v.get('intent','create')=='create':
                        password=private_password(v.get('password')) if MODE=='production' else 'Demo@123'
                        add_account(conn,rid,account_role,v['name'].strip(),password)
                    else:
                        conn.execute('UPDATE accounts SET name=? WHERE username=? AND role=?',(v['name'].strip(),rid,account_role))
                if p['type']=='delete' and p['payload']['collection'] in ('students','teachers'):
                    rid=p['payload']['id']
                    conn.execute('DELETE FROM accounts WHERE username=?',(rid,))
                    for token,entry in list(SESSIONS.items()):
                        if entry['user']['id']==rid: SESSIONS.pop(token,None)
            return self.respond(200,visible(state,sess['user']))
        except (ValueError,KeyError,TypeError,OverflowError) as exc:self.respond(400,{'error':str(exc)[:200]})
        except Exception as exc:
            print(type(exc).__name__);self.respond(500,{'error':'服务暂时不可用，请稍后重试'})

if __name__=='__main__':
    from launch import main
    main()
