/**
 * flamechart - Single unified visualization for timeline and stack data
 * All frames positioned by time (X) and depth (Y)
 */

import * as d3 from 'd3';
import { ExperimentName, INPStatus } from './types';
import { showTooltip, hideTooltip, buildTooltip } from './tooltip';


// =============================================================================
// Data Model
// =============================================================================



export interface Phase {
  start: number;
  end: number;
  color: string;
  label?: string;
}

export interface Frame {
  label: string;
  depth: number;  // Vertical position (0 = top)
  metadata?: Record<string, unknown>;
  
  // Timeline mode: frame with phases (Event Timing)
  phases?: Phase[];
  
  // flamechart mode: single bar (Profiler, LoAF)
  start?: number;
  end?: number;
  color?: string;
}

export interface FrameGroup {
  name: string;       // Row name (e.g., "Events", "LoAF", "Profiler")
  frames: Frame[];
}

export interface FlameOptions {
  width?: number;
  margin?: { top: number; right: number; bottom: number; left: number };
  frameHeight?: number;
  minWidth?: number;
  timeUnit?: string;
  onFrameClick?: (frame: Frame) => void;
  onFrameHover?: (frame: Frame | null, event?: MouseEvent) => void;
}

// =============================================================================
// Defaults
// =============================================================================

const DEFAULTS: Required<Omit<FlameOptions, 'onFrameClick' | 'onFrameHover'>> & 
  Pick<FlameOptions, 'onFrameClick' | 'onFrameHover'> = {
  width: 800,
  margin: { top: 10, right: 20, bottom: 30, left: 20 },
  frameHeight: 24,
  minWidth: 2,
  timeUnit: 'ms',
  onFrameClick: undefined,
  onFrameHover: undefined,
};

// =============================================================================
// Utilities
// =============================================================================

export function getTimeRange(frames: Frame[]): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;

  for (const frame of frames) {
    if (frame.phases) {
      for (const phase of frame.phases) {
        min = Math.min(min, phase.start);
        max = Math.max(max, phase.end);
      }
    } else if (frame.start !== undefined && frame.end !== undefined) {
      min = Math.min(min, frame.start);
      max = Math.max(max, frame.end);
    }
  }

  return min === Infinity ? { min: 0, max: 100 } : { min, max };
}

export function getMaxDepth(frames: Frame[]): number {
  return Math.max(...frames.map(f => f.depth), 0);
}

export function truncateText(text: string, maxWidth: number, charWidth = 7): string {
  const maxChars = Math.floor(maxWidth / charWidth);
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return '';
  return text.slice(0, maxChars - 1) + '…';
}


// =============================================================================
// Main Drawing Function
// =============================================================================


/**
 * Update the INP display with the calculated value and status.
 */
export function updateINPDisplay(experiment: ExperimentName, inp: number, status: INPStatus): void {
  const displayEl = document.getElementById(`inp-${experiment}`);
  if (displayEl) {
    displayEl.textContent = `${inp.toFixed(0)}ms`;
    displayEl.className = `inp-value ${status.className}`;
  }
  
  const statusEl = document.getElementById(`status-${experiment}`);
  if (statusEl) {
    statusEl.textContent = status.status;
    statusEl.className = `inp-status ${status.className}`;
  }
}

// Store toggle state per container
const containerStates = new WeakMap<HTMLElement, Map<string, boolean>>();

export function drawflamechart(
container: HTMLElement, groups: { expanded: FrameGroup; collapsed: FrameGroup }[], experiment: ExperimentName
): void {

  // Initialize or retrieve state for this container
  if (!containerStates.has(container)) {
    containerStates.set(container, new Map());
  }
  const toggleState = containerStates.get(container)!;

  // Initialize state for new groups (default to expanded)
  for (const group of groups) {
    const groupBaseName = group.expanded.name.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (!toggleState.has(groupBaseName)) {
      toggleState.set(groupBaseName, true); // true = expanded
    }
  }

  // Read visibility state from HTML checkboxes
  const filtersContainer = document.getElementById(`filters-${experiment}`);
  const visibilityState = new Map<string, boolean>();
  
  if (filtersContainer) {
    const checkboxes = filtersContainer.querySelectorAll<HTMLInputElement>('.filter-input');
    checkboxes.forEach(checkbox => {
      const groupName = checkbox.getAttribute('data-group');
      if (groupName) {
        visibilityState.set(groupName, checkbox.checked);
      }
    });
  }

  // Select the appropriate version (expanded or collapsed) based on state
  // Filter out invisible groups and adjust depths to prevent overlapping
  const frameGroups: FrameGroup[] = [];
  let currentDepthOffset = 0;

  for (const group of groups) {
    const groupBaseName = group.expanded.name.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const isVisible = visibilityState.get(groupBaseName) ?? true;
    
    // Skip invisible groups
    if (!isVisible) continue;

    const isExpanded = toggleState.get(groupBaseName) ?? true;
    const selectedGroup = isExpanded ? group.expanded : group.collapsed;

    // Adjust frame depths to start after the previous group
    const adjustedFrames = selectedGroup.frames.map(frame => ({
      ...frame,
      depth: frame.depth + currentDepthOffset
    }));

    frameGroups.push({
      ...selectedGroup,
      frames: adjustedFrames
    });

    // Update offset for next group
    if (adjustedFrames.length > 0) {
      const maxDepthInGroup = Math.max(...adjustedFrames.map(f => f.depth));
      currentDepthOffset = maxDepthInGroup + 1;
    }
  }

  const frames = frameGroups.flatMap(group => group.frames);

  const options = {
    width: container.clientWidth,
    frameHeight: 28,
    margin: { top: 10, right: 20, bottom: 30, left: 60 },
    timeUnit: 'ms'
  }


  const opts = { ...DEFAULTS, ...options };
  
  if (frames.length === 0) {
    container.innerHTML = '';
    return;
  }

  const { margin, frameHeight, timeUnit, minWidth } = opts;
  const containerWidth = container.clientWidth || opts.width;
  const width = containerWidth - margin.left - margin.right;

  // Calculate scales
  const { min, max } = getTimeRange(frames);
  const xScale = d3.scaleLinear().domain([min, max]).range([0, width]);
  
  const maxDepth = getMaxDepth(frames);
  const totalHeight = (maxDepth + 1) * frameHeight + 10;

  // Select or create SVG with transition
  let svg = d3.select(container).select<SVGSVGElement>('svg.flamechart');
  const isNewSvg = svg.empty();
  
  if (isNewSvg) {
    container.innerHTML = '';
    svg = d3.select(container)
      .append('svg')
      .attr('width', containerWidth)
      .attr('height', totalHeight + margin.top + margin.bottom)
      .attr('class', 'flamechart');
  } else {
    // Smoothly transition height
    svg.transition()
      .duration(300)
      .ease(d3.easeCubicInOut)
      .attr('height', totalHeight + margin.top + margin.bottom);
  }

  // Add pattern definitions (only if new SVG)
  if (isNewSvg) {
    const defs = svg.append('defs');
    
    // Dashed line pattern for input delay
    const inputDelayPattern = defs.append('pattern')
      .attr('id', 'diagonalStripes')
      .attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 12)
      .attr('height', (frameHeight/ 2))
      .attr('patternContentUnits', 'userSpaceOnUse');
    
    inputDelayPattern.append('line')
      .attr('x1', 0)
      .attr('y1', (frameHeight - 3) / 2)
      .attr('x2', 12)
      .attr('y2', (frameHeight - 3) / 2)
      .attr('stroke', '#9c9c9c')
      .attr('stroke-width', 2)
      .attr('stroke-linecap', 'round')
      .attr('stroke-dasharray', '6,6');

    // Diagonal stripes pattern for presentation delay
    const presentationPattern = defs.append('pattern')
      .attr('id', 'presentationStripes')
      .attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 20)
      .attr('height', 20)
      .attr('patternTransform', 'rotate(45)');
    
    presentationPattern.append('rect')
      .attr('width', 10)
      .attr('height', 20)
      .attr('fill', '#faae2d');
    
    presentationPattern.append('rect')
      .attr('x', 10)
      .attr('width', 10)
      .attr('height', 20)
      .attr('fill', '#f7c46d');
  }

  // Select or create main group
  let g = svg.select<SVGGElement>('g.flamechart-main');
  if (g.empty()) {
    g = svg.append('g')
      .attr('class', 'flamechart-main')
      .attr('transform', `translate(${margin.left},${margin.top})`);
  } else {
    // Clear existing content for redraw
    g.selectAll('*').remove();
  }

  // Render grid
  renderGrid(g, xScale, totalHeight);

  // Render all frames
  for (const frame of frames) {
    if (frame.phases) {
      renderFrameWithPhases(g, frame, xScale, frameHeight, minWidth, opts);
    } else {
      renderFrameSimple(g, frame, xScale, frameHeight, minWidth, opts);
    }
  }

  // Render group labels with toggle functionality
  renderGroupLabels(g, frameGroups, frameHeight, toggleState, () => {
    drawflamechart(container, groups, experiment);
  });

  // Render axis
  g.append('g')
    .attr('class', 'flamechart-axis')
    .attr('transform', `translate(0,${totalHeight})`)
    .call(
      d3.axisBottom(xScale)
        .tickFormat(d => `${(d as number).toFixed(0)}${timeUnit}`)
        .ticks(10)
    )
    .selectAll('text')
    .attr('fill', '#9ca3af')
    .attr('font-size', '11px');

  // Style axis line and ticks
  g.selectAll('.flamechart-axis path, .flamechart-axis line')
    .attr('stroke', 'rgba(255,255,255,0.2)');
}

// =============================================================================
// Rendering Functions
// =============================================================================

function renderGrid(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  xScale: d3.ScaleLinear<number, number>,
  height: number
): void {
  g.append('g')
    .attr('class', 'flamechart-grid')
    .selectAll('line')
    .data(xScale.ticks(10))
    .join('line')
    .attr('x1', d => xScale(d))
    .attr('x2', d => xScale(d))
    .attr('y1', 0)
    .attr('y2', height)
    .attr('stroke', 'rgba(255,255,255,0.08)')
    .attr('stroke-dasharray', '2,2');
}

function renderGroupLabels(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  groups: FrameGroup[],
  frameHeight: number,
  toggleState: Map<string, boolean>,
  onToggle: () => void
): void {
  // Group by base name to avoid duplicates
  const uniqueGroups = new Map<string, FrameGroup>();
  for (const group of groups) {
    const cleanName = group.name.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (!uniqueGroups.has(cleanName)) {
      uniqueGroups.set(cleanName, group);
    }
  }

  for (const [cleanName, group] of uniqueGroups.entries()) {
    if (group.frames.length === 0) continue;

    // Calculate depth range for this group
    const depths = group.frames.map(f => f.depth);
    const minDepth = Math.min(...depths);
    const maxDepth = Math.max(...depths);

    // Calculate vertical center position
    const centerY = (minDepth + maxDepth) / 2 * frameHeight + frameHeight / 2;

    // Check if expanded
    const isExpanded = toggleState.get(cleanName) ?? true;

    // Create clickable group for label
    const labelGroup = g.append('g')
      .attr('cursor', 'pointer')
      .on('click', () => {
        toggleState.set(cleanName, !isExpanded);
        onToggle();
      });



    // Render label
    labelGroup.append('text')
      .attr('x', -10)
      .attr('y', centerY)
      .attr('text-anchor', 'end')
      .attr('dominant-baseline', 'middle')
      .attr('fill', '#9ca3af')
      .attr('font-size', '12px')
      .attr('font-weight', '600')
      .text(cleanName);
  }
}

function renderFrameWithPhases(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  frame: Frame,
  xScale: d3.ScaleLinear<number, number>,
  frameHeight: number,
  minWidth: number,
  options: Required<Omit<FlameOptions, 'onFrameClick' | 'onFrameHover'>> & 
    Pick<FlameOptions, 'onFrameClick' | 'onFrameHover'>
): void {
  const y = frame.depth * frameHeight;
  const barHeight = frameHeight - 3;

  // Render each phase
  for (const phase of frame.phases!) {
    const x = xScale(phase.start);
    const barWidth = Math.max(xScale(phase.end) - x, minWidth);

    if (barWidth <= 0) continue;

    // Use patterns for different phases
    let fillValue = phase.color;
    if (phase.label === 'PD') {
      fillValue = 'url(#presentationStripes)';
    } else if (phase.label === 'ID') {
      fillValue = 'url(#diagonalStripes)';
    }

    const rect = g.append('rect')
      .attr('x', x)
      .attr('y', y)
      .attr('width', barWidth)
      .attr('height', barHeight)
      .attr('fill', fillValue)
      .attr('rx', 2)
      .attr('class', 'flamechart-frame');

    attachInteractions(rect, frame, options);
  }

  // Frame label (inside the main phase - PT for events, Work for LoAF)
  if (frame.phases!.length > 0) {
    // Find the processing time phase (PT) for events or Work phase for LoAF
    const labelPhase = frame.phases!.find(p => p.label === 'PT' || p.label === 'Work');
    
    if (labelPhase) {
      const phaseX = xScale(labelPhase.start);
      const phaseWidth = xScale(labelPhase.end) - phaseX;

      if (phaseWidth > 30) {
        g.append('text')
          .attr('x', phaseX + phaseWidth / 2)
          .attr('y', y + barHeight / 2)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .attr('fill', '#fff')
          .attr('font-size', '11px')
          .attr('font-weight', '600')
          .attr('pointer-events', 'none')
          .text(truncateText(frame.label, phaseWidth - 10));
      }
    }
  }
}

function renderFrameSimple(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  frame: Frame,
  xScale: d3.ScaleLinear<number, number>,
  frameHeight: number,
  minWidth: number,
  options: Required<Omit<FlameOptions, 'onFrameClick' | 'onFrameHover'>> & 
    Pick<FlameOptions, 'onFrameClick' | 'onFrameHover'>
): void {
  const x = xScale(frame.start!);
  const barWidth = Math.max(xScale(frame.end!) - x, minWidth);
  const y = frame.depth * frameHeight;
  const barHeight = frameHeight - 3;

  if (barWidth <= 0) return;

  const rect = g.append('rect')
    .attr('x', x)
    .attr('y', y)
    .attr('width', barWidth)
    .attr('height', barHeight)
    .attr('fill', frame.color!)
    .attr('rx', 2)
    .attr('stroke', 'rgba(0,0,0,0.2)')
    .attr('stroke-width', 0.5)
    .attr('class', 'flamechart-frame');

  attachInteractions(rect, frame, options);

  // Frame label
  if (barWidth > 30) {
    g.append('text')
      .attr('x', x + barWidth / 2)
      .attr('y', y + barHeight / 2)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'middle')
      .attr('fill', frame.depth < 2 ? '#000' : '#fff')
      .attr('font-size', '10px')
      .attr('font-weight', '500')
      .attr('pointer-events', 'none')
      .text(truncateText(frame.label, barWidth - 8));
  }
}

function attachInteractions(
  rect: d3.Selection<SVGRectElement, unknown, null, undefined>,
  frame: Frame,
  options: Required<Omit<FlameOptions, 'onFrameClick' | 'onFrameHover'>> & 
    Pick<FlameOptions, 'onFrameClick' | 'onFrameHover'>
): void {
  const { onFrameClick, onFrameHover } = options;

  rect
    .attr('opacity', 0.9)
    .style('cursor', 'pointer')
    .on('mouseover', (event: MouseEvent) => {
      rect.attr('opacity', 1);
      if (onFrameHover) {
        onFrameHover(frame, event);
      } else {
        showTooltip(event, buildTooltip(frame));
      }
    })
    .on('mousemove', (event: MouseEvent) => {
      if (!onFrameHover) {
        showTooltip(event, buildTooltip(frame));
      }
    })
    .on('mouseout', () => {
      rect.attr('opacity', 0.9);
      if (onFrameHover) {
        onFrameHover(null);
      } else {
        hideTooltip();
      }
    })
    .on('click', () => {
      if (onFrameClick) onFrameClick(frame);
    });
}
