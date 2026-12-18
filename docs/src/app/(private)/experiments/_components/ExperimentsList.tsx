import Link from 'next/link';
import clsx from 'clsx';
import type { Experiment } from './experiments';
import { experiments } from './experiments';
import classes from './ExperimentsList.module.css';

const groups: Record<string, Experiment[]> = {};

for (const experiment of experiments) {
  groups[experiment.group] ??= [];
  groups[experiment.group].push(experiment);
}

for (const entries of Object.values(groups)) {
  entries.sort((a, b) => a.name.localeCompare(b.name));
}

export function ExperimentsList({ current, className }: { current?: string; className?: string }) {
  return (
    <nav aria-label="Experiments" className={clsx(classes.list, className)}>
      {Object.keys(groups)
        .sort()
        .map((group) => (
          <section key={group}>
            <h2>{group}</h2>
            <ul>
              {groups[group].map(({ path, name }) => (
                <li key={path}>
                  <Link
                    href={`/experiments/${path}`}
                    aria-current={path === current ? 'page' : undefined}
                  >
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </nav>
  );
}
