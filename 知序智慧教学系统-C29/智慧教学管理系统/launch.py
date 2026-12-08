"""从解压目录启动本地系统；浏览器只在服务就绪后打开。"""
import argparse
from functools import partial
import getpass
import os
import http.client
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import json
from pathlib import Path
import sys
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent
# Windows 的便携 Python 使用 ._pth，不会自动把入口脚本所在目录加入此列表。
sys.path.insert(0, str(ROOT))
import server


def existing_instance(port,mode,instance):
    conn = http.client.HTTPConnection('127.0.0.1', port, timeout=0.18)
    try:
        conn.request('GET', '/api/health')
        response = conn.getresponse()
        if response.status == 200:
            payload = json.loads(response.read(4096))
            return payload.get('instance') == instance and payload.get('mode')==mode and payload.get('backend') is True
    except (OSError, ValueError, AttributeError, http.client.HTTPException):
        return False
    finally:
        conn.close()
    return False


def open_browser(url):
    try:
        if webbrowser.open(url):
            return
    except (OSError, webbrowser.Error):
        pass
    print(f'请在浏览器地址栏打开 {url}', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, help='首选端口，默认 8765（后端）或 8767（前端演示）')
    parser.add_argument('--demo', action='store_true', help='仅前端演示，不写 SQLite')
    parser.add_argument('--no-browser', action='store_true', help='不自动打开浏览器')
    parser.add_argument('--production',action='store_true',help='正式模式，使用独立空库及私有初始密码')
    parser.add_argument('--db',type=Path,help='SQLite 数据库位置')
    args = parser.parse_args()
    if args.demo and args.production: parser.error('请选择一种运行模式')
    mode='production' if args.production else 'demo'
    db=args.db or ROOT/'data'/('production.sqlite3' if args.production else 'zhixu.sqlite3')
    instance=server.hashlib.sha256(os.path.normcase(str(db.resolve())).encode()).hexdigest()
    server.INSTANCE_ID=instance
    first = args.port if args.port is not None else (8767 if args.demo else 8766 if args.production else 8765)
    if not 1 <= first <= 65535:
        parser.error('端口须介于 1 与 65535 之间')
    ports = range(first, min(first + 20, 65536))
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT/'dist')) if args.demo else server.Handler
    print('正在检查本机端口并准备演示数据……', flush=True)
    for port in ports:
        if not args.demo and existing_instance(port,mode,instance):
            url = f'http://127.0.0.1:{port}/'
            print(f'此副本已启动：{url}', flush=True)
            if not args.no_browser:
                open_browser(url)
            return
    for port in ports:
        try:
            http = ThreadingHTTPServer(('127.0.0.1', port), handler)
            break
        except OSError as exc:
            if getattr(exc, 'winerror', None) not in (10013, 10048) and exc.errno not in (13, 48, 98, 10013, 10048):
                raise
    else:
        parser.exit(1, '没有可用端口，请用 --port 指定另一个端口。\n')

    with http:
        if not args.demo:
            server.DB = db
            password=None
            if args.production and not db.exists():
                password=os.environ.get('ZHIXU_ADMIN_PASSWORD') or getpass.getpass('首次创建正式库，请设置管理员密码（至少 12 位）：')
            try:
                server.init_db(db,mode,password)
            except (OSError,ValueError,server.sqlite3.Error) as exc:
                parser.exit(1,f'启动已停止。{exc}\n')
        url = f'http://127.0.0.1:{http.server_port}/' + ('?demo=1' if args.demo else '')
        mode = '浏览器演示模式' if args.demo else '正式 SQLite 模式' if args.production else '教学演示 SQLite 模式'
        print(f'知序 {mode}：{url}\n请保持此窗口开启；按 Ctrl+C 停止服务。', flush=True)
        if not args.no_browser:
            threading.Thread(target=open_browser, args=(url,), daemon=True).start()
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            print('\n本地服务已停止。', flush=True)


if __name__ == '__main__':
    main()
