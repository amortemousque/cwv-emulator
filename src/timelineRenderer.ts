import * as d3 from 'd3';
import type { TimelineData, TimelineResult, TimeSpan, ScriptSpan, INPStatus, ExperimentName } from './dataProcessor';

const ROW_HEIGHT = 50;
const BAR_PADDING = 10;
const SCRIPT_ROW_HEIGHT = 24;
const MARGIN = { top: 20, right: 20, bottom: 30, left: 100 };

let tooltip: HTMLDivElement | null = null;

function getTooltip(): HTMLDivElement {
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.className = 'timeline-tooltip';
    tooltip.style.cssText = `
      position: fixed;
      background: rgba(31, 41, 55, 0.6);
      backdrop-filter: blur(4px);
      color: white;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 12px;
      pointer-events: none;
      z-index: 1000;
      box-shadow: 0 4px 12px rgba(0,0,0,0.25);
      display: none;
    `;
    document.body.appendChild(tooltip);
  }
  return tooltip;
}

function showTooltip(event: MouseEvent, content: string): void {
  const tip = getTooltip();
  tip.innerHTML = content;
  tip.style.display = 'block';
  tip.style.left = `${event.clientX + 12}px`;
  tip.style.top = `${event.clientY - 10}px`;
}

function hideTooltip(): void {
  const tip = getTooltip();
  tip.style.display = 'none';
}

function buildEventTooltip(eventName: string, times: TimeSpan[]): string {
  const total = times.reduce((sum, t) => sum + (t.ending_time - t.starting_time), 0);
  const phases = times.map(t => {
    const duration = t.ending_time - t.starting_time;
    return `<div style="display:flex;align-items:center;gap:6px;margin:2px 0;">
      <span style="width:8px;height:8px;border-radius:2px;background:${t.color};"></span>
      <span style="flex:1;">${t.label}</span>
      <span style="font-weight:600;">${duration.toFixed(0)}ms</span>
    </div>`;
  }).join('');
  
  return `
    <div style="font-weight:600;margin-bottom:6px;border-bottom:1px solid #374151;padding-bottom:4px;">${eventName}</div>
    ${phases}
    <div style="margin-top:6px;padding-top:4px;border-top:1px solid #374151;display:flex;justify-content:space-between;">
      <span>Total</span>
      <span style="font-weight:600;">${total.toFixed(0)}ms</span>
    </div>
  `;
}

function buildScriptTooltip(script: ScriptSpan): string {
  const shortUrl = script.sourceURL ? script.sourceURL.split('/').pop()?.split('?')[0] || script.sourceURL : 'unknown';
  return `
    <div style="font-weight:600;margin-bottom:6px;border-bottom:1px solid #374151;padding-bottom:4px;">${script.functionName}</div>
    <div style="margin:2px 0;"><span style="opacity:0.7;">Invoker:</span> ${script.invoker || 'N/A'}</div>
    <div style="margin:2px 0;"><span style="opacity:0.7;">Source:</span> ${shortUrl}</div>
    <div style="margin-top:6px;padding-top:4px;border-top:1px solid #374151;display:flex;justify-content:space-between;">
      <span>Duration</span>
      <span style="font-weight:600;">${script.duration.toFixed(1)}ms</span>
    </div>
  `;
}

export function renderTimelines(container: HTMLElement, result: TimelineResult, _experiment: ExperimentName): void {
  if (!container) return;
  
  container.innerHTML = '';
  container.classList.add('has-data');
  
  const allTimes = result.merged.flatMap(row => row.times);
  if (allTimes.length === 0) return;
  
  // Calculate max time including scripts
  let maxTime = Math.max(...allTimes.map(t => t.ending_time), 100);
  if (result.scripts && result.scripts.length > 0) {
    maxTime = Math.max(maxTime, ...result.scripts.map(s => s.ending_time));
  }
  
  const containerWidth = container.clientWidth || 700;
  const width = containerWidth - MARGIN.left - MARGIN.right;
  const xScale = d3.scaleLinear().domain([0, maxTime]).range([0, width]);
  
  // Calculate script rows if present
  let scriptRows: number[] = [];
  let numScriptRows = 0;
  if (result.scripts && result.scripts.length > 0) {
    scriptRows = assignScriptRows(result.scripts, xScale);
    numScriptRows = Math.max(...scriptRows) + 1;
  }
  
  // Calculate total height including scripts
  const mergedHeight = result.merged.length * ROW_HEIGHT;
  const scriptsHeight = numScriptRows * SCRIPT_ROW_HEIGHT;
  const totalGridHeight = mergedHeight + scriptsHeight;
  
  const mergedSvg = d3.select(container)
    .append('svg')
    .attr('width', containerWidth)
    .attr('height', totalGridHeight + MARGIN.top + MARGIN.bottom);
  
  const mergedG = mergedSvg.append('g')
    .attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);
  
  // Render grid for entire height
  mergedG.append('g').attr('class', 'grid')
    .call(d3.axisBottom(xScale).tickSize(totalGridHeight).tickFormat(() => '').ticks(10));
  
  // Render timeline rows
  renderTimelineRows(mergedG, result.merged, xScale, true);
  
  // Render scripts below the timeline rows
  if (result.scripts && result.scripts.length > 0) {
    renderScriptsRow(mergedG, result.scripts, scriptRows, xScale, mergedHeight);
  }
  
  // Axis at the bottom
  mergedG.append('g')
    .attr('class', 'x-axis')
    .attr('transform', `translate(0,${totalGridHeight})`)
    .call(d3.axisBottom(xScale).tickFormat(d => `${(d as number).toFixed(0)}ms`).ticks(8));
  
  // Render expanded view toggle and content (only for eventTiming)
  if (result.expanded && result.expanded.length > 0) {
    const toggle = document.createElement('span');
    toggle.className = 'timeline-toggle';
    toggle.textContent = 'details ›';
    toggle.style.cssText = 'display: block; text-align: right; margin-top: -20px; padding-right: 4px; cursor: pointer; color: #6b7280; font-size: 11px; user-select: none;';
    toggle.onmouseenter = () => toggle.style.color = '#374151';
    toggle.onmouseleave = () => toggle.style.color = '#6b7280';
    container.appendChild(toggle);
    
    const expandedContainer = document.createElement('div');
    expandedContainer.className = 'timeline-expanded';
    expandedContainer.style.cssText = 'display: none; margin-top: 8px; padding-top: 8px; border-top: 1px solid #e5e7eb;';
    container.appendChild(expandedContainer);
    
    const expandedHeight = result.expanded.length * ROW_HEIGHT;
    const expandedSvg = d3.select(expandedContainer)
      .append('svg')
      .attr('width', containerWidth)
      .attr('height', expandedHeight + MARGIN.top + MARGIN.bottom);
    
    const expandedG = expandedSvg.append('g')
      .attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);
    
    expandedG.append('g').attr('class', 'grid')
      .call(d3.axisBottom(xScale).tickSize(expandedHeight).tickFormat(() => '').ticks(10));
    
    renderTimelineRows(expandedG, result.expanded, xScale, false);
    
    expandedG.append('g')
      .attr('class', 'x-axis')
      .attr('transform', `translate(0,${expandedHeight})`)
      .call(d3.axisBottom(xScale).tickFormat(d => `${(d as number).toFixed(0)}ms`).ticks(8));
    
    toggle.addEventListener('click', () => {
      const isHidden = expandedContainer.style.display === 'none';
      expandedContainer.style.display = isHidden ? 'block' : 'none';
      toggle.textContent = isHidden ? '‹ hide' : 'details ›';
    });
  }
}

function renderScriptsRow(g: d3.Selection<SVGGElement, unknown, null, undefined>, scripts: ScriptSpan[], rows: number[], xScale: d3.ScaleLinear<number, number>, yOffset: number): void {
  const numRows = Math.max(...rows) + 1;
  const totalHeight = numRows * SCRIPT_ROW_HEIGHT;
  
  // Label
  g.append('text')
    .attr('x', -10)
    .attr('y', yOffset + totalHeight / 2)
    .attr('text-anchor', 'end')
    .attr('dominant-baseline', 'middle')
    .attr('class', 'row-label')
    .text('Scripts');
  
  // Render each script bar
  scripts.forEach((script, i) => {
    const row = rows[i];
    const barX = xScale(script.starting_time);
    const barWidth = xScale(script.ending_time) - barX;
    const barY = yOffset + row * SCRIPT_ROW_HEIGHT + 2;
    const barHeight = SCRIPT_ROW_HEIGHT - 4;
    
    if (barWidth > 0) {
      g.append('rect')
        .attr('x', barX)
        .attr('y', barY)
        .attr('width', barWidth)
        .attr('height', barHeight)
        .attr('fill', script.color)
        .attr('opacity', 0.9)
        .attr('rx', 3)
        .attr('stroke', '#000')
        .attr('stroke-width', 0.5)
        .style('cursor', 'pointer')
        .on('mouseover', function(event: MouseEvent) {
          d3.select(this).attr('opacity', 1).attr('stroke-width', 1.5);
          showTooltip(event, buildScriptTooltip(script));
        })
        .on('mousemove', function(event: MouseEvent) {
          showTooltip(event, buildScriptTooltip(script));
        })
        .on('mouseout', function() {
          d3.select(this).attr('opacity', 0.9).attr('stroke-width', 0.5);
          hideTooltip();
        });
      
      if (barWidth > 30) {
        g.append('text')
          .attr('x', barX + barWidth / 2)
          .attr('y', barY + barHeight / 2)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .attr('fill', 'white')
          .attr('font-size', '10px')
          .attr('font-weight', '500')
          .attr('pointer-events', 'none')
          .text(truncateText(script.functionName, barWidth));
      }
    }
  });
}

function assignScriptRows(scripts: ScriptSpan[], xScale: d3.ScaleLinear<number, number>): number[] {
  const rows: number[] = [];
  const rowEnds: number[] = [];
  
  for (const script of scripts) {
    const startX = xScale(script.starting_time);
    const endX = xScale(script.ending_time);
    
    let assignedRow = -1;
    for (let r = 0; r < rowEnds.length; r++) {
      if (rowEnds[r] <= startX) {
        assignedRow = r;
        break;
      }
    }
    
    if (assignedRow === -1) {
      assignedRow = rowEnds.length;
      rowEnds.push(endX);
    } else {
      rowEnds[assignedRow] = endX;
    }
    
    rows.push(assignedRow);
  }
  
  return rows;
}

function truncateText(text: string, maxWidth: number): string {
  const charWidth = 6;
  const maxChars = Math.floor(maxWidth / charWidth) - 2;
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 1) + '…';
}

interface EventGroup {
  eventName: string;
  times: TimeSpan[];
  startX: number;
  endX: number;
}

function groupByEvent(times: TimeSpan[], xScale: d3.ScaleLinear<number, number>): EventGroup[] {
  const groups: Map<string, TimeSpan[]> = new Map();
  
  times.forEach(time => {
    const key = time.eventName || 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(time);
  });
  
  return Array.from(groups.entries()).map(([eventName, eventTimes]) => {
    const startX = Math.min(...eventTimes.map(t => xScale(t.starting_time)));
    const endX = Math.max(...eventTimes.map(t => xScale(t.ending_time)));
    return { eventName, times: eventTimes, startX, endX };
  });
}

interface LoafGroup {
  times: TimeSpan[];
  startX: number;
  endX: number;
}

function groupByLoaf(times: TimeSpan[], xScale: d3.ScaleLinear<number, number>): LoafGroup[] {
  const groups: Map<number, TimeSpan[]> = new Map();
  
  times.forEach(time => {
    const key = time.loafIndex ?? 0;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(time);
  });
  
  return Array.from(groups.values()).map(loafTimes => {
    const startX = Math.min(...loafTimes.map(t => xScale(t.starting_time)));
    const endX = Math.max(...loafTimes.map(t => xScale(t.ending_time)));
    return { times: loafTimes, startX, endX };
  });
}

function renderTimelineRows(g: d3.Selection<SVGGElement, unknown, null, undefined>, data: TimelineData, xScale: d3.ScaleLinear<number, number>, showEventName: boolean): void {
  data.forEach((row, rowIndex) => {
    const y = rowIndex * ROW_HEIGHT;
    const barY = y + BAR_PADDING;
    const barHeight = ROW_HEIGHT - BAR_PADDING * 2;
    
    g.append('text')
      .attr('x', -10)
      .attr('y', y + ROW_HEIGHT / 2)
      .attr('text-anchor', 'end')
      .attr('dominant-baseline', 'middle')
      .attr('class', 'row-label')
      .text(row.label);
    
    if (showEventName && row.times.some(t => t.eventName)) {
      const eventGroups = groupByEvent(row.times, xScale);
      
      eventGroups.forEach(group => {
        group.times.forEach(time => {
          renderPhaseBar(g, time, xScale, barY, barHeight, row.label);
        });
        
        g.append('rect')
          .attr('x', group.startX)
          .attr('y', barY)
          .attr('width', group.endX - group.startX)
          .attr('height', barHeight)
          .attr('fill', 'transparent')
          .attr('stroke', '#000')
          .attr('stroke-width', 2)
          .attr('rx', 4)
          .style('cursor', 'pointer')
          .on('mouseover', function(event: MouseEvent) {
            d3.select(this).attr('stroke-width', 3);
            showTooltip(event, buildEventTooltip(group.eventName, group.times));
          })
          .on('mousemove', function(event: MouseEvent) {
            showTooltip(event, buildEventTooltip(group.eventName, group.times));
          })
          .on('mouseout', function() {
            d3.select(this).attr('stroke-width', 2);
            hideTooltip();
          });
        
        g.append('text')
          .attr('x', group.startX + (group.endX - group.startX) / 2)
          .attr('y', barY + barHeight / 2)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .attr('fill', 'black')
          .attr('stroke', '#000')
          .attr('stroke-width', 0.5)
          .attr('font-size', '11px')
          .attr('pointer-events', 'none')
          .text(group.eventName);
      });
    } else if (row.label === 'LoAF' && row.times.length > 0) {
      const loafGroups = groupByLoaf(row.times, xScale);
      
      loafGroups.forEach(group => {
        group.times.forEach(time => {
          renderPhaseBar(g, time, xScale, barY, barHeight, row.label);
        });
        
        g.append('rect')
          .attr('x', group.startX)
          .attr('y', barY)
          .attr('width', group.endX - group.startX)
          .attr('height', barHeight)
          .attr('fill', 'transparent')
          .attr('stroke', '#000')
          .attr('stroke-width', 2)
          .attr('rx', 4)
          .style('cursor', 'pointer')
          .on('mouseover', function(event: MouseEvent) {
            d3.select(this).attr('stroke-width', 3);
            showTooltip(event, buildEventTooltip('LoAF', group.times));
          })
          .on('mousemove', function(event: MouseEvent) {
            showTooltip(event, buildEventTooltip('LoAF', group.times));
          })
          .on('mouseout', function() {
            d3.select(this).attr('stroke-width', 2);
            hideTooltip();
          });
      });
    } else {
      row.times.forEach(time => {
        renderPhaseBar(g, time, xScale, barY, barHeight, row.label);
      });
    }
  });
}

function renderPhaseBar(g: d3.Selection<SVGGElement, unknown, null, undefined>, time: TimeSpan, xScale: d3.ScaleLinear<number, number>, barY: number, barHeight: number, rowLabel: string): void {
  const barX = xScale(time.starting_time);
  const barWidth = xScale(time.ending_time) - barX;
  if (barWidth <= 0) return;
  
  const duration = time.ending_time - time.starting_time;
  
  g.append('rect')
    .attr('x', barX)
    .attr('y', barY)
    .attr('width', barWidth)
    .attr('height', barHeight)
    .attr('fill', time.color)
    .attr('opacity', 0.85)
    .attr('rx', 2)
    .on('mouseover', function() { d3.select(this).attr('opacity', 1); })
    .on('mouseout', function() { d3.select(this).attr('opacity', 0.85); })
    .append('title')
    .text(`${time.eventName || rowLabel} - ${time.label}: ${duration.toFixed(0)}ms`);
}

export function updateINPDisplay(experiment: ExperimentName, inp: number, status: INPStatus): void {
  const valueEl = document.getElementById(`inp-${experiment}`);
  const statusEl = document.getElementById(`status-${experiment}`);
  
  if (valueEl) valueEl.textContent = `${inp.toFixed(0)}ms`;
  if (statusEl) {
    statusEl.textContent = status.status;
    statusEl.className = `inp-status ${status.className}`;
  }
}
