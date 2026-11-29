import { readFileSync } from 'node:fs';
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

/** Subpaths of `@base-ui/react` that aren't parts. */
const NON_PART_EXPORTS = new Set(['types']);

/**
 * The parts that `@base-ui/react` exports as a subpath, like `./radio-group`, whether or not the
 * release has a label for them.
 */
const PUBLIC_PARTS = Object.keys(
  JSON.parse(readFileSync(new URL('../packages/react/package.json', import.meta.url), 'utf8'))
    .exports,
).flatMap((subpath) => {
  const part = subpath.match(/^\.\/([^/]+)$/)?.[1];

  return part && !NON_PART_EXPORTS.has(part) ? part.replaceAll('-', ' ') : [];
});

if (PUBLIC_PARTS.length === 0) {
  throw new Error('Found no subpath exports in packages/react/package.json to route changes with.');
}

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
  const labeled = new Set(changes.flatMap(({ labels }) => getComponents(labels)));
  const known = [...labeled, ...PUBLIC_PARTS];

  return ({ labels, title }: ChangelogChange) => {
    const isForAllComponents = labels.includes(ALL_COMPONENTS_LABEL);
    const ownLabels = isForAllComponents ? [] : getComponents(labels);
    // A change to all components still goes to the component its prefix names, but only to a
    // section the release already has for it.
    const candidates = isForAllComponents ? labeled : known;

    const components =
      ownLabels.length > 0
        ? ownLabels
        : parseTitle(title).prefixes.flatMap(
            (prefix) => matchPrefix(getPart(prefix), candidates) ?? [],
          );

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

const CODE_SPAN = /(`+)[\s\S]*?\1/g;
const MDX_ESCAPES = new Map([
  ['<', '&lt;'],
  ['{', '\\{'],
  ['}', '\\}'],
]);

/** Text that MDX doesn't read as JSX or expressions, like `React <=18` in #3257. */
function escapeMdx(text: string) {
  const escape = (plain: string) =>
    plain.replace(/[<{}]/g, (char) => MDX_ESCAPES.get(char) ?? char);
  let escaped = '';
  let end = 0;

  for (const match of text.matchAll(CODE_SPAN)) {
    escaped += escape(text.slice(end, match.index)) + match[0];
    end = match.index + match[0].length;
  }

  return escaped + escape(text.slice(end));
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
