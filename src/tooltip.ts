import type { Frame } from './flamechart';

// =============================================================================
// Tooltip Module
// =============================================================================

let tooltipEl: HTMLDivElement | null = null;

function getTooltip(): HTMLDivElement {
  if (!tooltipEl) {
    tooltipEl = document.createElement('div');
    tooltipEl.style.cssText = `
      position: fixed;
      background: rgba(0, 0, 0, 0.9);
      color: white;
      padding: 12px 16px;
      border-radius: 6px;
      font-size: 12px;
      pointer-events: none;
      z-index: 10000;
      max-width: 400px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.5);
      display: none;
    `;
    document.body.appendChild(tooltipEl);
  }
  return tooltipEl;
}

export function showTooltip(event: MouseEvent, content: string): void {
  const tip = getTooltip();
  tip.innerHTML = content;
  tip.style.display = 'block';
  tip.style.left = `${event.clientX + 12}px`;
  tip.style.top = `${event.clientY + 12}px`;
}

export function hideTooltip(): void {
  const tip = getTooltip();
  tip.style.display = 'none';
}

export function buildTooltip(frame: Frame): string {
  let content = '';
  
  // Check if this is a frame with phases
  if (frame.phases && frame.phases.length > 0) {
    const meta = frame.metadata as any;
    
    // Check if it's an Event Timing entry
    if (meta.inputDelay !== undefined) {
      content = buildEventTooltip(frame, meta);
    } 
    // Check if it's a LoAF entry
    else if (meta.workDuration !== undefined) {
      content = buildLoafTooltip(frame, meta);
    }
    else {
      // Generic phase tooltip
      content = buildGenericTooltip(frame);
    }
  } else {
    // Default tooltip for frames without phases
    content = buildGenericTooltip(frame);
  }
  
  return content;
}

function buildEventTooltip(frame: Frame, meta: {
  duration?: number;
  inputDelay?: number;
  processingTime?: number;
  presentationDelay?: number;
}): string {
  const pieChart = buildEventPieChart(frame);
  
  return `
    <div style="font-weight:600;margin-bottom:8px;padding-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.2)">
      ${frame.label}
    </div>
    <div style="display:flex;gap:12px;align-items:center;">
      <div>${pieChart}</div>
      <div style="font-size:11px;">
        <div style="margin:4px 0;display:flex;align-items:center;gap:6px;">
          <div style="width:12px;height:12px;background:#e5e7eb;border-radius:2px;"></div>
          <span>Input Delay: ${(meta.inputDelay || 0).toFixed(1)}ms</span>
        </div>
        <div style="margin:4px 0;display:flex;align-items:center;gap:6px;">
          <div style="width:12px;height:12px;background:#f59e0b;border-radius:2px;"></div>
          <span>Processing: ${(meta.processingTime || 0).toFixed(1)}ms</span>
        </div>
        <div style="margin:4px 0;display:flex;align-items:center;gap:6px;">
          <div style="width:12px;height:12px;background:#d1d5db;border-radius:2px;"></div>
          <span>Presentation: ${(meta.presentationDelay || 0).toFixed(1)}ms</span>
        </div>
        <div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.2);font-weight:600;">
          Total: ${(meta.duration || 0).toFixed(1)}ms
        </div>
      </div>
    </div>
  `;
}

function buildLoafTooltip(frame: Frame, meta: {
  duration?: number;
  workDuration?: number;
  preLayoutDuration?: number;
  styleAndLayoutDuration?: number;
  blockingDuration?: number;
}): string {
  const pieChart = buildLoafPieChart(frame);
  
  return `
    <div style="font-weight:600;margin-bottom:8px;padding-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.2)">
      ${frame.label}
    </div>
    <div style="display:flex;gap:12px;align-items:center;">
      <div>${pieChart}</div>
      <div style="font-size:11px;">
        <div style="margin:4px 0;display:flex;align-items:center;gap:6px;">
          <div style="width:12px;height:12px;background:#a855f7;border-radius:2px;"></div>
          <span>Work: ${(meta.workDuration || 0).toFixed(1)}ms</span>
        </div>
        <div style="margin:4px 0;display:flex;align-items:center;gap:6px;">
          <div style="width:12px;height:12px;background:#c084fc;border-radius:2px;"></div>
          <span>Pre-layout: ${(meta.preLayoutDuration || 0).toFixed(1)}ms</span>
        </div>
        <div style="margin:4px 0;display:flex;align-items:center;gap:6px;">
          <div style="width:12px;height:12px;background:#e9d5ff;border-radius:2px;"></div>
          <span>Style+Layout: ${(meta.styleAndLayoutDuration || 0).toFixed(1)}ms</span>
        </div>
        <div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.2);font-weight:600;">
          Total: ${(meta.duration || 0).toFixed(1)}ms
        </div>
      </div>
    </div>
  `;
}

function buildGenericTooltip(frame: Frame): string {
  const meta = Object.entries(frame.metadata || {})
    .map(([k, v]) => `<div style="margin:2px 0"><span style="opacity:0.7">${k}:</span> ${v}</div>`)
    .join('');
  
  return `
    <div style="font-weight:600;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.2)">
      ${frame.label}
    </div>
    <div style="margin:2px 0;opacity:0.8">Depth: ${frame.depth}</div>
    ${meta}
  `;
}

function buildEventPieChart(frame: Frame): string {
  const meta = frame.metadata as {
    inputDelay?: number;
    processingTime?: number;
    presentationDelay?: number;
    duration?: number;
  };
  
  const inputDelay = meta.inputDelay || 0;
  const processingTime = meta.processingTime || 0;
  const presentationDelay = meta.presentationDelay || 0;
  const total = meta.duration || inputDelay + processingTime + presentationDelay;
  
  if (total === 0) return '';
  
  const slices = [
    { value: inputDelay, color: '#e5e7eb' },
    { value: processingTime, color: '#f59e0b' },
    { value: presentationDelay, color: '#d1d5db' }
  ];
  
  return buildPieChartSVG(slices, total);
}

function buildLoafPieChart(frame: Frame): string {
  const meta = frame.metadata as {
    workDuration?: number;
    preLayoutDuration?: number;
    styleAndLayoutDuration?: number;
    duration?: number;
  };
  
  const workDuration = meta.workDuration || 0;
  const preLayoutDuration = meta.preLayoutDuration || 0;
  const styleAndLayoutDuration = meta.styleAndLayoutDuration || 0;
  const total = meta.duration || workDuration + preLayoutDuration + styleAndLayoutDuration;
  
  if (total === 0) return '';
  
  const slices = [
    { value: workDuration, color: '#a855f7' },
    { value: preLayoutDuration, color: '#c084fc' },
    { value: styleAndLayoutDuration, color: '#e9d5ff' }
  ];
  
  return buildPieChartSVG(slices, total);
}

function buildPieChartSVG(slices: Array<{ value: number; color: string }>, total: number): string {
  const size = 80;
  const radius = 35;
  const center = size / 2;
  
  let currentAngle = -90; // Start at top
  const paths: string[] = [];
  
  // Helper to create arc path
  const createArc = (startAngle: number, endAngle: number, color: string): string => {
    const start = polarToCartesian(center, center, radius, endAngle);
    const end = polarToCartesian(center, center, radius, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
    
    return `<path d="M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x} ${end.y} Z" fill="${color}" />`;
  };
  
  for (const slice of slices) {
    if (slice.value > 0) {
      const percent = slice.value / total;
      const angle = percent * 360;
      paths.push(createArc(currentAngle, currentAngle + angle, slice.color));
      currentAngle += angle;
    }
  }
  
  return `<svg width="${size}" height="${size}" style="display:block;">${paths.join('')}</svg>`;
}

function polarToCartesian(centerX: number, centerY: number, radius: number, angleInDegrees: number): { x: number; y: number } {
  const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
  return {
    x: centerX + (radius * Math.cos(angleInRadians)),
    y: centerY + (radius * Math.sin(angleInRadians))
  };
}

