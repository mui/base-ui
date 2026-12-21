import { describe, expect, it } from 'vitest';
import { NO_PREVIEWS, typePreviewReducer } from './typePreviewReducer';
import type { TypePreview, TypePreviewAction } from './typePreviewReducer';

const link = { id: 'link' } as HTMLAnchorElement;
const otherLink = { id: 'other' } as HTMLAnchorElement;
const nestedLink = { id: 'nested' } as HTMLAnchorElement;

const hovered: TypePreview = { status: 'hovered', slug: 'a', anchor: link, openedAt: 1000 };
const pinned: TypePreview = { ...hovered, status: 'pinned' };
const nestedHovered: TypePreview = {
  status: 'hovered',
  slug: 'c',
  anchor: nestedLink,
  openedAt: 2000,
};
const nestedPinned: TypePreview = { ...nestedHovered, status: 'pinned' };

const hoverOther: TypePreviewAction = {
  type: 'hover',
  depth: 0,
  slug: 'b',
  anchor: otherLink,
  time: 1200,
};
const hoverNested: TypePreviewAction = {
  type: 'hover',
  depth: 1,
  slug: 'c',
  anchor: nestedLink,
  time: 2000,
};
const press: TypePreviewAction = { type: 'press', depth: 0, slug: 'a', anchor: link, time: 1200 };
const latePress: TypePreviewAction = { ...press, time: 1500 };
const pressOther: TypePreviewAction = { ...hoverOther, type: 'press' };
const pressNested: TypePreviewAction = { ...hoverNested, type: 'press' };

const hoveredOther = { status: 'hovered', slug: 'b', anchor: otherLink, openedAt: 1200 };
const pinnedOther = { ...hoveredOther, status: 'pinned' };

describe('typePreviewReducer', () => {
  it.each([
    {
      name: 'hovering a link opens a preview',
      from: NO_PREVIEWS,
      action: hoverOther,
      to: [hoveredOther],
    },
    {
      name: 'pressing a link opens a pinned preview',
      from: NO_PREVIEWS,
      action: press,
      to: [{ ...pinned, openedAt: 1200 }],
    },
    {
      name: 'hovering another link replaces a hovered preview',
      from: [hovered],
      action: hoverOther,
      to: [hoveredOther],
    },
    {
      name: 'pressing right after hovering pins the preview',
      from: [hovered],
      action: press,
      to: [pinned],
    },
    {
      name: 'pressing long after hovering closes the preview',
      from: [hovered],
      action: latePress,
      to: [],
    },
    { name: 'pressing a pinned link closes its preview', from: [pinned], action: press, to: [] },
    {
      name: 'pressing another link replaces a pinned preview',
      from: [pinned],
      action: pressOther,
      to: [pinnedOther],
    },
    {
      name: 'hovering a link in a preview opens a nested preview',
      from: [pinned],
      action: hoverNested,
      to: [pinned, nestedHovered],
    },
    {
      name: 'pressing a link in a preview pins a nested preview',
      from: [hovered],
      action: pressNested,
      to: [hovered, nestedPinned],
    },
    {
      name: 'pressing an outer link closes the nested previews',
      from: [pinned, nestedPinned],
      action: pressOther,
      to: [pinnedOther],
    },
    {
      name: 'leaving closes hovered previews',
      from: [hovered, nestedHovered],
      action: { type: 'leave', depth: 0 },
      to: [],
    },
    {
      name: 'leaving a nested preview for its parent closes it',
      from: [hovered, nestedHovered],
      action: { type: 'leave', depth: 1 },
      to: [hovered],
    },
    {
      name: 'leaving keeps the previews a pinned one was opened from',
      from: [hovered, nestedPinned],
      action: { type: 'leave', depth: 0 },
      to: [hovered, nestedPinned],
    },
    {
      name: 'leaving closes hovered previews opened from a pinned one',
      from: [pinned, nestedHovered],
      action: { type: 'leave', depth: 0 },
      to: [pinned],
    },
    {
      name: 'closing a nested preview keeps its parent',
      from: [pinned, nestedPinned],
      action: { type: 'close', depth: 1 },
      to: [pinned],
    },
    {
      name: 'closing a preview closes the nested ones',
      from: [pinned, nestedPinned],
      action: { type: 'close', depth: 0 },
      to: [],
    },
  ] as const)('$name', ({ from, action, to }) => {
    expect(typePreviewReducer(from, action)).toEqual(to);
  });

  it.each([
    { name: 'hovering another link while pinned', from: [pinned], action: hoverOther },
    {
      name: 'hovering a link of a preview that is not open',
      from: NO_PREVIEWS,
      action: hoverNested,
    },
    {
      name: 'pressing a link of a preview that is not open',
      from: NO_PREVIEWS,
      action: pressNested,
    },
    {
      name: 'leaving pinned previews',
      from: [pinned, nestedPinned],
      action: { type: 'leave', depth: 0 },
    },
    {
      name: 'leaving while the pointer is in the innermost preview',
      from: [hovered, nestedHovered],
      action: { type: 'leave', depth: 2 },
    },
    {
      name: 'closing a preview that is not open',
      from: [pinned],
      action: { type: 'close', depth: 1 },
    },
  ] as const)('ignores $name', ({ from, action }) => {
    expect(typePreviewReducer(from, action)).toBe(from);
  });
});
