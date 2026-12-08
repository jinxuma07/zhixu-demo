"""确定性演示数据；所有姓名与联系方式均为虚构，运行时不联网。"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def build_seed():
    names = ['林知夏','陈一鸣','周予安','王思远','李沐晴','张书宁','刘奕辰','赵星禾','黄嘉言','吴可欣','徐景行','孙若溪','胡明轩','朱清越','高以宁','何子墨','郭雨桐','罗承宇','郑念慈','梁昱航','谢云舒','宋亦凡','唐语乔','许泽楷','韩舒然','冯锦程','邓芷涵','曹天佑','彭安澜','曾思齐']
    students=[dict(id=f'202400{i+1:02}',name=n,className='计算机2401' if i<20 else '软件工程2402',email=f'student{i+1}@example.invalid',phone=f'1380000{i+1:04}',status='在读') for i,n in enumerate(names)]
    teachers=[dict(id=f'T00{i+1}',name=n,title=t,department='计算机学院',email=f'teacher{i+1}@example.invalid',rating=r) for i,(n,t,r) in enumerate([('陈明','教授',4.9),('李文静','副教授',4.8),('王宇航','讲师',4.7)])]
    courses=[dict(id=c,name=n,credits=cr,teacherIds=['T001','T002','T003'],studentIds=[s['id'] for s in students],progress=p,room=room,schedule=sch,prerequisites=pre,description=d) for c,n,cr,p,room,sch,pre,d in [
        ('CS201','数据结构',4,62,'博学楼 A301','周二 08:00–09:40', ['CS101'],'从线性结构到树与图，用算法组织数据，用复杂度衡量效率。'),
        ('CS101','程序设计基础',3,85,'博学楼 B205','周三 10:00–11:40',[],'理解程序设计与问题求解，建立扎实的计算思维。'),
        ('CS301','数据库原理',3,46,'求实楼 C402','周四 14:00–15:40',['CS201'],'从关系模型、SQL 到事务，构建可靠的数据应用。')]]
    # 三位学生的虚构课程成绩依次对应平时、期中、期末。
    achievement_scores = {
        '20240001': {'CS201': (95, 92, 94), 'CS101': (96, 94, 97), 'CS301': (87, 84, 86)},  # 程序设计一等奖
        '20240004': {'CS201': (87, 86, 99), 'CS101': (85, 92, 84), 'CS301': (81, 76, 79)},  # 分享图算法
        '20240013': {'CS201': (85, 84, 96), 'CS101': (84, 91, 83), 'CS301': (80, 73, 76)},  # 算法集训
    }
    previous_scores = {}
    grades=[]
    for ci,c in enumerate(courses):
        for i,s in enumerate(students):
            grade_id = f'{c["id"]}:{s["id"]}'
            scores = (62+(i*13+ci*7)%38, 50+(i*11+ci*9)%50, 48+(i*17+ci*5)%52)
            if s['id'] in achievement_scores:
                previous_scores[grade_id] = scores
                scores = achievement_scores[s['id']][c['id']]
            grades.append(dict(id=grade_id,studentId=s['id'],courseId=c['id'],regular=scores[0],midterm=scores[1],final=scores[2]))
    assignments=[dict(id=f'A00{i+1}',courseId='CS201',title=t,description=d,deadline=dt,maxScore=100,teacherId='T001') for i,(t,d,dt) in enumerate([
        ('实验三 二叉树与遍历','实现二叉树的先序、中序、后序遍历，给出时间与空间复杂度，并分析空树边界。','2026-10-16T23:59'),
        ('实验二 栈与表达式求值','用栈实现中缀表达式转后缀表达式与求值，处理非法表达式。','2026-10-10T23:59'),
        ('课程项目 阶段设计文档','提交智慧教学管理系统的数据模型、算法设计与交互流程。','2026-10-20T23:59')])]
    submissions=[dict(id=f'A002:{s["id"]}',assignmentId='A002',studentId=s['id'],content='使用顺序栈完成表达式求值，已验证括号匹配和运算优先级。时间复杂度 O(n)。',submittedAt='2026-10-09 18:30',score=78+i%20 if i<18 else None,feedback='实现完整，建议补充异常输入测试。' if i<18 else '') for i,s in enumerate(students[:26])]
    submissions += [dict(id=f'A001:{s["id"]}',assignmentId='A001',studentId=s['id'],content='使用递归完成二叉树遍历，时间复杂度 O(n)，空间复杂度 O(h)。',submittedAt='2026-10-12 20:15',score=None,feedback='') for s in students[:8]]
    attendance=[dict(id=f'CS201:2026-10-13:{s["id"]}',studentId=s['id'],courseId='CS201',date='2026-10-13',status='缺勤' if i in [6,18] else '迟到' if i in [9,23] else '出勤') for i,s in enumerate(students)]
    records=[dict(id='R001',studentId=students[0]['id'],type='获奖',title='校级程序设计竞赛一等奖',severity=0,date='2026-10-09',description='个人赛获奖，计入综合发展档案。'),dict(id='R002',studentId=students[6]['id'],type='不良记录',title='连续缺勤提醒',severity=2,date='2026-10-13',description='需安排辅导并跟进学习状态。'),dict(id='R003',studentId=students[3]['id'],type='学术交流',title='开源技术分享会',severity=0,date='2026-10-11',description='分享图算法在校园导航中的应用。'),dict(id='R004',studentId=students[12]['id'],type='竞赛',title='大学生算法挑战赛',severity=0,date='2026-10-12',description='已报名，进入校内集训阶段。')]
    questions=[dict(id='Q001',studentId=students[6]['id'],courseId='CS201',title='链表删除节点时如何避免断链',content='删除中间节点时，应该先更新哪个指针？',priority=1,createdAt='2026-10-13 09:15',answer='',teacherId=''),dict(id='Q002',studentId=students[0]['id'],courseId='CS201',title='递归遍历的空间复杂度如何分析',content='平衡树与退化链表的复杂度是否相同？',priority=2,createdAt='2026-10-12 19:40',answer='递归栈深度等于树高 h，空间复杂度 O(h)。平衡树 h 为 O(log n)，退化树最坏为 O(n)。',teacherId='T001')]
    notices=[dict(id='N001',title='第六周教学安排与实验提醒',content='本周学习二叉树与遍历。请于周五前提交实验三，答疑时间为周三 16:00，地点博学楼 A301。',courseId='CS201',channel='站内',createdAt='2026-10-12 10:00',author='陈明')]
    expand_campus(students, teachers, courses, grades)
    return dict(version=1,campusRevision=1,demoGradeRevision=2,previousGradeScores=previous_scores,students=students,teachers=teachers,courses=courses,grades=grades,assignments=assignments,submissions=submissions,attendance=attendance,records=records,questions=questions,notices=notices,deliveries=[],audit=[dict(id='LOG001',time='2026-10-12 10:00',actor='系统',action='初始化演示数据',detail='600 名学生 · 20 个班 · 30 名教师 · 60 个教学班次')])

def expand_campus(students, teachers, courses, grades):
    programs = [
        ('计算机科学与技术','计算机','CS',['数据结构','程序设计基础','数据库原理']),
        ('软件工程','软件','SE',['软件设计','软件测试','软件项目管理']),
        ('人工智能','智能','AI',['机器学习','人工智能基础','计算机视觉']),
        ('数据科学与大数据技术','数据','DS',['数据分析','数据采集','数据可视化']),
        ('网络工程','网络','NE',['网络协议','网络基础','网络运维']),
    ]
    surnames = [s['name'][0] for s in students]
    given = '思源 嘉禾 书言 知行 星辰 云帆 予宁 景和 沐阳 欣悦 清欢 承泽 若初 子谦 雨桐 昕然 晨安 语棠 锦书 启航'.split()
    faculty = '刘洋 周敏 方宁 赵岚 孙悦 黄凯 李晨 徐静 陈浩 马宁 高远 张颖 罗翔 何平 吴越 梁辰 唐欣 程立 宋洁 许博 郭锐 袁青 邓博 苏杭 胡楠 郑朗 冯川'.split()
    periods = ['08:00–09:40','10:00–11:40','14:00–15:40']
    for m,(major,short,code,titles) in enumerate(programs):
        for t in range(6):
            n=m*6+t
            if n>=3:
                teachers.append(dict(id=f'T{n+1:03}',name=faculty[n-3],title=['教授','副教授','讲师'][t%3],department=major+'教研室',email=f'teacher{n+1}@example.invalid',rating=round(4.4+t/10,1)))
        for y,year in enumerate([2024,2023,2025,2026]):
            group=m*4+y
            label=f'{short}{year%100:02}01'
            roster=[]
            for i in range(30):
                if group==0:
                    s=students[i]
                else:
                    sid=f'{year}{m+1:02}{i+1:02}'
                    s=dict(id=sid,name=surnames[i]+given[(group+i)%20],email=f's{sid}@example.invalid',phone=f'139{group:04}{i+1:04}',status='在读')
                    students.append(s)
                s.update(year=str(year),major=major,className=label)
                roster.append(s['id'])
            for j,title in enumerate(titles):
                if group==0:
                    c=courses[j]
                else:
                    cid=f'{code}{year%100:02}-{j+1}'
                    c=dict(id=cid,name=title,credits=[4,3,3][j],progress=[62,85,46][j],description=f'{major}专业课程 · {title}',prerequisites=[])
                    courses.append(c)
                    for i,sid in enumerate(roster):
                        scores=[68+(i*7+group*3+j*5)%30,62+(i*11+group+j)%36,63+(i*13+group+j*3)%35]
                        grades.append(dict(id=f'{cid}:{sid}',studentId=sid,courseId=cid,regular=scores[0],midterm=scores[1],final=scores[2]))
                team=m*6+(y%2)*3
                c.update(classNames=[label],studentIds=roster.copy(),teacherIds=[f'T{team+k+1:03}' for k in range(3)],
                         room=f'博学楼 {m+1}0{y+1}',schedule=f'周{"二三四五"[y]} {periods[j]}',weights=dict(regular=30,midterm=20,final=50))

if __name__=='__main__':
    dest=ROOT/'dist'/'seed.json'
    dest.write_text(json.dumps(build_seed(),ensure_ascii=False,indent=2),encoding='utf-8')
    print('已生成 600 名学生、30 名教师、60 个教学班次')
