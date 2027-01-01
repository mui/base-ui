'use client';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { albums, tracks } from './data';
import type { Album, Track } from './data';
import classes from './examples.module.css';

export function GroupedTable() {
  return (
    // Focusable, so that the rows can be scrolled from the keyboard.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div role="region" aria-label="Album table" tabIndex={0} className={classes.TableScroller}>
      <table aria-rowcount={tracks.length + albums.length + 1} className={classes.Table}>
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
        <Virtualizer
          layout="table"
          items={albums}
          getItemKey={(track: Track) => track.id}
          getGroupKey={(album: Album) => album.title}
          renderGroupHeader={(album: Album, albumIndex, rowProps, rowIndex) => (
            <tr {...rowProps} aria-rowindex={rowIndex + 2}>
              <th scope="rowgroup" colSpan={3} className={classes.GroupCell}>
                {album.title}
              </th>
            </tr>
          )}
        >
          {(track, index, rowProps, rowIndex) => (
            <tr {...rowProps} aria-rowindex={rowIndex + 2}>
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
