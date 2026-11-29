import {
  bulletList,
  creditAuthors,
  formatAuthor,
  formatDate,
  formatReference,
  formatSubHeader,
  groupBy,
  joinBlocks,
  joinWords,
  labelValues,
  matchPrefix,
  parseTitle,
  section,
} from '@mui/internal-code-infra/changelog';
import type { ChangelogChange, ChangelogData } from '@mui/internal-code-infra/changelog';

const GENERAL_CHANGES = 'General changes';
const BREAKING_CHANGE = '🚨 **Breaking change:**';
const ALL_COMPONENTS_LABEL = 'scope: all components';

const EXCLUDED_LABELS = new Set([
  'dependencies',
  'docs',
  'examples',
  'experiments',
  'internal',
  'release',
  'scope: code-infra',
  'scope: docs-infra',
  'scope: support-infra',
  'scope: temporal',
  'test',
  'website',
]);

const EXCLUDED_PREFIXES = new Set(['utils', 'internals', 'example', 'examples', 'experiments']);
const EXCLUDED_CONTRIBUTORS = new Set(['Copilot']);
const REVERT = /^Reverts #(\d+)/;
const TEST = /\btests?\b/i;

/** Title prefixes of parts that have no section of their own. */
const COMPONENT_OF = new Map([['radio', 'radio group']]);
const HEADINGS = new Map([['otp field', 'OTP Field']]);

// Pinned, so that the order doesn't depend on the locale of the machine.
const COLLATOR = new Intl.Collator('en');

function getHeading(component: string) {
  if (component !== component.toLowerCase()) {
    return component;
  }

  return HEADINGS.get(component) ?? component.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function getComponents(labels: string[]) {
  return [...labelValues(labels, 'component'), ...labelValues(labels, 'hook')];
}

function getPart(prefix: string) {
  const part = matchPrefix(prefix, COMPONENT_OF.keys());

  return (part && COMPONENT_OF.get(part)) ?? prefix;
}

function createRouter(changes: ChangelogChange[]) {
  const known = new Set(changes.flatMap(({ labels }) => getComponents(labels)));

  return ({ labels, title }: ChangelogChange) => {
    // A change to all components still goes to the component its prefix names, if any.
    const labeled = labels.includes(ALL_COMPONENTS_LABEL) ? [] : getComponents(labels);

    const components =
      labeled.length > 0
        ? labeled
        : parseTitle(title).prefixes.flatMap((prefix) => matchPrefix(getPart(prefix), known) ?? []);

    return components.length > 0 ? components.map(getHeading) : GENERAL_CHANGES;
  };
}

/** Prefix by prefix, and changes without prefixes last. */
function comparePrefixes(a: string[], b: string[]) {
  if (a.length === 0 || b.length === 0) {
    return b.length - a.length;
  }

  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const order = COLLATOR.compare(a[index].toLowerCase(), b[index].toLowerCase());

    if (order !== 0) {
      return order;
    }
  }

  return a.length - b.length;
}

/** By prefixes, then in the order they were merged. */
function compareChanges(a: ChangelogChange, b: ChangelogChange) {
  return (
    comparePrefixes(parseTitle(a.title).prefixes, parseTitle(b.title).prefixes) ||
    Date.parse(a.mergedAt ?? '') - Date.parse(b.mergedAt ?? '')
  );
}

function renderSections(
  changes: ChangelogChange[],
  level: '##' | '###',
  renderChange: (change: ChangelogChange) => string,
) {
  const groups = groupBy([...changes].sort(compareChanges), createRouter(changes));

  const components = [...groups.keys()]
    .filter((heading) => heading !== GENERAL_CHANGES)
    .sort(COLLATOR.compare);

  return [GENERAL_CHANGES, ...components].map((heading) =>
    section(`${level} ${heading}`, bulletList((groups.get(heading) ?? []).map(renderChange))),
  );
}

function renderText({ isBreakingChange, title }: ChangelogChange) {
  return joinWords(isBreakingChange && BREAKING_CHANGE, parseTitle(title).text);
}

function renderEntry(change: ChangelogChange) {
  const author = formatAuthor(change.author);

  return joinWords(renderText(change), `(${formatReference(change)})`, author && `by ${author}`);
}

const MDX_ESCAPES = new Map([
  ['<', '&lt;'],
  ['{', '\\{'],
  ['}', '\\}'],
]);
const BACKSLASH_ESCAPE = /^\\[!-/:-@[-`{-~]/;
const BACKTICKS = /^`+/;

/** The index of the next run of exactly `length` backticks from `start`, or -1. */
function findClosingRun(text: string, start: number, length: number) {
  for (let index = start; index < text.length;) {
    const run = text.slice(index).match(BACKTICKS)?.[0].length ?? 0;

    if (run === length) {
      return index;
    }

    index += Math.max(run, 1);
  }

  return -1;
}

/**
 * Text that MDX doesn't read as JSX or expressions, like `React <=18` in #3257. Code spans and
 * backslash escapes are kept as they are, following CommonMark: a code span closes on a run of as
 * many backticks as opened it, and an escaped backtick opens none.
 */
function escapeMdx(text: string) {
  let escaped = '';
  let index = 0;

  while (index < text.length) {
    const backslashEscape = text.slice(index).match(BACKSLASH_ESCAPE)?.[0];
    const opening = text.slice(index).match(BACKTICKS)?.[0];

    if (backslashEscape) {
      escaped += backslashEscape;
      index += backslashEscape.length;
    } else if (opening) {
      const closing = findClosingRun(text, index + opening.length, opening.length);
      const end = closing === -1 ? index + opening.length : closing + opening.length;

      escaped += text.slice(index, end);
      index = end;
    } else {
      escaped += MDX_ESCAPES.get(text[index]) ?? text[index];
      index += 1;
    }
  }

  return escaped;
}

function renderDocsEntry(change: ChangelogChange) {
  return joinWords(escapeMdx(renderText(change)), `([${formatReference(change)}](${change.url}))`);
}

function getCreditedChanges({ changes }: ChangelogData) {
  return changes.filter(({ labels }) => !labels.some((label) => EXCLUDED_LABELS.has(label)));
}

/**
 * The changes a revert in the same release undoes, and the revert. Newest first, so that a revert
 * that a later one undid doesn't hide the change it reverted: that change is in the release.
 */
function getReverted(changes: ChangelogChange[]) {
  const numbers = new Set(changes.map(({ pullRequest }) => pullRequest?.number));
  const reverted = new Set<number>();

  for (const { pullRequest } of [...changes].reverse()) {
    const target = Number(pullRequest?.body?.match(REVERT)?.[1]);

    if (!pullRequest || reverted.has(pullRequest.number) || !numbers.has(target)) {
      continue;
    }

    reverted.add(target);
    reverted.add(pullRequest.number);
  }

  return reverted;
}

/**
 * The credited changes without tests and reverts, and without excluded prefixes unless labeled
 * with a component or all of them.
 */
function getListedChanges(data: ChangelogData) {
  const reverted = getReverted(data.changes);

  return getCreditedChanges(data).filter(({ labels, title, pullRequest }) => {
    if ((pullRequest && reverted.has(pullRequest.number)) || TEST.test(parseTitle(title).text)) {
      return false;
    }

    // A label says the change is for users, whatever the prefix: #5000 is `[utils]`.
    if (labels.includes(ALL_COMPONENTS_LABEL) || getComponents(labels).length > 0) {
      return true;
    }

    return !parseTitle(title).prefixes.some((prefix) => matchPrefix(prefix, EXCLUDED_PREFIXES));
  });
}

function renderContributors(data: ChangelogData) {
  const { all } = creditAuthors(getCreditedChanges(data), {
    exclude: Array.from(EXCLUDED_CONTRIBUTORS),
  });

  if (all.length === 0) {
    return '';
  }

  const intro =
    all.length === 1
      ? 'Contributor of this release'
      : 'All contributors of this release in alphabetical order';

  return `${intro}: ${all.map(formatAuthor).join(', ')}`;
}

export function renderChangelog(data: ChangelogData) {
  return joinBlocks(
    `## v${data.version}`,
    formatSubHeader(data),
    renderSections(getListedChanges(data), '###', renderEntry),
    renderContributors(data),
  );
}

/** The page of a release in the docs. */
export function renderDocsPage(data: ChangelogData) {
  const date = formatDate(data.date);

  return joinBlocks(
    `# v${data.version}`,
    `<Subtitle>${date}</Subtitle>\n<Meta name="description" content="v${data.version} release notes. ${date}." />`,
    renderSections(getListedChanges(data), '##', renderDocsEntry),
  );
}
