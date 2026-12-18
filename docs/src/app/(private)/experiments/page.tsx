import { ExperimentsList } from './_components/ExperimentsList';
import classes from './_components/ExperimentRoot.module.css';

export default function Experiments() {
  return (
    <main className={classes.landing}>
      <h1>Base UI experiments</h1>
      <ExperimentsList className={classes.directory} />
    </main>
  );
}
