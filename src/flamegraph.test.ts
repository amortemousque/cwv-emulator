/**
 * flamechart Unit Tests
 */

import { describe, it, expect } from 'vitest';
import {
  getTimeRange,
  getMaxDepth,
  truncateText,
  buildTooltip,
  type Frame,
} from './flamechart';

// =============================================================================
// Test Data
// =============================================================================

const simpleFrames: Frame[] = [
  { label: 'frameA', depth: 0, start: 0, end: 100, color: '#22c55e' },
  { label: 'frameB', depth: 0, start: 150, end: 250, color: '#3b82f6' },
];

const stackedFrames: Frame[] = [
  { label: 'main', depth: 0, start: 0, end: 300, color: '#fbbf24' },
  { label: 'handler', depth: 1, start: 10, end: 290, color: '#f59e0b' },
  { label: 'render', depth: 2, start: 50, end: 200, color: '#d97706' },
];

const framesWithPhases: Frame[] = [
  {
    label: 'pointerdown',
    depth: 0,
    metadata: { duration: 100 },
    phases: [
      { start: 0, end: 10, color: '#ef4444', label: 'Input Delay' },
      { start: 10, end: 50, color: '#22c55e', label: 'Processing' },
      { start: 50, end: 100, color: '#eab308', label: 'Presentation' },
    ],
  },
];

const mixedFrames: Frame[] = [
  {
    label: 'click',
    depth: 0,
    phases: [
      { start: 0, end: 20, color: '#ef4444' },
      { start: 20, end: 100, color: '#22c55e' },
    ],
  },
  { label: 'loaf', depth: 1, start: 0, end: 100, color: '#a855f7' },
  { label: 'onClick', depth: 2, start: 20, end: 90, color: '#fbbf24' },
  { label: 'render', depth: 3, start: 30, end: 70, color: '#f59e0b' },
];

// =============================================================================
// Utility Tests
// =============================================================================

describe('getTimeRange', () => {
  it('returns default for empty array', () => {
    expect(getTimeRange([])).toEqual({ min: 0, max: 100 });
  });

  it('calculates range from simple frames', () => {
    expect(getTimeRange(simpleFrames)).toEqual({ min: 0, max: 250 });
  });

  it('calculates range from frames with phases', () => {
    expect(getTimeRange(framesWithPhases)).toEqual({ min: 0, max: 100 });
  });

  it('handles mixed frames', () => {
    expect(getTimeRange(mixedFrames)).toEqual({ min: 0, max: 100 });
  });
});

describe('getMaxDepth', () => {
  it('returns 0 for empty array', () => {
    expect(getMaxDepth([])).toBe(0);
  });

  it('returns max depth from frames', () => {
    expect(getMaxDepth(simpleFrames)).toBe(0);
    expect(getMaxDepth(stackedFrames)).toBe(2);
    expect(getMaxDepth(mixedFrames)).toBe(3);
  });
});

describe('truncateText', () => {
  it('returns original text if it fits', () => {
    expect(truncateText('hello', 100)).toBe('hello');
  });

  it('truncates with ellipsis', () => {
    const result = truncateText('hello world test', 50, 7);
    expect(result).toContain('…');
    expect(result.length).toBeLessThan('hello world test'.length);
  });

  it('returns empty string if too narrow', () => {
    expect(truncateText('hello', 10, 7)).toBe('');
  });
});

describe('buildTooltip', () => {
  it('builds tooltip with label and depth', () => {
    const frame: Frame = { label: 'test', depth: 1, start: 0, end: 100, color: '#fff' };
    const html = buildTooltip(frame);
    expect(html).toContain('test');
    expect(html).toContain('Depth: 1');
  });

  it('includes metadata', () => {
    const frame: Frame = {
      label: 'func',
      depth: 0,
      start: 0,
      end: 50,
      color: '#fff',
      metadata: { file: 'app.js', line: 42 },
    };
    const html = buildTooltip(frame);
    expect(html).toContain('file');
    expect(html).toContain('app.js');
    expect(html).toContain('line');
    expect(html).toContain('42');
  });
});

// =============================================================================
// Data Model Tests
// =============================================================================

describe('Frame data model', () => {
  it('supports frames with phases (Event Timing)', () => {
    const frame: Frame = {
      label: 'click',
      depth: 0,
      phases: [
        { start: 0, end: 10, color: '#ef4444', label: 'ID' },
        { start: 10, end: 50, color: '#22c55e', label: 'PT' },
      ],
    };
    
    expect(frame.phases).toHaveLength(2);
    expect(frame.phases![0].label).toBe('ID');
  });

  it('supports simple frames (Profiler, LoAF)', () => {
    const frame: Frame = {
      label: 'Long Frame',
      depth: 1,
      start: 0,
      end: 300,
      color: '#a855f7',
      metadata: { duration: 300 },
    };
    
    expect(frame.start).toBe(0);
    expect(frame.end).toBe(300);
    expect(frame.metadata?.duration).toBe(300);
  });

  it('allows mixed frames in single array', () => {
    const frames: Frame[] = [
      { label: 'event', depth: 0, phases: [{ start: 0, end: 100, color: '#f00' }] },
      { label: 'loaf', depth: 1, start: 0, end: 100, color: '#0f0' },
    ];
    
    expect(frames[0].phases).toBeDefined();
    expect(frames[1].start).toBeDefined();
  });
});

// =============================================================================
// Integration Tests
// =============================================================================

describe('Integration: Complete Timeline Data', () => {
  it('creates unified timeline with all event types', () => {
    const completeTimeline: Frame[] = [
      // Events at depth 0 with phases
      {
        label: 'pointerdown',
        depth: 0,
        phases: [
          { start: 0, end: 10, color: '#ef4444', label: 'ID' },
          { start: 10, end: 50, color: '#22c55e', label: 'PT' },
          { start: 50, end: 100, color: '#eab308', label: 'PD' },
        ],
      },
      {
        label: 'click',
        depth: 0,
        phases: [
          { start: 150, end: 160, color: '#ef4444', label: 'ID' },
          { start: 160, end: 250, color: '#22c55e', label: 'PT' },
          { start: 250, end: 300, color: '#eab308', label: 'PD' },
        ],
      },
      // LoAF at depth 1
      { label: 'Long Frame', depth: 1, start: 0, end: 300, color: '#a855f7' },
      // Profiler frames at depth 2+
      { label: 'onClick', depth: 2, start: 150, end: 300, color: '#fbbf24' },
      { label: 'render', depth: 3, start: 160, end: 250, color: '#f59e0b' },
      { label: 'compute', depth: 4, start: 170, end: 220, color: '#d97706' },
    ];

    expect(completeTimeline).toHaveLength(6);
    expect(getMaxDepth(completeTimeline)).toBe(4);
    expect(getTimeRange(completeTimeline)).toEqual({ min: 0, max: 300 });
    
    // Verify events have phases
    const events = completeTimeline.filter(f => f.phases);
    expect(events).toHaveLength(2);
    
    // Verify profiler/loaf frames are simple
    const simpleFrames = completeTimeline.filter(f => f.start !== undefined);
    expect(simpleFrames).toHaveLength(4);
  });

  it('handles overlapping frames at different depths', () => {
    const frames: Frame[] = [
      { label: 'main', depth: 0, start: 0, end: 100, color: '#000' },
      { label: 'child1', depth: 1, start: 10, end: 50, color: '#111' },
      { label: 'child2', depth: 1, start: 60, end: 90, color: '#222' },
      { label: 'grandchild', depth: 2, start: 20, end: 40, color: '#333' },
    ];
    
    expect(getMaxDepth(frames)).toBe(2);
    
    // Verify frames at same depth don't overlap
    const depth1Frames = frames.filter(f => f.depth === 1);
    expect(depth1Frames[0].end).toBeLessThan(depth1Frames[1].start!);
  });
});
