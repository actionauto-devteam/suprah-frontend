import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');
const between = (text, start, end) => {
  const from = text.indexOf(start);
  assert.ok(from >= 0, `missing ${start}`);
  const to = text.indexOf(end, from + start.length);
  assert.ok(to > from, `missing ${end} after ${start}`);
  return text.slice(from, to + end.length);
};

const tab = source('components/LeadsTab.tsx');
const hook = source('hooks/useLeads.ts');
const socketBlock = between(tab, '// 2. Real-Time WebSocket Implementation', '}, [getToken, requestLiveRefresh, queryClient]);');

test('live lead events ask for one shared refresh instead of reloading the list each time', () => {
  assert.match(tab, /const LIVE_LIST_REFRESH_DELAY_MS = 1_500;/);
  assert.doesNotMatch(socketBlock, /refetch\(\)/);
  assert.doesNotMatch(socketBlock, /queryKey: \["leads"\]/);
  assert.match(socketBlock, /listen\("lead:new", [\s\S]*?requestLiveRefresh\(\{ list: currentPageRef\.current === 1 \}\);/);
  assert.match(socketBlock, /listen\("lead:update", [\s\S]*?requestLiveRefresh\(\{ calls: true, leadId \}\);/);
  assert.match(socketBlock, /listen\("lead:assigned", [\s\S]*?requestLiveRefresh\(\{ leadId: data\?\.leadId \}\);/);
  assert.match(socketBlock, /listen\("lead:delete", [\s\S]*?requestLiveRefresh\(\);/);
  assert.match(socketBlock, /listen\("email:message:new", [\s\S]*?requestLiveRefresh\(\{ leadId \}\);/);
  assert.match(socketBlock, /onSocketChange\([\s\S]*?requestLiveRefresh\(\);/);
});

test('a burst of events waits for one timer, and an event about the open lead refreshes right away', () => {
  const request = between(tab, 'const requestLiveRefresh = React.useCallback(', '[runLiveRefresh],');
  assert.match(request, /if \(document\.hidden\) return;/);
  assert.match(request, /String\(options\.leadId\) === openLeadId\) \{\s+runLiveRefresh\(\);\s+return;/);
  assert.match(request, /if \(liveRefreshTimerRef\.current\) return;\s+liveRefreshTimerRef\.current = window\.setTimeout\(runLiveRefresh, LIVE_LIST_REFRESH_DELAY_MS\);/);
  const run = between(tab, 'const runLiveRefresh = React.useCallback(', '}, [queryClient, refetch, refreshLeadCounts]);');
  assert.match(run, /if \(!wanted \|\| document\.hidden\) return;/);
  assert.match(run, /if \(wanted\.list\) void refetch\(\);\s+else refreshLeadCounts\(\);/);
});

test('a hidden tab waits, then catches up once when it is shown again', () => {
  const effect = between(tab, 'const catchUp = () => {', '}, [runLiveRefresh]);');
  assert.match(effect, /if \(!document\.hidden\) runLiveRefresh\(\);/);
  assert.match(effect, /document\.addEventListener\("visibilitychange", catchUp\);/);
  assert.match(effect, /document\.removeEventListener\("visibilitychange", catchUp\);/);
});

test('the page no longer checks the mailbox by itself, and the Refresh buttons still do', () => {
  assert.doesNotMatch(tab, /SAFETY_SYNC/);
  assert.doesNotMatch(tab, /if \(centralStatusLoaded\) (void )?syncAndRefresh\(\)/);
  assert.equal((tab.match(/syncAndRefresh\(\)/g) || []).length, 1);
  assert.match(tab, /onClick=\{syncAndRefresh\}\s+data-testid="leads-refresh-button"/);
  assert.match(tab, /data-testid="leads-refresh-menu-item"[\s\S]{0,200}onSelect=\{\(\) => void syncAndRefresh\(\)\}/);
  assert.match(tab, /data-testid="leads-live-updates"/);
});

test('one refresh reloads the list and the counts once, and nothing polls in a hidden tab', () => {
  const refresh = between(hook, 'const invalidateAndRefetch = useCallback(', '[queryClient],');
  assert.match(refresh, /await queryClient\.invalidateQueries\(\{ queryKey: \["leads"\] \}\);/);
  assert.doesNotMatch(refresh, /await refetch\(\)/);
  const intervals = hook.match(/refetchInterval: /g) || [];
  const background = hook.match(/refetchIntervalInBackground: false,/g) || [];
  assert.ok(intervals.length >= 1);
  assert.equal(background.length, intervals.length);
});

test('typing in search waits a short moment before asking the server', () => {
  assert.match(hook, /export const LEADS_SEARCH_DELAY_MS = 300;/);
  assert.match(hook, /setTimeout\(\(\) => setQuerySearch\(search\), LEADS_SEARCH_DELAY_MS\)/);
  assert.match(hook, /queryKey: \[\s+"leads",\s+page,\s+limit,\s+querySearch,/);
  assert.match(hook, /if \(querySearch\) \{\s+params\.append\("search", querySearch\);/);
  assert.match(hook, /isPlaceholderData: isPlaceholderData \|\| querySearch !== search,/);
});
