/**
 * The same twelve tracks in three shapes an application might have them in.
 */

/** A track on its own, as in a list without groups. */
export interface Track {
  id: string;
  title: string;
  explicit: boolean;
}

/** A row that refers to its group by ID, as rows from a database do. */
export interface TrackWithAlbum extends Track {
  albumId: string;
}

/** The group such a row refers to, which comes from a table of its own. */
export interface Album {
  id: string;
  title: string;
}

/** A group that holds its items. */
export interface AlbumWithTracks {
  id: string;
  title: string;
  tracks: Track[];
}

export const nestedAlbums: AlbumWithTracks[] = [
  {
    id: 'album-1',
    title: 'Low Tide',
    tracks: [
      { id: 'track-1', title: 'Harbour Lights', explicit: false },
      { id: 'track-2', title: 'Salt and Rust', explicit: true },
      { id: 'track-3', title: 'Undertow', explicit: false },
      { id: 'track-4', title: 'Driftwood', explicit: false },
    ],
  },
  {
    id: 'album-2',
    title: 'Night Bus',
    tracks: [
      { id: 'track-5', title: 'Last Stop', explicit: false },
      { id: 'track-6', title: 'Window Seat', explicit: false },
      { id: 'track-7', title: 'Fare Dodger', explicit: true },
      { id: 'track-8', title: 'Depot', explicit: false },
    ],
  },
  {
    id: 'album-3',
    title: 'Paper Maps',
    tracks: [
      { id: 'track-9', title: 'Legend', explicit: false },
      { id: 'track-10', title: 'Scale', explicit: false },
      { id: 'track-11', title: 'Fold Lines', explicit: false },
      { id: 'track-12', title: 'Off the Edge', explicit: true },
    ],
  },
];

export const trackRows: TrackWithAlbum[] = nestedAlbums.flatMap((album) =>
  album.tracks.map((track) => ({ ...track, albumId: album.id })),
);

export const albumRows: Album[] = nestedAlbums.map((album) => ({
  id: album.id,
  title: album.title,
}));

export const flatTracks: Track[] = nestedAlbums.flatMap((album) => album.tracks);
