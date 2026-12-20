#!/usr/bin/env python3
"""Import the public AtCoder competition history for registered handles."""

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener
from protego import Protego


ATCODER_URL = "https://atcoder.jp"
USER_AGENT = "ProconNotificationHistory (+https://procon-notification.pages.dev/)"
HANDLE = re.compile(r"[a-z0-9_]{1,64}")
CONTEST_PATH = re.compile(r"/contests/([a-zA-Z0-9_-]+)")
MAX_HTML_BYTES = 16 * 1024 * 1024


class HistoryParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_history = False
        self.in_body = False
        self.complete = False
        self.saw_body = False
        self.cells = None
        self.cell = None
        self.contest_id = None
        self.title = None
        self.in_contest_link = False
        self.contests = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "table" and attributes.get("id") == "history":
            self.in_history = True
        if not self.in_history:
            return
        if tag == "tbody":
            self.in_body = True
            self.saw_body = True
        if not self.in_body:
            return
        if tag == "tr":
            self.cells = []
            self.contest_id = None
            self.title = None
        elif tag == "td" and self.cells is not None:
            self.cell = (attributes.get("data-order"), [])
        elif tag == "a" and self.cell is not None and len(self.cells) == 1:
            match = CONTEST_PATH.fullmatch(attributes.get("href") or "")
            if match and self.contest_id is None:
                self.contest_id = match[1]
                self.title = []
                self.in_contest_link = True

    def handle_data(self, data):
        if self.cell is not None:
            self.cell[1].append(data)
        if self.in_contest_link:
            self.title.append(data)

    def handle_endtag(self, tag):
        if not self.in_history:
            return
        if tag == "a":
            self.in_contest_link = False
        elif tag == "td" and self.cell is not None:
            self.cells.append(self.cell)
            self.cell = None
        elif tag == "tr" and self.cells is not None:
            self.contests.append(self.parse_row())
            self.cells = None
        elif tag == "tbody":
            self.in_body = False
        elif tag == "table":
            self.complete = self.saw_body and not self.in_body and self.cells is None
            self.in_history = False

    def parse_row(self):
        if len(self.cells) < 3 or not self.contest_id or self.title is None:
            raise ValueError("成績表の大会行を読み取れません")
        title = " ".join("".join(self.title).split())
        ended_at = datetime.fromisoformat("".join(self.cells[0][1]).strip())
        duration = self.cells[2][0]
        if not title or ended_at.tzinfo is None or not duration or not duration.isdecimal():
            raise ValueError("大会名・終了日時・競技時間のいずれかが不正です")
        started_at = ended_at - timedelta(milliseconds=int(duration))
        return {"id": self.contest_id, "title": title, "started_at": started_at.isoformat()}


def parse_history(html):
    parser = HistoryParser()
    parser.feed(html)
    parser.close()
    if not parser.complete:
        raise ValueError("公開成績表のテーブルが見つからないか、応答が途中で切れています")
    return parser.contests


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class AtCoder:
    def __init__(self):
        self.opener = build_opener(NoRedirects())
        self.last_request = None
        self.delay = 5
        self.robots = Protego.parse(self.read("/robots.txt"))
        self.delay = max(self.delay, self.robots.crawl_delay(USER_AGENT) or 0)

    def read(self, path):
        if self.last_request is not None:
            time.sleep(max(0, self.delay - (time.monotonic() - self.last_request)))
        self.last_request = time.monotonic()
        request = Request(ATCODER_URL + path, headers={"User-Agent": USER_AGENT})
        with self.opener.open(request, timeout=20) as response:
            body = response.read(MAX_HTML_BYTES + 1)
            if len(body) > MAX_HTML_BYTES:
                raise ValueError("AtCoder の応答が大きすぎます")
            return body.decode("utf-8")

    def history(self, handle):
        contests = {}
        for contest_type in ("algo", "heuristic"):
            path = f"/users/{handle}/history?contestType={contest_type}&lang=ja"
            if not self.robots.can_fetch(ATCODER_URL + path, USER_AGENT):
                raise PermissionError("robots.txt が公開成績表の取得を許可していません")
            for contest in parse_history(self.read(path)):
                contests.setdefault(contest["id"], contest)
        return list(contests.values())


class Supabase:
    def __init__(self, url, key):
        self.url = url.rstrip("/")
        self.headers = {"apikey": key, "Content-Type": "application/json"}
        self.opener = build_opener(NoRedirects())

    def rpc(self, name, body):
        request = Request(
            f"{self.url}/rest/v1/rpc/{name}",
            data=json.dumps(body, ensure_ascii=False).encode(),
            headers=self.headers,
            method="POST",
        )
        with self.opener.open(request, timeout=30) as response:
            return json.load(response)

    def handles(self, only):
        after = None
        while True:
            rows = self.rpc("list_atcoder_sync_handles", {"p_after": after, "p_only": only})
            if not rows:
                return
            for row in rows:
                yield row["handle"]
            after = rows[-1]["handle"]


def main():
    parser = argparse.ArgumentParser(description="登録済み AtCoder ハンドルの参加履歴を更新する")
    parser.add_argument("--handle", type=str.lower, help="指定した登録済みハンドルだけを更新する")
    args = parser.parse_args()
    if args.handle and not HANDLE.fullmatch(args.handle):
        parser.error("AtCoder ハンドルの形式が不正です")

    url = os.environ.get("SUPABASE_URL", "")
    key = os.environ.get("SUPABASE_SECRET_KEY", "")
    if not url.startswith("https://") or not key.startswith("sb_secret_"):
        parser.error("SUPABASE_URL と SUPABASE_SECRET_KEY を設定してください")
    supabase = Supabase(url, key)
    atcoder = None
    failed = False

    for handle in supabase.handles(args.handle):
        if atcoder is None:
            atcoder = AtCoder()
        fetched_at = datetime.now(timezone.utc).isoformat()
        try:
            contests = atcoder.history(handle)
        except (OSError, ValueError, OverflowError) as error:
            print(f"{handle}: 取得失敗 ({error})", file=sys.stderr)
            if isinstance(error, PermissionError) or (
                isinstance(error, HTTPError) and error.code in {401, 403, 429, 503}
            ):
                return 1
            failed = True
            continue

        saved = supabase.rpc("sync_atcoder_history", {
            "p_handle": handle, "p_contests": contests, "p_fetched_at": fetched_at,
        })
        if saved:
            print(f"{handle}: {len(contests)} 大会")
        else:
            print(f"{handle}: 登録状態または更新日時が変わったためスキップ")

    if args.handle and atcoder is None:
        print("指定されたハンドルは登録されていません", file=sys.stderr)
        return 1
    return int(failed)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (URLError, OSError, ValueError) as error:
        print(f"参加履歴の更新を中断しました: {error}", file=sys.stderr)
        sys.exit(1)
