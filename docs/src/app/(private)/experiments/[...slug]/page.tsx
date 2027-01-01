import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getExperiments } from '../_components/experiments';
import { Sidebar } from '../_components/Sidebar';
import { ExperimentRoot } from '../_components/ExperimentRoot';
import classes from '../_components/ExperimentRoot.module.css';
import { ExperimentSettingsProvider } from '../_components/SettingsPanel';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

interface Props {
  params: Promise<{
    slug: string[];
  }>;
}

function getExperiment(slug: string[]) {
  const path = slug.join('/');
  const experiment = getExperiments().find((entry) => entry.path === path);
  if (!experiment) {
    notFound();
  }
  return experiment;
}

export default async function Page(props: Props) {
  const { slug } = await props.params;

  const { path } = getExperiment(slug);

  const fullPath = resolve(currentDirectory, `../${path}.tsx`);
  const experimentModule = await import(`../${path}.tsx`);
  const Experiment = experimentModule.default;
  const settingsMetadata = experimentModule.settingsMetadata;
  const applySettingsAfterHydration = experimentModule.applySettingsAfterHydration;

  return (
    <ExperimentSettingsProvider
      pathname={`/experiments/${path}`}
      metadata={settingsMetadata}
      applySettingsAfterHydration={applySettingsAfterHydration}
    >
      <ExperimentRoot
        sidebar={
          <Sidebar
            current={path}
            experimentPath={fullPath}
            className={classes.sidebar}
            settingsMetadata={settingsMetadata}
          />
        }
      >
        <Experiment />
      </ExperimentRoot>
    </ExperimentSettingsProvider>
  );
}

export function generateStaticParams() {
  return getExperiments().map(({ path }) => ({ slug: path.split('/') }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { slug } = await props.params;
  const { group, name } = getExperiment(slug);

  return {
    title: `${group} / ${name} · Experiments`,
  };
}
