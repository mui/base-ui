/** The same 3,000 tracks for every example, flat and grouped by album. */

export interface Track {
  id: number;
  title: string;
  artist: string;
  album: string;
  duration: string;
  unavailable: boolean;
}

/** The virtualizer takes any object with an `items` array for a group. */
export interface Album {
  title: string;
  artist: string;
  items: Track[];
}

const adjectives = [
  ...['Amber', 'Bright', 'Broken', 'Distant', 'Electric', 'Empty', 'Endless', 'Faded', 'Frozen'],
  ...['Golden', 'Hidden', 'Hollow', 'Last', 'Lonely', 'Paper', 'Quiet', 'Restless', 'Silver'],
  ...['Slow', 'Velvet'],
];

const nouns = [
  ...['Avenue', 'Bridges', 'Coast', 'Echoes', 'Fields', 'Fire', 'Garden', 'Harbour', 'Horizon'],
  ...['Letters', 'Lights', 'Machine', 'Mirrors', 'Morning', 'Ocean', 'Rain', 'River', 'Signals'],
  ...['Summer', 'Trains', 'Winter'],
];

// The long ones wrap onto a second line, so the items differ in height.
const versions = [
  ...['', ' (Live)', ' (Acoustic)', ' (Demo)', ' (Remastered)', ' (Instrumental)', ' (Radio Edit)'],
  ' (Extended Version from the Anniversary Edition)',
];

const artists = ['Low Tide', 'Night Bus', 'Paper Maps', 'The Understudies', 'Marble Arcade'];

const albumCount = 100;
const tracksPerAlbum = 30;

export const albums: Album[] = Array.from({ length: albumCount }, (_, albumIndex) => {
  const title = `Volume ${albumIndex + 1}`;
  const artist = artists[albumIndex % artists.length];

  return {
    title,
    artist,
    items: Array.from({ length: tracksPerAlbum }, (__, trackIndex) => {
      const index = albumIndex * tracksPerAlbum + trackIndex;
      const adjective = adjectives[index % adjectives.length];
      const noun = nouns[index % nouns.length];
      const combinationCount = adjectives.length * nouns.length;
      const version = versions[(index + Math.floor(index / combinationCount)) % versions.length];

      return {
        id: index + 1,
        title: `${adjective} ${noun}${version}`,
        artist,
        album: title,
        duration: `${2 + (index % 4)}:${String((index * 17) % 60).padStart(2, '0')}`,
        unavailable: index % 10 === 9,
      };
    }),
  };
});

export const tracks: Track[] = albums.flatMap((album) => album.items);

/** Stands in for a request to a server that returns one page of the tracks. */
export async function fetchTracks(offset: number, limit: number): Promise<Track[]> {
  await new Promise((resolve) => {
    setTimeout(resolve, 1000);
  });
  return tracks.slice(offset, offset + limit);
}
