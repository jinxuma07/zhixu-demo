"""停服后复制完整 SQLite 库，保留源文件且只写新目标。"""
import argparse
import os
from pathlib import Path
import sqlite3
import sys
from contextlib import closing
from tempfile import NamedTemporaryFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from server import check_db


def copy_database(source, destination):
    check_db(source)
    if destination.exists() or any(Path(str(destination)+suffix).exists() for suffix in ('-wal','-shm','-journal')):
        raise ValueError('目标已存在，请选择新的文件名，保留原库及关联文件。')
    destination.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=destination.parent, delete=False) as handle:
        tmp = Path(handle.name)
    try:
        with closing(sqlite3.connect(source.resolve().as_uri()+'?mode=ro',uri=True)) as src, closing(sqlite3.connect(tmp)) as dst:
            src.backup(dst)
        check_db(tmp)
        os.link(tmp,destination)
    finally:
        tmp.unlink(missing_ok=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation',choices=['backup','restore'])
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path)
    args=parser.parse_args()
    try:
        copy_database(args.source,args.destination)
    except (OSError,ValueError,sqlite3.Error) as exc:
        parser.exit(1,f'{exc}\n')
    print(f'完整性检查通过：{args.destination}')

