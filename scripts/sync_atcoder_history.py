#!/usr/bin/env python3
"""Import public contest history for registered handles."""

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener
from protego import Protego


USER_AGENT = "ProconNotificationHistory (+https://procon-notification.pages.dev/)"
CONTEST_PATH = re.compile(r"/contests/([a-zA-Z0-9_-]+)")
MAX_RESPONSE_BYTES = 16 * 1024 * 1024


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


class PublicHistorySource:
    def __init__(self, base_url):
        self.base_url = base_url
        self.opener = build_opener(NoRedirects())
        self.last_request = None
        self.delay = 5
        self.robots = Protego.parse(self.read("/robots.txt"))
        self.delay = max(self.delay, self.robots.crawl_delay(USER_AGENT) or 0)

    def read(self, path):
        if self.last_request is not None:
            time.sleep(max(0, self.delay - (time.monotonic() - self.last_request)))
        self.last_request = time.monotonic()
        request = Request(self.base_url + path, headers={"User-Agent": USER_AGENT})
        with self.opener.open(request, timeout=20) as response:
            body = response.read(MAX_RESPONSE_BYTES + 1)
            if len(body) > MAX_RESPONSE_BYTES:
                raise ValueError("取得先の応答が大きすぎます")
            return body.decode("utf-8")

    def read_public(self, path):
        if not self.robots.can_fetch(self.base_url + path, USER_AGENT):
            raise PermissionError("robots.txt が取得を許可していません")
        return self.read(path)


class AtCoder(PublicHistorySource):
    handle_pattern = re.compile(r"[a-z0-9_]{1,64}")

    def __init__(self):
        super().__init__("https://atcoder.jp")

    def history(self, handle):
        contests = {}
        for contest_type in ("algo", "heuristic"):
            path = f"/users/{handle}/history?contestType={contest_type}&lang=ja"
            for contest in parse_history(self.read_public(path)):
                contests.setdefault(contest["id"], contest)
        return list(contests.values())


class Codeforces(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[a-z0-9_.-]{1,64}")

    def __init__(self):
        super().__init__("https://codeforces.com")
        self.start_times = None

    def api(self, method, **params):
        response = json.loads(self.read_public(f"/api/{method}?{urlencode(params)}"))
        if not isinstance(response, dict) or response.get("status") != "OK":
            comment = response.get("comment") if isinstance(response, dict) else None
            raise ValueError(f"Codeforces API: {comment or '応答形式が不正です'}")
        result = response.get("result")
        if not isinstance(result, list) or not all(isinstance(item, dict) for item in result):
            raise ValueError("Codeforces API の一覧を読み取れません")
        return result

    def load_start_times(self):
        path = Path(__file__).resolve().parents[1] / "data/contest/codeforces.json"
        with path.open(encoding="utf-8") as source:
            times = {contest_id: contest["start"] for contest_id, contest in json.load(source).items()}
        for contest in self.api("contest.list", gym="false"):
            start = contest.get("startTimeSeconds")
            if type(start) is int and type(contest.get("id")) is int:
                times[str(contest["id"])] = datetime.fromtimestamp(start, timezone.utc).isoformat()
        return times

    def history(self, handle):
        results = self.api("user.rating", handle=handle)
        if not results:
            return []
        if self.start_times is None:
            self.start_times = self.load_start_times()
        contests = {}
        for result in results:
            contest_id = result.get("contestId")
            title = result.get("contestName")
            if type(contest_id) is not int or contest_id <= 0 or not isinstance(title, str) or not title.strip():
                raise ValueError("Codeforces の大会IDまたは大会名が不正です")
            key = str(contest_id)
            contests[key] = {"id": key, "title": title.strip(), "started_at": self.start_times.get(key)}
        return list(contests.values())


SOURCES = {"atcoder": AtCoder, "codeforces": Codeforces}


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

    def handles(self, site, only):
        after = None
        method = "list_atcoder_sync_handles" if site == "atcoder" else "list_contest_sync_handles"
        params = {"p_only": only}
        if site != "atcoder":
            params["p_site"] = site
        while True:
            rows = self.rpc(method, {**params, "p_after": after})
            if not rows:
                return
            for row in rows:
                yield row["handle"]
            after = rows[-1]["handle"]

    def sync(self, site, handle, contests, fetched_at):
        method = "sync_atcoder_history" if site == "atcoder" else "sync_contest_history"
        params = {"p_handle": handle, "p_contests": contests, "p_fetched_at": fetched_at}
        if site != "atcoder":
            params["p_site"] = site
        return self.rpc(method, params)


def sync_site(supabase, site, only):
    source = None
    failed = False
    for handle in supabase.handles(site, only):
        if source is None:
            source = SOURCES[site]()
        fetched_at = datetime.now(timezone.utc).isoformat()
        try:
            contests = source.history(handle)
        except (OSError, ValueError, OverflowError) as error:
            print(f"{site}/{handle}: 取得失敗 ({error})", file=sys.stderr)
            if isinstance(error, PermissionError) or (
                isinstance(error, HTTPError) and error.code in {401, 403, 429, 503}
            ):
                return False
            failed = True
            continue

        saved = supabase.sync(site, handle, contests, fetched_at)
        if saved:
            print(f"{site}/{handle}: {len(contests)} 大会")
        else:
            print(f"{site}/{handle}: 登録状態または更新日時が変わったためスキップ")

    if only and source is None:
        print(f"{site}: 指定されたハンドルは登録されていません", file=sys.stderr)
        return False
    return not failed


def main():
    parser = argparse.ArgumentParser(description="登録済みハンドルの参加履歴を更新する")
    parser.add_argument("--site", choices=(*SOURCES, "all"), default="atcoder")
    parser.add_argument("--handle", type=str.lower, help="指定した登録済みハンドルだけを更新する")
    args = parser.parse_args()
    if args.handle is not None and (
        args.site == "all" or not SOURCES[args.site].handle_pattern.fullmatch(args.handle)
    ):
        parser.error("--handle は単一サイトの有効なハンドルを指定してください")

    url = os.environ.get("SUPABASE_URL", "")
    key = os.environ.get("SUPABASE_SECRET_KEY", "")
    if not url.startswith("https://") or not key.startswith("sb_secret_"):
        parser.error("SUPABASE_URL と SUPABASE_SECRET_KEY を設定してください")

    supabase = Supabase(url, key)
    sites = SOURCES if args.site == "all" else (args.site,)
    failed = False
    for site in sites:
        try:
            if not sync_site(supabase, site, args.handle):
                failed = True
        except (OSError, ValueError) as error:
            print(f"{site}: 参加履歴の更新を中断しました ({error})", file=sys.stderr)
            failed = True
    return int(failed)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (URLError, OSError, ValueError) as error:
        print(f"参加履歴の更新を中断しました: {error}", file=sys.stderr)
        sys.exit(1)
