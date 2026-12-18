import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const repoUpdates = loadLib('repo-updates');
const src = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');

const update = (overrides) => ({
  _id: overrides.commitId || 'id',
  repoKey: 'frontend',
  repoFullName: 'actionauto-devteam/suprah-frontend',
  repoName: 'suprah-frontend',
  displayName: 'Frontend',
  category: 'frontend',
  branch: 'main',
  commitId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  shortCommitId: 'aaaaaaa',
  commitMessage: 'feat: feed',
  commitTitle: 'feat: feed',
  authorName: 'Ada Lovelace',
  authorUsername: 'ada',
  timestamp: '2026-12-18T15:00:00.000Z',
  commitUrl: 'https://github.com/actionauto-devteam/suprah-frontend/commit/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  ...overrides,
});

test('merges pushes newest first and keeps the same commit on two repositories', () => {
  const older = update({ commitId: 'older', timestamp: '2026-12-18T12:00:00.000Z', commitTitle: 'older' });
  const newer = update({ commitId: 'newer', timestamp: '2026-12-18T16:00:00.000Z', commitTitle: 'newer' });
  const sameShaOtherRepo = update({
    commitId: 'newer',
    repoFullName: 'actionauto-devteam/suprah-backend',
    repoKey: 'backend',
    category: 'backend',
    timestamp: '2026-12-18T16:00:00.000Z',
  });
  const merged = repoUpdates.mergeRepoUpdates([older], [newer, sameShaOtherRepo]);
  assert.deepEqual(merged.map((item) => item.repoFullName + '@' + item.commitId), [
    'actionauto-devteam/suprah-backend@newer',
    'actionauto-devteam/suprah-frontend@newer',
    'actionauto-devteam/suprah-frontend@older',
  ]);
});

test('an incoming payload replaces the stored copy of the same push', () => {
  const stored = update({ commitTitle: 'wip' });
  const incoming = update({ commitTitle: 'feat: feed' });
  const [only] = repoUpdates.mergeRepoUpdates([incoming], [stored]);
  assert.equal(only.commitTitle, 'feat: feed');
});

test('filters by category, repository, branch, author, and commit or file search', () => {
  const item = update({
    changes: { added: ['src/app/(dashboard)/repo-updates/page.tsx'], modified: [], removed: [] },
  });
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, {}), true);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { category: 'backend' }), false);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { category: 'Frontend' }), true);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { repo: 'frontend' }), true);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { repo: 'actionauto-devteam/suprah-frontend' }), true);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { repo: 'actionauto-devteam/suprah-backend' }), false);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { branch: 'main' }), true);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { branch: 'feature/feed' }), false);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { author: 'ada' }), true);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { search: 'AAAAAAA repo-updates' }), true);
  assert.equal(repoUpdates.matchesRepoUpdateFilters(item, { search: 'missing-file' }), false);
});

test('category pills keep frontend and backend first and append future categories', () => {
  assert.deepEqual(repoUpdates.collectCategories([], []), ['frontend', 'backend']);
  assert.deepEqual(
    repoUpdates.collectCategories(
      [
        { category: 'backend' },
        { category: 'Mobile' },
        { category: 'frontend' },
      ],
      [{ category: 'docs' }],
    ),
    ['frontend', 'backend', 'mobile', 'docs'],
  );
});

test('known categories keep their own colors and unknown ones still get a label', () => {
  const frontend = repoUpdates.categoryPresentation('frontend');
  const backend = repoUpdates.categoryPresentation('Backend');
  const mobile = repoUpdates.categoryPresentation('mobile');
  assert.match(frontend.badgeClass, /sky/);
  assert.match(backend.badgeClass, /violet/);
  assert.equal(frontend.label, 'Frontend');
  assert.equal(backend.label, 'Backend');
  assert.equal(mobile.label, 'Mobile');
  assert.notEqual(mobile.dotClass, frontend.dotClass);
  assert.notEqual(mobile.dotClass, backend.dotClass);
});

test('commit title, body, short sha, and file stats are derived when fields are partial', () => {
  const item = update({
    commitTitle: '',
    commitMessage: 'feat: feed\n\nAdds the activity page.',
    shortCommitId: '',
    commitId: 'abc123def456',
    changes: { modified: ['src/lib/repo-updates.ts'], additions: 12, deletions: 2 },
  });
  assert.equal(repoUpdates.commitTitleOf(item), 'feat: feed');
  assert.equal(repoUpdates.commitBodyOf(item), 'Adds the activity page.');
  assert.equal(repoUpdates.shortShaOf(item), 'abc123d');
  assert.equal(repoUpdates.authorInitials('Ada Lovelace'), 'AL');
  const summary = repoUpdates.changeSummary(item.changes);
  assert.equal(summary.filesChanged, 1);
  assert.equal(summary.additions, 12);
  assert.equal(summary.deletions, 2);
  assert.equal(summary.expandable, true);
  assert.equal(repoUpdates.changeSummary(undefined), null);
});

test('add repository accepts a GitHub URL and rejects a name without an owner', () => {
  const ok = repoUpdates.buildAddRepositoryInput({
    fullName: 'https://github.com/actionauto-devteam/suprah-backend.git',
    displayName: ' Backend ',
    category: 'Back End',
    defaultBranch: 'refs/heads/main',
    enabled: true,
  });
  assert.deepEqual(ok.input, {
    fullName: 'actionauto-devteam/suprah-backend',
    displayName: 'Backend',
    category: 'back-end',
    defaultBranch: 'main',
    enabled: true,
  });
  const bad = repoUpdates.buildAddRepositoryInput({
    fullName: 'suprah-frontend',
    displayName: 'Frontend',
    category: 'frontend',
    defaultBranch: '',
    enabled: true,
  });
  assert.equal(bad.error, 'Enter a GitHub repository as owner/name.');
});

test('the platform sidebar, mobile modules, page, API, and socket event are wired', () => {
  const sidebar = src('components/app-sidebar.tsx');
  const mobile = src('components/layout/mobile-nav-config.ts');
  const page = src('app/(dashboard)/repo-updates/page.tsx');
  const api = src('lib/api/repo-updates.ts');
  const hook = src('hooks/useRepoUpdates.ts');

  assert.match(sidebar, /title: "Repo Update"/);
  assert.match(sidebar, /url: "\/repo-updates"/);
  assert.match(sidebar, /icon: GitCommitHorizontal/);
  assert.match(sidebar, /isWhatsNew && whatsNewUnread > 0/);
  assert.match(mobile, /label: "Repo Update", href: "\/repo-updates", icon: GitCommitHorizontal/);
  assert.match(page, /RepoUpdatesView/);
  assert.match(api, /\/api\/repo-updates"/);
  assert.match(api, /\/api\/repo-updates\/repositories/);
  assert.match(api, /\/api\/repo-updates\/sync/);
  assert.match(hook, /repo-update:new/);
  assert.match(hook, /refetchInterval: 30_000/);
  assert.match(hook, /initializeSocket/);
});
