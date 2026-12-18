import classes from './ExperimentHeader.module.css';

export function ExperimentHeader({ title, children }: React.PropsWithChildren<{ title: string }>) {
  return (
    <header className={classes.root}>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
