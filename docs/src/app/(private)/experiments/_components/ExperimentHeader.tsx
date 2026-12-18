import clsx from 'clsx';
import classes from './ExperimentHeader.module.css';

interface ExperimentHeaderProps {
  title: React.ReactNode;
  children?: React.ReactNode;
  align?: 'start' | 'center';
}

export function ExperimentHeader({ title, children, align = 'center' }: ExperimentHeaderProps) {
  return (
    <header className={clsx(classes.root, classes[align])}>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
