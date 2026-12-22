'use client';

import { useEffect, useState } from 'react';
import { getProfilesClient } from '@/lib/profiles';

type Activity = {
  starts_on: string;
  ends_on: string;
  has_older: boolean;
  days: { date: string; count: number }[];
};

const dayMs = 86_400_000;
const weekCount = 53;
const averageWindow = 4;
const lookbackWeeks = averageWindow - 1;
const levels = ['bg-gray-100', 'bg-green-200', 'bg-green-400', 'bg-green-600', 'bg-green-800'];
const shortDate = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long', timeZone: 'UTC' });

export default function ContestActivity({ profileId, site }: { profileId: string; site: string | null }) {
  const [period, setPeriod] = useState(0);
  const [activity, setActivity] = useState<Activity>();
  const [error, setError] = useState(false);

  function changePeriod(next: number) {
    setActivity(undefined);
    setError(false);
    setPeriod(next);
  }

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) return;
    const controller = new AbortController();
    void (async () => {
      const { data, error } = await client.rpc('get_public_contest_activity_period', {
        p_id: profileId, p_site: site, p_period: period,
      })
        .abortSignal(controller.signal).maybeSingle<Activity>();
      if (controller.signal.aborted) return;
      if (error || !data) setError(true);
      else setActivity(data);
    })();
    return () => controller.abort();
  }, [period, profileId, site]);

  return (
    <div className="space-y-3 rounded-lg border border-gray-200 p-4">
      <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="参加回数の表示期間">
        <button type="button" className="underline disabled:text-gray-500"
          disabled={!activity?.has_older} onClick={() => changePeriod(period + 1)}>前の53週</button>
        <button type="button" className="underline disabled:text-gray-500"
          disabled={period === 0} onClick={() => changePeriod(period - 1)}>次の53週</button>
      </nav>
      {error ? <p role="alert" className="text-sm text-red-700">参加回数を読み込めませんでした。</p>
        : !activity ? <p role="status" className="text-sm text-gray-700">参加回数を読み込んでいます…</p>
        : <ActivityCharts activity={activity} isCurrent={period === 0} />}
    </div>
  );
}

function ActivityCharts({ activity, isCurrent }: { activity: Activity; isCurrent: boolean }) {
  const end = new Date(activity.ends_on);
  const start = new Date(activity.starts_on).getTime();
  const counts = new Map(activity.days.map(({ date, count }) => [date, count]));
  const allWeeks = Array.from({ length: weekCount + lookbackWeeks }, (_, index) => {
    const first = start + (index - lookbackWeeks) * 7 * dayMs;
    const last = Math.min(first + 6 * dayMs, end.getTime());
    const days = Array.from({ length: 7 }, (_, day) => {
      const date = new Date(first + day * dayMs);
      const key = date.toISOString().slice(0, 10);
      return { key, date, count: date <= end ? (counts.get(key) ?? 0) : null };
    });
    return {
      first,
      days,
      count: days.reduce((sum, day) => sum + (day.count ?? 0), 0),
      label: `${shortDate.format(first)}〜${shortDate.format(last)}`,
    };
  });
  const weeks = allWeeks.slice(lookbackWeeks);
  const total = weeks.reduce((sum, week) => sum + week.count, 0);
  const peak = Math.max(...weeks.map((week) => week.count));
  const averages = weeks.map((_, index) => {
    if (isCurrent && index === weeks.length - 1) return null;
    return allWeeks.slice(index, index + averageWindow)
      .reduce((sum, week) => sum + week.count, 0) / averageWindow;
  });
  const latestAverage = averages[averages.length - (isCurrent ? 2 : 1)] ?? 0;
  const averageLabel = isCurrent ? '先週まで' : '期間末まで';
  const scalePeak = Math.max(peak, ...averages.map((average) => average ?? 0));
  const tickStep = Math.max(1, Math.ceil(scalePeak / 4));
  const tickCount = Math.max(1, Math.ceil(scalePeak / tickStep));
  const axisMax = tickCount * tickStep;
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => index * tickStep);
  const monthTicks = weeks.flatMap((week, index) => {
    const monthStart = week.days.find((day) => day.count !== null && day.date.getUTCDate() === 1);
    return monthStart ? [{ index, label: `${monthStart.date.getUTCMonth() + 1}月` }] : [];
  });

  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-700">
        {fullDate.format(start)}〜{fullDate.format(end)}（日本時間）に <strong className="text-black">{total}大会</strong>
      </p>
      <div dir="rtl" tabIndex={0} className="overflow-x-auto" aria-label="日別・週別の参加回数グラフ">
        <div dir="ltr" className="min-w-[40rem] space-y-5">
          <figure aria-labelledby="contest-daily-caption">
            <figcaption id="contest-daily-caption" className="mb-2 text-sm font-semibold">日別の参加回数</figcaption>
            <div className="grid grid-cols-[2rem_minmax(0,1fr)]">
              <MonthAxis ticks={monthTicks} className="col-start-2" />
              <div className="grid grid-rows-7 gap-[3px] pr-2 text-[10px] leading-none text-gray-600" aria-hidden="true">
                {['日', '', '火', '', '木', '', '土'].map((label, index) => (
                  <span key={index} className="flex min-h-0 items-center justify-end">{label}</span>
                ))}
              </div>
              <div className="flex" role="img" aria-label={`日曜から土曜の順で表示した日別の参加回数。合計${total}大会。`}>
                {weeks.map((week) => (
                  <div key={week.first} className="grid min-w-0 flex-1 grid-rows-7 gap-[3px] px-[1.5px]">
                    {week.days.map((day) => (
                      <span key={day.key}
                        title={day.count === null ? undefined : `${fullDate.format(day.date)} · ${day.count}大会`}
                        className={`aspect-square rounded-[2px] ${day.count === null ? '' : levels[Math.min(day.count, 4)]}`} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 flex justify-end text-xs text-gray-600">
              <span className="flex items-center gap-1" aria-label="色の濃さは0、1、2、3、4大会以上">
                0大会 {levels.map((level) => <span key={level} className={`size-2.5 rounded-[2px] ${level}`} />)} 4大会以上
              </span>
            </div>
          </figure>
          <figure aria-labelledby="contest-weekly-caption">
            <figcaption id="contest-weekly-caption" className="mb-2 text-sm font-semibold">週別の参加回数</figcaption>
            <div className="mb-2 text-xs text-gray-600">大会数</div>
            <div className="grid grid-cols-[2rem_minmax(0,1fr)]">
              <div className="relative h-28 text-xs tabular-nums text-gray-700" aria-hidden="true">
                {ticks.map((tick) => (
                  <span key={tick} className="absolute right-2 translate-y-1/2"
                    style={{ bottom: `${tick / axisMax * 100}%` }}>{tick}</span>
                ))}
              </div>
              <div className="relative flex h-28 items-end" role="img"
                aria-label={`日曜始まりの週別の参加回数。目盛りは0から${axisMax}大会まで${tickStep}大会刻み。最多は週${peak}大会。${averageLabel}の4週移動平均は週${latestAverage}大会。`}>
                {ticks.map((tick) => (
                  <span key={tick} aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 border-t ${tick === 0 ? 'border-gray-400' : 'border-gray-200'}`}
                    style={{ bottom: `${tick / axisMax * 100}%` }} />
                ))}
                {monthTicks.map(({ index }) => (
                  <span key={index} aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 border-l border-dashed border-gray-200"
                    style={{ left: `${index / weekCount * 100}%` }} />
                ))}
                {weeks.map((week, index) => {
                  const average = averages[index];
                  const next = averages[index + 1];
                  const y = average === null ? 0 : 100 - average / axisMax * 100;
                  const nextY = next == null ? 0 : 100 - next / axisMax * 100;
                  return (
                    <span key={week.first} className="relative flex h-full min-w-0 flex-1 items-end px-[1.5px]"
                      title={`${week.label} · ${week.count}大会${average === null ? '' : ` · 4週平均 ${average}大会`}`}>
                      <span className="w-full rounded-t-sm bg-green-600"
                        style={{ height: `${week.count / axisMax * 100}%` }} />
                      {average !== null && next != null && (
                        <span className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-full bg-blue-700"
                          style={{ clipPath: `polygon(0 calc(${y}% - 1px), 100% calc(${nextY}% - 1px), 100% calc(${nextY}% + 1px), 0 calc(${y}% + 1px))` }} />
                      )}
                    </span>
                  );
                })}
              </div>
              <MonthAxis ticks={monthTicks} className="col-start-2 mt-1" />
            </div>
            <p className="mt-2 flex items-center gap-2 text-xs text-gray-600">
              <span aria-hidden="true" className="h-0.5 w-4 bg-blue-700" />
              4週移動平均（{averageLabel} · 直近平均 {latestAverage}大会／週）
            </p>
          </figure>
        </div>
      </div>
      <p className="text-xs text-gray-600">公開履歴に開催日がある大会を集計しています。</p>
    </div>
  );
}

function MonthAxis({ ticks, className }: { ticks: { index: number; label: string }[]; className: string }) {
  return (
    <div className={`relative h-5 text-xs text-gray-600 ${className}`} aria-hidden="true">
      {ticks.map(({ index, label }) => (
        <span key={index} className="absolute whitespace-nowrap"
          style={{ left: `min(${index / weekCount * 100}%, calc(100% - 2em))` }}>
          {label}
        </span>
      ))}
    </div>
  );
}
