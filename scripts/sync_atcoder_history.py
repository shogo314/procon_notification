#!/usr/bin/env python3
"""Import public contest history for registered handles."""

import argparse
import json
import os
import re
import sys
import time
from html import unescape
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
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
    lowercase_handle = True

    def __init__(self, base_url):
        self.base_url = base_url
        self.opener = build_opener(NoRedirects())
        self.last_request = None
        self.delay = 5
        try:
            robots_text = self.read("/robots.txt")
        except HTTPError as error:
            if error.code != 404:
                raise
            robots_text = ""
        self.robots = Protego.parse(robots_text)
        self.delay = max(self.delay, self.robots.crawl_delay(USER_AGENT) or 0)

    def read(self, path, payload=None):
        if self.last_request is not None:
            time.sleep(max(0, self.delay - (time.monotonic() - self.last_request)))
        self.last_request = time.monotonic()
        headers = {"User-Agent": USER_AGENT}
        body = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(payload).encode()
        request = Request(self.base_url + path, data=body, headers=headers)
        with self.opener.open(request, timeout=20) as response:
            body = response.read(MAX_RESPONSE_BYTES + 1)
            if len(body) > MAX_RESPONSE_BYTES:
                raise ValueError("取得先の応答が大きすぎます")
            return body.decode("utf-8")

    def read_public(self, path, payload=None):
        if not self.robots.can_fetch(self.base_url + path, USER_AGENT):
            raise PermissionError("robots.txt が取得を許可していません")
        return self.read(path, payload)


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


class DMOJ(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_@.+-]{1,64}")
    lowercase_handle = False

    def __init__(self):
        super().__init__("https://dmoj.ca")
        self.contests = {}

    def api(self, path):
        response = json.loads(self.read_public("/api/v2/" + path))
        data = response.get("data") if isinstance(response, dict) else None
        if not isinstance(data, dict):
            raise ValueError("DMOJ API の応答形式が不正です")
        return data

    def load_contests(self, keys):
        for index in range(0, len(keys), 50):
            batch = keys[index:index + 50]
            page = 1
            while True:
                params = urlencode({"key": batch, "page": page}, doseq=True)
                result = self.api("contests?" + params)
                for row in result["objects"]:
                    key = row["key"]
                    self.contests[key] = contest_entry(key, row["name"], row["start_time"])
                if not result["has_more"]:
                    break
                page += 1

    def history(self, handle):
        user = self.api("user/" + quote(handle, safe=""))["object"]
        keys = list(dict.fromkeys(row["key"] for row in user["contests"]))
        if not all(isinstance(key, str) and CONTEST_ID.fullmatch(key) for key in keys):
            raise ValueError("DMOJ の大会IDが不正です")
        self.load_contests([key for key in keys if key not in self.contests])
        if any(key not in self.contests for key in keys):
            raise ValueError("一部の DMOJ 大会の開催情報を取得できませんでした")
        return [self.contests[key] for key in keys]


class Eolymp(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_.-]{1,64}")
    lowercase_handle = False
    graphql_path = "/spaces/00000000-0000-0000-0000-000000000000/graphql"

    def __init__(self):
        super().__init__("https://api.eolymp.com")

    def query(self, query, **variables):
        response = json.loads(self.read_public(self.graphql_path, {"query": query, "variables": variables}))
        if not isinstance(response, dict) or response.get("errors") or not isinstance(response.get("data"), dict):
            raise ValueError("Eolymp GraphQL の公開データを取得できませんでした")
        return response["data"]

    def history(self, handle):
        member = self.query(
            "query Member($handle: ID!) { member(id: $handle) { id } }",
            handle=handle,
        )["member"]
        if not member or not isinstance(member.get("id"), str):
            raise ValueError("Eolymp の公開ユーザーが見つかりません")
        contests = {}
        cursor = None
        seen_cursors = set()
        while True:
            page = self.query("""
                query History($member: ID!, $after: String) {
                  performance(memberId: $member, first: 100, after: $after, sort: TIMESTAMP, order: DESC) {
                    pageInfo { hasNextPage endCursor }
                    nodes { contest { id slug name startsAt } }
                  }
                }
            """, member=member["id"], after=cursor)["performance"]
            for node in page["nodes"]:
                contest = node["contest"]
                if contest is not None:
                    key = contest["slug"] or contest["id"]
                    contests[key] = contest_entry(key, contest["name"], contest["startsAt"])
            info = page["pageInfo"]
            if not info["hasNextPage"]:
                return list(contests.values())
            cursor = info["endCursor"]
            if not cursor or cursor in seen_cursors:
                raise ValueError("Eolymp の履歴ページを最後まで取得できませんでした")
            seen_cursors.add(cursor)


class ShareOJ(PublicHistorySource):
    handle_pattern = re.compile(r"[a-z][a-z0-9_]{2,19}")

    def __init__(self):
        super().__init__("https://api.share-oj.net")

    def history(self, handle):
        path = f"/users/{quote(handle, safe='')}/statistics"
        data = json.loads(self.read_public(path))
        if not isinstance(data, dict) or type(data.get("historyVisible")) is not bool:
            raise ValueError("ShareOJ の公開履歴の設定を確認できませんでした")
        if not data["historyVisible"]:
            return []
        rows = data["contests"]
        if rows is None:
            return []
        if not isinstance(rows, list):
            raise ValueError("ShareOJ の公開大会履歴の形式が不正です")
        contests = {}
        for row in rows:
            key = row["id"]
            contests[key] = contest_entry(key, row["title"], row["startsAt"])
        return list(contests.values())


class UOJ(PublicHistorySource):
    handle_pattern = re.compile(r"[A-Za-z0-9_]{1,64}")
    lowercase_handle = False
    contest_row = re.compile(
        r'<a href="/contest/([0-9]+)">[^<]+</a>.*?'
        r'https://www\.timeanddate\.com/worldclock/fixedtime\.html\?iso=([0-9]{8}T[0-9]{4})',
        re.S,
    )
    beijing = timezone(timedelta(hours=8))

    def __init__(self):
        super().__init__("https://uoj.ac")
        path = Path(__file__).resolve().parents[1] / "data/contest/uoj.json"
        with path.open(encoding="utf-8") as source:
            self.start_times = {key: contest["start"] for key, contest in json.load(source).items()}
        self.archive_page = 1

    def load_archive(self, keys):
        while self.archive_page is not None and any(key not in self.start_times for key in keys):
            page = self.archive_page
            html = self.read_public("/contests?" + urlencode({"page": page}))
            rows = list(self.contest_row.finditer(html))
            if not rows:
                raise ValueError("UOJ の大会一覧を読み取れません")
            for match in rows:
                key, value = match.groups()
                started_at = datetime.strptime(value, "%Y%m%dT%H%M").replace(tzinfo=self.beijing)
                self.start_times[key] = started_at.isoformat()
            self.archive_page = page + 1 if f'href="/contests?page={page + 1}"' in html else None

    def history(self, handle):
        html = self.read_public("/user/profile/" + quote(handle, safe=""))
        marker = re.search(r"\bvar\s+rating_data\s*=\s*", html)
        if not marker:
            raise ValueError("UOJ の公開レート履歴を読み取れません")
        series, _ = json.JSONDecoder().raw_decode(html[marker.end():])
        if not isinstance(series, list) or not all(isinstance(rows, list) for rows in series):
            raise ValueError("UOJ のレート履歴の形式が不正です")
        titles = {}
        for rows in series:
            for row in rows:
                if not isinstance(row, list) or len(row) < 4:
                    raise ValueError("UOJ のレート履歴の大会行が不正です")
                key, title = str(row[2]), row[3]
                if not re.fullmatch(r"[1-9][0-9]*", key) or not isinstance(title, str) or not title.strip():
                    raise ValueError("UOJ の大会IDまたは大会名が不正です")
                titles[key] = title.strip()
        self.load_archive(titles)
        return [{"id": key, "title": title, "started_at": self.start_times.get(key)} for key, title in titles.items()]


class Nowcoder(PublicHistorySource):
    handle_pattern = re.compile(r"[1-9][0-9]{0,18}")

    def __init__(self):
        super().__init__("https://ac.nowcoder.com")

    def history(self, handle):
        path = "/acm/contest/rating-history?" + urlencode({"uid": handle})
        response = json.loads(self.read_public(path))
        if not isinstance(response, dict) or response.get("code") != 0:
            raise ValueError("牛客の公開レート履歴を取得できませんでした")
        rows = response.get("data")
        if not isinstance(rows, list):
            raise ValueError("牛客の公開レート履歴の形式が不正です")
        contests = {}
        for row in rows:
            contest_id = row["contestId"]
            start_ms = row["time"]
            if type(contest_id) is not int or contest_id <= 0 or type(start_ms) is not int or start_ms <= 0:
                raise ValueError("牛客の大会IDまたは開催日時が不正です")
            key = str(contest_id)
            started_at = datetime.fromtimestamp(start_ms / 1000, timezone.utc).isoformat()
            contests[key] = contest_entry(key, row["contestName"], started_at)
        return list(contests.values())


class TLX(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_.-]{1,64}")
    lowercase_handle = False

    def __init__(self):
        super().__init__("https://api.tlx.toki.id")

    def history(self, handle):
        path = "/v2/contest-history/public?" + urlencode({"username": handle})
        response = json.loads(self.read_public(path))
        if not isinstance(response, dict):
            raise ValueError("TLX の公開大会履歴の形式が不正です")
        rows = response.get("data")
        metadata = response.get("contestsMap")
        if not isinstance(rows, list) or not isinstance(metadata, dict):
            raise ValueError("TLX の公開大会履歴の形式が不正です")
        contests = {}
        for row in rows:
            contest = metadata[row["contestJid"]]
            start_ms = contest["beginTime"]
            if type(start_ms) is not int or start_ms <= 0:
                raise ValueError("TLX の大会開催日時が不正です")
            key = contest["slug"]
            started_at = datetime.fromtimestamp(start_ms / 1000, timezone.utc).isoformat()
            contests[key] = contest_entry(key, contest["name"], started_at)
        return list(contests.values())


class DOJ(PublicHistorySource):
    handle_pattern = re.compile(r"[A-Za-z0-9_]{1,64}")
    lowercase_handle = False

    def __init__(self):
        super().__init__("https://doj.kr")

    def history(self, handle):
        path = f"/api/v1/users/{quote(handle, safe='')}/contest-participations"
        contests = {}
        cursors = set()
        query = {"limit": 100}
        while True:
            response = json.loads(self.read_public(f"{path}?{urlencode(query)}"))
            rows = response["participations"]
            cursor = response["nextCursor"]
            if not isinstance(rows, list):
                raise ValueError("DOJ の公開大会履歴の形式が不正です")
            for row in rows:
                contest = row["contest"]
                if contest["visibility"] != "PUBLIC" or contest["status"] != "ENDED":
                    continue
                if not row["startedAt"] or not row["finishedAt"]:
                    continue
                key = contest["slug"]
                contests[key] = contest_entry(key, contest["title"], contest["startAt"])
            if cursor is None:
                return list(contests.values())
            if not isinstance(cursor, str) or not cursor or cursor in cursors:
                raise ValueError("DOJ のページ分割カーソルが不正です")
            cursors.add(cursor)
            query["cursor"] = cursor


class SamCoding(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_.-]{1,64}")
    lowercase_handle = False
    start_time = re.compile(
        r"<th>\s*(?:Boshlanish vaqti|Start time|Время начала)\s*</th>"
        r'\s*<td>\s*<span\b[^>]*\bdata-datetime="([^"]+)"'
    )

    def __init__(self):
        super().__init__("https://samcoding.uz")
        path = Path(__file__).resolve().parents[1] / "data/contest/samcoding.json"
        with path.open(encoding="utf-8") as source:
            self.start_times = {key: contest["start"] for key, contest in json.load(source).items()}

    def history(self, handle):
        path = f"/profile/{quote(handle, safe='')}/rating-history"
        rows = json.loads(self.read_public(path))
        if not isinstance(rows, list):
            raise ValueError("SamCoding の公開レート履歴の形式が不正です")
        contests = {}
        for row in rows:
            contest_id = row["contest_id"]
            if type(contest_id) is not int or contest_id <= 0:
                raise ValueError("SamCoding の大会IDが不正です")
            key = str(contest_id)
            started_at = self.start_times.get(key)
            if started_at is None:
                overview = self.read_public(f"/contests/{key}")
                match = self.start_time.search(overview)
                if not match:
                    raise ValueError(f"SamCoding の大会 {key} の開始時刻を読み取れません")
                started_at = match[1]
            contests[key] = contest_entry(key, row["contest"], started_at)
            self.start_times[key] = started_at
        return list(contests.values())


class KEP(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_.-]{1,64}")
    lowercase_handle = False

    def __init__(self):
        super().__init__("https://kep.uz")
        path = Path(__file__).resolve().parents[1] / "data/contest/kep.json"
        with path.open(encoding="utf-8") as source:
            self.start_times = {key: contest["start"] for key, contest in json.load(source).items()}

    def history(self, handle):
        path = f"/api/contests-rating/{quote(handle, safe='')}/rating-changes/"
        rows = json.loads(self.read_public(path))
        if not isinstance(rows, list):
            raise ValueError("KEP.uz の公開レート履歴の形式が不正です")
        contests = {}
        for row in rows:
            contest_id = row["contestId"]
            if type(contest_id) is not int or contest_id <= 0:
                raise ValueError("KEP.uz の大会IDが不正です")
            key = str(contest_id)
            if key not in self.start_times:
                detail = json.loads(self.read_public(f"/api/contests/{key}/"))
                if detail["categoryTitle"] != "CompetitiveProgramming":
                    self.start_times[key] = None
                else:
                    entry = contest_entry(key, row["contestTitle"], detail["startTime"])
                    self.start_times[key] = entry["started_at"]
            started_at = self.start_times[key]
            if started_at is not None:
                contests[key] = contest_entry(key, row["contestTitle"], started_at)
        return list(contests.values())


class RoboContest(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_.-]{1,64}")
    lowercase_handle = False
    page_data = re.compile(r'<script\b[^>]*\bdata-page="robo-app"[^>]*>(.*?)</script>', re.S)

    def __init__(self):
        super().__init__("https://robocontest.uz")
        self.start_times = {}

    def read_props(self, path, component):
        match = self.page_data.search(self.read_public(path))
        if not match:
            raise ValueError("RoboContest の公開ページデータが見つかりません")
        page = json.loads(match[1])
        if page["component"] != component:
            raise ValueError("RoboContest から予期しないページが返されました")
        return page["props"]

    def history(self, handle):
        path = f"/profile/{quote(handle, safe='')}"
        rows = self.read_props(path, "Profile/Show")["ratingHistory"]
        if not isinstance(rows, list):
            raise ValueError("RoboContest の公開レート履歴の形式が不正です")
        contests = {}
        for row in rows:
            contest = row["contest"]
            contest_id = contest["id"]
            if type(contest_id) is not int or contest_id <= 0:
                raise ValueError("RoboContest の大会IDが不正です")
            key = str(contest_id)
            started_at = self.start_times.get(key)
            if started_at is None:
                detail = self.read_props(f"/olympiads/{key}", "Contest/Show")["olympiad"]
                if detail["id"] != contest_id:
                    raise ValueError("RoboContest の大会IDが履歴と一致しません")
                started_at = detail["startTime"]
            contests[key] = contest_entry(key, contest["name"], started_at)
            self.start_times[key] = started_at
        return list(contests.values())


class Topcoder(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_.-]{1,64}")
    lowercase_handle = False
    srm_row = re.compile(
        r'<tr>\s*<td>\d+</td>\s*<td>[^<]*</td>\s*<td>([^<]+)</td>'
        r'\s*<td><a href="/topcoder/srm/round/(\d+)/div/1"'
    )

    def __init__(self):
        super().__init__("https://api.topcoder.com")
        self.srm_titles = None

    def history(self, handle):
        path = f"/v6/members/{quote(handle, safe='')}/stats/history"
        records = json.loads(self.read_public(path))
        if not isinstance(records, list):
            raise ValueError("Topcoder の公開レート履歴の形式が不正です")
        contests = {}
        for record in records:
            if record["handle"].casefold() != handle.casefold():
                raise ValueError("Topcoder の応答のユーザー名が一致しません")
            tracks = record.get("DATA_SCIENCE", {})
            for track in ("SRM", "MARATHON_MATCH"):
                rows = tracks.get(track, {}).get("history", [])
                if not isinstance(rows, list):
                    raise ValueError("Topcoder の大会履歴の形式が不正です")
                if track == "SRM" and rows and self.srm_titles is None:
                    archive = PublicHistorySource("https://competitiveprogramming.info")
                    html = archive.read_public("/topcoder/srm")
                    self.srm_titles = {key: unescape(title).strip() for title, key in self.srm_row.findall(html)}
                    if not self.srm_titles:
                        raise ValueError("Topcoder の SRM 一覧を読み取れません")
                for row in rows:
                    contest_id = row["challengeId"]
                    if type(contest_id) not in (int, str) or not CONTEST_ID.fullmatch(str(contest_id)):
                        raise ValueError("Topcoder の大会IDが不正です")
                    key = str(contest_id)
                    if track == "SRM":
                        title = self.srm_titles.get(key) or f"SRM (Round ID {key})"
                        key = f"srm-{key}"
                    else:
                        title = row.get("challengeName") or f"Marathon Match ({key})"
                    date_ms = row["date"]
                    if type(date_ms) is not int or date_ms <= 0:
                        raise ValueError("Topcoder の大会日付が不正です")
                    date = datetime.fromtimestamp(date_ms / 1000, timezone.utc).isoformat()
                    contests[key] = contest_entry(key, title, date)
        return list(contests.values())


class CodeAny(PublicHistorySource):
    handle_pattern = re.compile(r"(?!\.\.?$)[A-Za-z0-9_.-]{1,64}")
    lowercase_handle = False
    rating_history = re.compile(r'<script\b[^>]*\bid="profile-rating-history"[^>]*>(.*?)</script>', re.S)

    def __init__(self):
        super().__init__("https://codeany.org")

    def history(self, handle):
        page = self.read_public(f"/en/users/{quote(handle, safe='')}")
        match = self.rating_history.search(page)
        if not match:
            raise ValueError("CodeAny の公開レート履歴が見つかりません")
        rows = json.loads(match[1])
        if not isinstance(rows, list):
            raise ValueError("CodeAny の公開レート履歴の形式が不正です")
        contests = {}
        for row in rows:
            contest_id = row["competition_id"]
            if type(contest_id) is not int or contest_id <= 0:
                raise ValueError("CodeAny の大会IDが不正です")
            key = str(contest_id)
            contests[key] = contest_entry(key, row["contest"], row["date"])
        return list(contests.values())


CONTEST_ID = re.compile(r"[A-Za-z0-9_-]+")


def contest_entry(key, title, started_at):
    if not isinstance(key, str) or not CONTEST_ID.fullmatch(key):
        raise ValueError("大会IDが不正です")
    if not isinstance(title, str) or not title.strip():
        raise ValueError("大会名が不正です")
    if not isinstance(started_at, str) or datetime.fromisoformat(started_at).tzinfo is None:
        raise ValueError("大会の開催日時が不正です")
    return {"id": key, "title": title.strip(), "started_at": started_at}


SOURCES = {
    "atcoder": AtCoder,
    "codeforces": Codeforces,
    "dmoj": DMOJ,
    "eolymp": Eolymp,
    "shareoj": ShareOJ,
    "uoj": UOJ,
    "nowcoder": Nowcoder,
    "tlx": TLX,
    "doj": DOJ,
    "samcoding": SamCoding,
    "kep": KEP,
    "robocontest": RoboContest,
    "topcoder": Topcoder,
    "codeany": CodeAny,
}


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
        except (OSError, ValueError, OverflowError, KeyError, TypeError) as error:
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
    parser.add_argument("--handle", help="指定した登録済みハンドルだけを更新する")
    args = parser.parse_args()
    if args.handle is not None:
        if args.site == "all":
            parser.error("--handle は単一サイトを指定してください")
        source_type = SOURCES[args.site]
        if source_type.lowercase_handle:
            args.handle = args.handle.lower()
        if not source_type.handle_pattern.fullmatch(args.handle):
            parser.error("--handle は有効なハンドルを指定してください")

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
