import { useEffect, useState } from 'react';
import GitHubCalendar from './GitHubCalendar';

interface Status {
  type: string;
  id: string;
  text: string;
  created_timestamp: number;
  author: { screen_name: string };
  replying_to?: unknown;
  reposted_by?: unknown;
  media?: { photos?: unknown[]; videos?: unknown[] };
  likes: number;
  reposts: number;
  replies: number;
  views?: number;
}

interface TimelinePage {
  code: number;
  results: Status[];
  cursor?: { bottom?: string };
}

async function getStatuses(username: string, signal: AbortSignal) {
  const statuses = new Map<string, Status>();
  let cursor: string | undefined;
  for (let page = 0; page < 5 && statuses.size < 3; page++) {
    const query = new URLSearchParams({ count: '20' });
    if (cursor) query.set('cursor', cursor);
    const response = await fetch(`https://api.fxtwitter.com/2/profile/${encodeURIComponent(username)}/statuses?${query}`, { signal });
    if (!response.ok) throw new Error('Timeline request failed');
    const data: TimelinePage = await response.json();
    if (data.code !== 200 || !Array.isArray(data.results)) throw new Error('Invalid timeline response');
    for (const item of data.results) {
      if (item.type === 'status' && item.author?.screen_name?.toLowerCase() === username.toLowerCase()
        && !item.reposted_by && !item.replying_to && /^\d+$/.test(item.id) && Number.isFinite(item.created_timestamp)) {
        statuses.set(item.id, item);
      }
    }
    const nextCursor = data.cursor?.bottom;
    if (!nextCursor || nextCursor === cursor || !data.results.length) break;
    cursor = nextCursor;
  }
  return Array.from(statuses.values()).sort((a, b) => b.created_timestamp - a.created_timestamp).slice(0, 3);
}

const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' });
const countFormat = new Intl.NumberFormat('zh-CN', { notation: 'compact' });
const actionClass = 'cursor-pointer text-sm underline decoration-border underline-offset-4 hover:text-[var(--ink-accent)]';

function TwitterTimeline({ username }: { username: string }) {
  const [attempt, setAttempt] = useState(0);
  const [statuses, setStatuses] = useState<Status[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!attempt) return;
    const controller = new AbortController();
    getStatuses(username, controller.signal).then((items) => {
      if (!controller.signal.aborted) setStatuses(items);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt, username]);

  if (failed || !attempt) {
    return (
      <div className="space-y-2">
        {failed && <p role="status" className="text-sm text-muted-foreground">暂时无法读取 X 动态。</p>}
        <button type="button" className={actionClass} onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
          {failed ? '重试' : '查看最近动态'}
        </button>
      </div>
    );
  }
  if (!statuses) return <p role="status" className="text-sm text-muted-foreground">正在读取 X 动态…</p>;
  if (!statuses.length) return <p role="status" className="text-sm text-muted-foreground">近期没有原创动态。</p>;
  return (
    <ul className="divide-y divide-border">
      {statuses.map((status) => {
        const date = new Date(status.created_timestamp * 1000);
        return (
          <li key={status.id} className="pb-3 not-first:pt-3">
            <a href={`https://x.com/${username}/status/${status.id}`} target="_blank" rel="noopener noreferrer" className="group block">
              <time dateTime={date.toISOString()} className="text-xs text-muted-foreground">{dateFormat.format(date)}</time>
              <p className="mt-1 line-clamp-3 whitespace-pre-line wrap-anywhere text-sm leading-relaxed group-hover:text-[var(--ink-accent)]">
                {status.text}{(status.media?.photos?.length || status.media?.videos?.length) ? '（含媒体）' : ''}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {countFormat.format(status.likes)} 赞 · {countFormat.format(status.reposts)} 转发 · {countFormat.format(status.replies)} 回复
                {status.views ? ` · ${countFormat.format(status.views)} 浏览` : ''}
              </p>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export default function ActivityFeed({ githubUsername, twitterUsername }: { githubUsername: string; twitterUsername: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const username = twitterUsername.trim().replace(/^@+/, '');
  return (
    <div className="grid min-w-0 gap-7 text-foreground lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
      <section className="min-w-0">
        <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-semibold">GitHub 贡献</h3>
          <a className={actionClass} href={`https://github.com/${githubUsername}`} target="_blank" rel="noopener noreferrer">@{githubUsername} ↗</a>
        </header>
        {mounted && <GitHubCalendar username={githubUsername} />}
      </section>
      <section className="min-w-0">
        <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-semibold">X 动态</h3>
          <a className={actionClass} href={`https://x.com/${username}`} target="_blank" rel="noopener noreferrer">@{username} ↗</a>
        </header>
        {mounted && <TwitterTimeline key={username} username={username} />}
      </section>
    </div>
  );
}
