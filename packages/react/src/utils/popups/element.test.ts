import { describe, expect, it } from 'vitest';
import { isEventTargetWithin, isInteractiveElement } from './element';

describe('isEventTargetWithin', () => {
  it('treats a shadow-contained target as within when the event lacks composedPath', () => {
    const parent = document.createElement('div');
    const host = document.createElement('span');
    parent.appendChild(host);
    const inner = document.createElement('button');
    host.attachShadow({ mode: 'open' }).appendChild(inner);

    expect(parent.contains(inner)).toBe(false);

    const eventWithoutComposedPath = { target: inner } as unknown as Event;
    expect(isEventTargetWithin(eventWithoutComposedPath, parent)).toBe(true);
  });

  it('returns false for an outside target when the event lacks composedPath', () => {
    const parent = document.createElement('div');
    const outside = document.createElement('button');

    const eventWithoutComposedPath = { target: outside } as unknown as Event;
    expect(isEventTargetWithin(eventWithoutComposedPath, parent)).toBe(false);
  });

  it('returns true for a light-DOM child when the event lacks composedPath', () => {
    const parent = document.createElement('div');
    const child = document.createElement('button');
    parent.appendChild(child);

    const eventWithoutComposedPath = { target: child } as unknown as Event;
    expect(isEventTargetWithin(eventWithoutComposedPath, parent)).toBe(true);
  });
});

describe('isInteractiveElement', () => {
  it('detects interactive elements and their descendants without a boundary', () => {
    const button = document.createElement('button');
    const span = document.createElement('span');
    button.appendChild(span);

    expect(isInteractiveElement(button)).toBe(true);
    expect(isInteractiveElement(span)).toBe(true);
    expect(isInteractiveElement(document.createElement('div'))).toBe(false);
  });

  it('ignores interactive ancestors outside the boundary', () => {
    const outer = document.createElement('div');
    outer.tabIndex = 0;
    const boundary = document.createElement('div');
    const nonInteractiveChild = document.createElement('span');
    const innerButton = document.createElement('button');
    const innerButtonIcon = document.createElement('span');

    innerButton.appendChild(innerButtonIcon);
    boundary.append(nonInteractiveChild, innerButton);
    outer.appendChild(boundary);

    expect(isInteractiveElement(nonInteractiveChild)).toBe(true);
    expect(isInteractiveElement(nonInteractiveChild, boundary)).toBe(false);
    expect(isInteractiveElement(innerButton, boundary)).toBe(true);
    expect(isInteractiveElement(innerButtonIcon, boundary)).toBe(true);
    expect(isInteractiveElement(outer, boundary)).toBe(false);
  });

  it('ignores an interactive boundary itself', () => {
    const boundary = document.createElement('div');
    boundary.tabIndex = 0;
    const nonInteractiveChild = document.createElement('span');
    boundary.appendChild(nonInteractiveChild);

    expect(isInteractiveElement(nonInteractiveChild)).toBe(true);
    expect(isInteractiveElement(nonInteractiveChild, boundary)).toBe(false);
    expect(isInteractiveElement(boundary, boundary)).toBe(false);
  });
});
