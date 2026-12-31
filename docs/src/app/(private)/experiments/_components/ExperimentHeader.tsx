import classes from './ExperimentHeader.module.css';

interface ExperimentHeaderProps {
  title: string;
  children: React.ReactNode;
  align?: 'start' | 'center';
}

export function ExperimentHeader({ title, children, align = 'start' }: ExperimentHeaderProps) {
  return (
    <header className={classes.root} data-align={align}>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}
