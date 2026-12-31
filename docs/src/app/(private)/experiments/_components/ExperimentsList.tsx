import Link from 'next/link';
import { groupBy } from 'es-toolkit';
import { getExperiments } from './experiments';
import classes from './ExperimentsList.module.css';

export function ExperimentsList({ current }: { current: string }) {
  const groups = groupBy(getExperiments(), (experiment) => experiment.group);

  return (
    <nav aria-label="Experiments" className={classes.list}>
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
                    prefetch={false}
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
