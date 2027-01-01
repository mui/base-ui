'use client';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { tracks } from './data';
import classes from './examples.module.css';

export function FlatTable() {
  return (
    // Focusable, so that the rows can be scrolled from the keyboard.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div role="region" aria-label="Track table" tabIndex={0} className={classes.TableScroller}>
      <table aria-rowcount={tracks.length + 1} className={classes.Table}>
        <thead>
          <tr aria-rowindex={1}>
            <th scope="col" className={classes.HeaderCell}>
              Title
            </th>
            <th scope="col" className={classes.HeaderCell}>
              Artist
            </th>
            <th scope="col" className={classes.HeaderCell}>
              Length
            </th>
          </tr>
        </thead>
        <Virtualizer layout="table" items={tracks} getItemKey={(track) => track.id} itemAria="none">
          {(track, index, rowProps) => (
            <tr {...rowProps} aria-rowindex={index + 2}>
              <td className={classes.Cell}>{track.title}</td>
              <td className={classes.Cell}>{track.artist}</td>
              <td className={classes.Cell}>{track.duration}</td>
            </tr>
          )}
        </Virtualizer>
      </table>
    </div>
  );
}
