"""CodeArena の定期取得前に、保存した認証情報で一覧を確認する。"""

import argparse
import getpass
import json
import os
from pathlib import Path
from urllib.parse import urljoin, urlparse

import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from survey.codearena import CONFIG, get_contest


def setup():
    username = input("CodeArena username/email: ").strip()
    password = getpass.getpass("CodeArena password: ")
    if not username or not password:
        raise SystemExit("両方入力してください")
    CONFIG.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with open(CONFIG, "x", opener=lambda path, flags: os.open(path, flags, 0o600)) as file:
        json.dump(dict(username=username, password=password), file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--setup", action="store_true")
    args = parser.parse_args()
    if args.setup:
        setup()
    print(f"取得対象 {len(get_contest())} 件")
