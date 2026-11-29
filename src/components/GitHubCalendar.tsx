import { useState } from 'react';
import { GitHubCalendar as ContributionGraph } from 'react-github-calendar';

const colors = ['var(--border)', 'var(--ink-accent)'];
const theme = { light: colors, dark: colors };

export default function GitHubCalendar({ username }: { username: string }) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [attempt, setAttempt] = useState(0);

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center gap-4 text-sm text-muted-foreground">
        <label>
          <span className="sr-only">贡献记录年份</span>
          <select
            className="cursor-pointer border-b border-border bg-background py-1 text-foreground"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
          >
            {Array.from({ length: 6 }, (_, i) => currentYear - i).map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setAttempt(attempt + 1)}
          className="cursor-pointer underline decoration-border underline-offset-4 hover:text-[var(--ink-accent)]"
        >
          刷新贡献记录
        </button>
      </div>
      <ContributionGraph
        key={`${username}-${year}-${attempt}`}
        username={username}
        year={year}
        blockSize={8}
        blockMargin={2}
        blockRadius={1}
        fontSize={12}
        showWeekdayLabels={false}
        theme={theme}
        labels={{
          totalCount: '{{year}} 年共 {{count}} 次贡献',
          months: Array.from({ length: 12 }, (_, i) => `${i + 1}月`),
          legend: { less: '少', more: '多' },
        }}
        errorMessage="暂时无法读取 GitHub 贡献记录。"
      />
    </div>
  );
}
