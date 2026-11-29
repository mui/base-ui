/**
 * Fixture coverage for the changelog renderers. Run with `pnpm test:changelog` (the Vitest projects
 * don't collect `scripts/`). Needs no GitHub access: the data is what `fetchChangelogData` returns.
 */
import { compile } from '@mdx-js/mdx';
import { describe, expect, it } from 'vitest';
import type { ChangelogChange, ChangelogData } from '@mui/internal-code-infra/changelog';
import { renderChangelog, renderDocsPage } from './changelog.mts';

interface ChangeFixture {
  number: number;
  title: string;
  labels?: string[];
  body?: string;
  login?: string;
}

function createChange({
  number,
  title,
  labels = [],
  body = '',
  login = 'alice',
}: ChangeFixture): ChangelogChange {
  const author = { login, name: null, association: 'team' as const, isBot: false };

  return {
    title,
    message: title,
    sha: `${number}`.padEnd(40, '0'),
    url: `https://github.com/mui/base-ui/pull/${number}`,
    labels,
    isBreakingChange: false,
    pullRequest: { number, title, body, openedBy: author },
    author,
    createdAt: null,
    mergedAt: `2026-01-01T00:${String(number % 60).padStart(2, '0')}:00Z`,
  };
}

function createData(changes: ChangeFixture[]): ChangelogData {
  return {
    repository: { owner: 'mui', repo: 'base-ui' },
    previous: { ref: 'v1.0.0', sha: 'a'.repeat(40) },
    release: { ref: 'master', sha: 'b'.repeat(40) },
    version: '1.1.0',
    date: '2026-01-02T00:00:00.000Z',
    changes: changes.map(createChange),
    packages: [],
  };
}

describe('renderChangelog', () => {
  it('puts an unlabeled change in the section of the component its prefix names', () => {
    const view = renderChangelog(
      createData([
        { number: 100, title: '[radio] Fix keyboard navigation' },
        { number: 101, title: '[radio group] Fix focus', labels: ['component: radio group'] },
      ]),
    );

    expect(view).toContain(
      '### Radio Group\n\n- Fix keyboard navigation (#100) by @alice\n- Fix focus (#101) by @alice',
    );
    expect(view).not.toContain('### General changes');
  });

  it('puts an unlabeled change in General changes when no change in the release is labeled with the component its prefix names', () => {
    const view = renderChangelog(
      createData([{ number: 100, title: '[radio] Fix keyboard navigation' }]),
    );

    expect(view).toContain('### General changes\n\n- Fix keyboard navigation (#100) by @alice');
    expect(view).not.toContain('### Radio Group');
  });

  it('puts a change to all components in General changes when the release has no section for its prefix', () => {
    const view = renderChangelog(
      createData([
        { number: 100, title: '[radio] Fix focus', labels: ['scope: all components'] },
        { number: 101, title: '[tabs] Fix indicator', labels: ['component: tabs'] },
      ]),
    );

    expect(view).toContain('### General changes\n\n- Fix focus (#100) by @alice');
    expect(view).not.toContain('### Radio Group');
  });

  it('puts a change to all components in the section of its prefix when the release has one', () => {
    const view = renderChangelog(
      createData([
        { number: 100, title: '[tabs] Fix focus', labels: ['scope: all components'] },
        { number: 101, title: '[tabs] Fix indicator', labels: ['component: tabs'] },
      ]),
    );

    expect(view).toContain(
      '### Tabs\n\n- Fix focus (#100) by @alice\n- Fix indicator (#101) by @alice',
    );
  });

  it('leaves out a change and its revert', () => {
    const view = renderChangelog(
      createData([
        { number: 100, title: '[tabs] Add orientation', labels: ['component: tabs'] },
        {
          number: 101,
          title: 'Revert "[tabs] Add orientation"',
          labels: ['component: tabs'],
          body: 'Reverts #100',
        },
        { number: 102, title: '[tabs] Fix indicator', labels: ['component: tabs'] },
      ]),
    );

    expect(view).toContain('- Fix indicator (#102)');
    expect(view).not.toContain('#100');
    expect(view).not.toContain('#101');
  });

  it('lists a change whose revert was reverted', () => {
    const view = renderChangelog(
      createData([
        { number: 100, title: '[tabs] Add orientation', labels: ['component: tabs'] },
        {
          number: 101,
          title: 'Revert "[tabs] Add orientation"',
          labels: ['component: tabs'],
          body: 'Reverts #100',
        },
        {
          number: 102,
          title: 'Revert "Revert "[tabs] Add orientation""',
          labels: ['component: tabs'],
          body: 'Reverts #101',
        },
      ]),
    );

    expect(view).toContain('### Tabs\n\n- Add orientation (#100) by @alice');
    expect(view).not.toContain('#101');
    expect(view).not.toContain('#102');
  });

  it('credits the author of a change it leaves out', () => {
    const view = renderChangelog(
      createData([
        { number: 100, title: '[utils] Share a helper', login: 'bob' },
        { number: 101, title: '[tabs] Fix indicator', labels: ['component: tabs'] },
      ]),
    );

    expect(view).not.toContain('Share a helper');
    expect(view).toContain('All contributors of this release in alphabetical order: @alice, @bob');
  });
});

describe('renderDocsPage', () => {
  it.each([
    {
      name: 'a less-than sign and braces',
      title: 'Fix error about `props.ref` access in React <=18 {sometimes}',
      text: 'Fix error about `props.ref` access in React &lt;=18 \\{sometimes\\}',
    },
    {
      name: 'a tag in a code span',
      title: 'Prevent popups from sticking when pressing `<a>` tags',
      text: 'Prevent popups from sticking when pressing `<a>` tags',
    },
    {
      name: 'a backtick that no run of the same length closes',
      title: 'Fix a ` stray <broken tag and a ``placeholder``',
      text: 'Fix a ` stray &lt;broken tag and a ``placeholder``',
    },
    {
      name: 'a code span that contains a shorter backtick run',
      title: 'Document ``a ` <b>`` and <c>',
      text: 'Document ``a ` <b>`` and &lt;c>',
    },
    {
      name: 'escaped braces and backticks',
      title: 'Fix an escaped \\{literal value\\} and \\`<d>`',
      text: 'Fix an escaped \\{literal value\\} and \\`&lt;d>`',
    },
  ])('writes a title with $name as text that MDX compiles', async ({ title, text }) => {
    const view = renderDocsPage(createData([{ number: 100, title }]));

    expect(view).toContain(`- ${text} ([#100](https://github.com/mui/base-ui/pull/100))`);
    await expect(compile(view)).resolves.toHaveProperty('value');
  });
});
