# INP Emulator - Didactic Revamp Plan

## Overview: The Story We Tell

This project teaches how browser performance APIs work together to help developers understand and debug slow interactions. We build understanding layer by layer, each phase adding a new perspective on the same timeline.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         UNIFIED TIMELINE                                │
├─────────────────────────────────────────────────────────────────────────┤
│  Phase 1: Interaction  │ [Input Delay][Handler][Presentation Delay]    │
│  Phase 2: LoAF         │ [   Frame A   ][      Frame B      ]          │
│  Phase 3: Profiling    │ [parse()][  ][renderTable()][layout]          │
└─────────────────────────────────────────────────────────────────────────┘
```

**The debugging journey:**

1. **INP tells us** → "This interaction was slow (280ms)"
2. **Event Timing tells us** → "Where in the interaction was the time spent?"
3. **LoAF tells us** → "Which frames were long and what phases inside?"
4. **Profiling tells us** → "Which functions caused it?"

---

## Phase 1 – Interactions & INP Basics

### Goal

Explain:

- What an "interaction" is
- How one interaction maps to multiple events & handlers
- Which fields from Event Timing matter
- How INP is computed from those

### Core Concept

> **An interaction is a sequence, not a single event.**

For a click interaction:

```
User clicks button
       │
       ▼
┌──────────────────────────────────────────────────────────────────┐
│  pointerdown → pointerup → click → JS handlers → paint → frame  │
└──────────────────────────────────────────────────────────────────┘
       │                                                      │
       └──────────────── INP measures this span ──────────────┘
```

### Key API: PerformanceEventTiming

```javascript
// Observing event timing entries
const observer = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.log(entry.name, entry.interactionId, entry.duration);
  }
});
observer.observe({ type: 'event', buffered: true });
```

### Fields to Visualize on Timeline

| Field | Description |
|-------|-------------|
| `startTime` | When the input reaches the main thread |
| `processingStart` | When the handler starts to run |
| `processingEnd` | When the handler ends |
| `duration` | Total time (rounded to 8ms for security) |
| `interactionId` | Groups related events (pointerdown, pointerup, click) |

### Three Pieces of Latency

```
startTime          processingStart        processingEnd           presentationTime
    │                    │                      │                        │
    ▼                    ▼                      ▼                        ▼
────┬────────────────────┬──────────────────────┬────────────────────────┬────
    │   INPUT DELAY      │   HANDLER TIME       │   PRESENTATION DELAY   │
    │   (main thread     │   (your code         │   (layout, paint,      │
    │    was busy)       │    running)          │    compositing)        │
────┴────────────────────┴──────────────────────┴────────────────────────┴────
```

**Latency formulas:**

- `inputDelay = processingStart - startTime`
- `handlerTime = processingEnd - processingStart`
- `presentationDelay = duration - (processingEnd - startTime)`

### How INP Uses These

INP = **worst interaction latency** over the page session (technically p98 for pages with many interactions).

For each interaction:

1. Group events by `interactionId`
2. Take the **maximum duration** among grouped events
3. That's the interaction's latency contribution to INP

### Phase 1 UI Components

1. **Click Target Button** - Trigger interactions
2. **Event Settings Panel** - Configure delays for each event type:
   - `pointerdown` (delay, processing, paint)
   - `pointerup` (delay, processing, paint)
   - `click` (delay, processing, paint)
3. **Interaction Timeline** - Show events with their three phases
4. **INP Display** - Show computed INP value with status (Good/Needs Improvement/Poor)

### Phase 1 Timeline Visualization

```
Time (ms)    0    40    80   120   160   200   240   280
             │     │     │     │     │     │     │     │
pointerdown  ├─────┼─────┤
             │input│proc │paint│
             │     │     │     │
pointerup          │     ├─────┼─────┤
                   │     │input│proc │paint│
                   │     │     │     │     │
click                          │     ├─────┼─────┤
                               │     │input│proc │paint│
                               │     │     │     │     │
             └─────────────────────────────────────────┘
                    INP = max(duration) = 240ms
```

### 🧪 Phase 1 Experiment: See Event Timing in Action

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  Click the button and watch the Event Timing data appear.   │
│  Notice how each event (pointerdown, pointerup, click)      │
│  has its own input delay, processing time, and paint time.  │
│                                                              │
│                  ┌──────────────────┐                        │
│                  │    CLICK ME      │                        │
│                  └──────────────────┘                        │
│                                                              │
│  TIMELINE (Events only)                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ pointerdown │[inp][proc][pres]                       │    │
│  │ pointerup   │     [inp][proc][pres]                  │    │
│  │ click       │          [inp][ proc ][pres]           │    │
│  │             └────┴────┴────┴────┴────┴────┴────      │    │
│  │             0   50  100  150  200  250  300  ms      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  INP: 248ms                                    Status: Poor  │
│                                                              │
│  📊 What you're seeing:                                      │
│  • Red = Input Delay (main thread was busy)                  │
│  • Green = Processing (your handler running)                 │
│  • Yellow = Presentation (browser rendering)                 │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## Phase 2 – Long Animation Frames (LoAF)

### Goal

Explain:

- What a Long Animation Frame is
- Which API exposes them
- How they align with interactions on the timeline
- How they help diagnose *why* an interaction was slow

### Core Concept

> **The browser runs work in frames. If a frame takes ≥50ms, it's a Long Animation Frame.**

LoAFs are like "red flags" on the main thread timeline—they show where the browser was blocked.

### Key API: Long Animation Frames

```javascript
const observer = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.log('LoAF:', entry.duration, 'ms');
    console.log('Scripts:', entry.scripts);
  }
});
observer.observe({ type: 'long-animation-frame', buffered: true });
```

### Fields to Visualize on Timeline

| Field | Description |
|-------|-------------|
| `startTime` | When the frame started |
| `duration` | Total frame duration |
| `renderStart` | When rendering phase began |
| `styleAndLayoutStart` | When style/layout calculations began |
| `blockingDuration` | Time blocking high-priority tasks |
| `scripts[]` | Array of scripts that ran in this frame |

### Three Phases of a Frame

```
startTime              renderStart         styleAndLayoutStart      (startTime + duration)
    │                       │                      │                        │
    ▼                       ▼                      ▼                        ▼
────┬───────────────────────┬──────────────────────┬────────────────────────┬────
    │      WORK             │     PRE-LAYOUT       │    STYLE + LAYOUT      │
    │   (scripts,           │   (rAF callbacks,    │   (style recalc,       │
    │    event handlers)    │    ResizeObserver)   │    layout, paint)      │
────┴───────────────────────┴──────────────────────┴────────────────────────┴────
```

**Duration formulas (per MDN):**

- `workDuration = renderStart - startTime`
- `renderDuration = (startTime + duration) - renderStart`
- `preLayoutDuration = styleAndLayoutStart - renderStart`
- `styleAndLayoutDuration = (startTime + duration) - styleAndLayoutStart`

### How LoAF Correlates with Interactions

**The key insight:** Every slow interaction should align with one or more LoAFs.

| LoAF Phase | Explains Which Interaction Phase |
|------------|----------------------------------|
| Work (scripts) | Input Delay (main thread busy) |
| Work (event handlers) | Processing Time (handler running) |
| Pre-layout + Style/Layout | Presentation Delay (rendering) |

### Phase 2 UI Additions

1. **LoAF Row in Timeline** - Render LoAFs below interaction events
2. **LoAF Breakdown** - Show Work / Pre-layout / Style+Layout phases
3. **Overlap Indicator** - Highlight when LoAF overlaps interaction time
4. **Legend Update** - Add LoAF phase colors

### Phase 2 Timeline Visualization

```
Time (ms)     0        50       100       150       200       250
              │         │         │         │         │         │
              ▼         ▼         ▼         ▼         ▼         ▼
              ├─────────┼─────────┼─────────┼─────────┼─────────┤

EVENTS:       │         │         │         │         │         │
pointerdown   ├────┬────┬────┤    │         │         │         │
              │inp │proc│pres│    │         │         │         │
              │ 20 │ 30 │ 20 │    │         │         │         │
              │    │    │    │    │         │         │         │
pointerup     │    │    ├────┬────┬────┤    │         │         │
              │    │    │inp │proc│pres│    │         │         │
              │    │    │ 15 │ 40 │ 25 │    │         │         │
              │    │    │    │    │    │    │         │         │
click         │    │    │    │    ├────┬────┬────┬────┤         │
              │    │    │    │    │inp │proc│    pres │         │
              │    │    │    │    │ 10 │ 50 │    60   │         │
              │    │    │    │    │    │    │         │         │
──────────────┴────┴────┴────┴────┴────┴────┴─────────┴─────────┴──

LoAF:         │         │         │         │         │         │
              │         │         │         │         │         │
Frame A       ├─────────┬─────────┬─────────┤         │         │
(150ms)       │  WORK   │PRE-LAYUT│STYLE+LAY│         │         │
              │  100ms  │  20ms   │  30ms   │         │         │
              │         │         │         │         │         │
Frame B       │         │         ├─────────┬─────────┬─────────┤
(150ms)       │         │         │  WORK   │PRE-LAYUT│STYLE+LAY│
              │         │         │  60ms   │  30ms   │  60ms   │
──────────────┴─────────┴─────────┴─────────┴─────────┴─────────┴──
              │         │         │         │         │         │
              ▲         ▲         ▲         ▲         ▲         ▲
          startTime  renderStart  │    startTime  renderStart   │
          (Frame A)  (Frame A)    │    (Frame B)  (Frame B)     │
                            styleAndLayout              styleAndLayout
                              (Frame A)                   (Frame B)

CORRELATION:
┌─────────────────────────────────────────────────────────────────────┐
│ Frame A's WORK phase (100ms) explains:                              │
│   • pointerdown's input delay (main thread busy with other scripts) │
│   • pointerup's input delay (still processing)                      │
│                                                                     │
│ Frame B's WORK phase (60ms) explains:                               │
│   • click's processing time (handler executing)                     │
│                                                                     │
│ Frame B's RENDER phase (90ms) explains:                             │
│   • click's presentation delay (layout + paint taking long)         │
└─────────────────────────────────────────────────────────────────────┘
```

### 🧪 Phase 2 Experiment: See LoAF Overlaid on Events

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  Click and watch LoAF appear below the events.               │
│  Notice how long frames align with slow interaction phases.  │
│                                                              │
│                  ┌──────────────────┐                        │
│                  │    CLICK ME      │                        │
│                  └──────────────────┘                        │
│                                                              │
│  TIMELINE (Events + LoAF)                                    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Events │[pd ][  pu  ][    click    ]                 │    │
│  │ LoAF   │[Work ][Render][Work ][ Render ]             │    │
│  │        └────┴────┴────┴────┴────┴────┴────┴────      │    │
│  │        0   50  100  150  200  250  300  350  ms      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  INP: 248ms                                    Status: Poor  │
│                                                              │
│  📊 What you're seeing:                                      │
│  • Purple = Work (scripts running)                           │
│  • Blue = Pre-layout (rAF, ResizeObserver)                   │
│  • Teal = Style + Layout (rendering)                         │
│  • ⚠️ = LoAF overlaps interaction (explains the slowness)    │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## Phase 3 – Self-Profiling on Top of LoAF

### Goal

Explain:

- What the JS Self-Profiling API provides
- How to correlate profiling data with LoAF time ranges
- How to identify the actual functions causing slowness

### Core Concept

> **Self-Profiling gives stack samples over time—showing *which code* ran during slow frames.**

```
LoAF Frame (150ms):
────────────────────────────────────────────────────────────
│                     Frame Duration                        │
├───────────────────────────────────────────────────────────┤

Profiling Samples (overlaid):
────────────────────────────────────────────────────────────
│ thirdParty.parse() │     │ app.renderTable()  │  layout  │
│       60ms         │     │       50ms         │   40ms   │
────────────────────────────────────────────────────────────
        ▲                          ▲
   "This third-party          "Our render function
    script blocked input"      is too heavy"
```

### Key API: JS Self-Profiling

```javascript
// Start profiling
const profiler = new Profiler({
  sampleInterval: 10,  // Sample every 10ms
  maxBufferSize: 10000
});

// Later, stop and get samples
const trace = await profiler.stop();

// trace.samples contains:
// - timestamp: when the sample was taken
// - stackId: reference to the call stack at that moment
```

### Correlating Profiling with LoAF

```javascript
function getProfileSamplesForLoAF(trace, loaf) {
  const loafStart = loaf.startTime;
  const loafEnd = loaf.startTime + loaf.duration;
  
  return trace.samples.filter(sample => 
    sample.timestamp >= loafStart && sample.timestamp <= loafEnd
  );
}
```

### Phase 3 UI Additions

1. **Profiling Row in Timeline** - Show function execution bars
2. **Stack Viewer** - Display call stacks on hover/click
3. **Hot Functions Panel** - List functions by time spent
4. **Source Attribution** - Link to script URLs and line numbers

### Phase 3 Timeline Visualization (Complete Picture)

```
Time (ms)       0    50   100   150   200   250   300
                │     │     │     │     │     │     │
┌───────────────┴─────┴─────┴─────┴─────┴─────┴─────┴───────┐
│ INTERACTION:                                              │
│               ├─────┼─────┼───────────────┤               │
│               │ pd  │ pu  │     click     │               │
│               │     │     │               │               │
├───────────────────────────────────────────────────────────┤
│ LoAF:         ├───────────┼───────────────┤               │
│               │  Frame A  │   Frame B     │               │
│               │   80ms    │    120ms      │               │
│               │Work│Rendr │Work │ Render  │               │
├───────────────────────────────────────────────────────────┤
│ PROFILING:    ├─────┼─────┼─────┼─────────┤               │
│               │parse│     │heavy│ layout  │               │
│               │ 50ms│     │Comp │  40ms   │               │
│               │     │     │60ms │         │               │
└───────────────────────────────────────────────────────────┘

DIAGNOSIS:
  • INP: 280ms (Poor)
  • Frame A: thirdParty.parse() blocked input for 50ms
  • Frame B: app.heavyComponent() took 60ms before render
  
ACTION ITEMS:
  • Defer third-party script loading
  • Optimize or virtualize heavyComponent()
```

### 🧪 Phase 3 Experiment: See Which Functions Caused It

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  Click and see profiling data reveal the actual functions    │
│  that consumed time during the slow frames.                  │
│                                                              │
│                  ┌──────────────────┐                        │
│                  │    CLICK ME      │                        │
│                  └──────────────────┘                        │
│                                                              │
│  TIMELINE (Events + LoAF + Profiling)                        │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Events  │[pd ][  pu  ][    click    ]                │    │
│  │ LoAF    │[Work ][Render][Work ][ Render ]            │    │
│  │ Profile │[parse][    ][heavyRender][ layout ]        │    │
│  │         └────┴────┴────┴────┴────┴────┴────┴────     │    │
│  │         0   50  100  150  200  250  300  350  ms     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  INP: 248ms                                    Status: Poor  │
│                                                              │
│  🔥 Hot Functions:                                           │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  1. thirdParty.parse()      vendor.js:1842    55ms   │    │
│  │  2. App.heavyRender()       app.js:234        45ms   │    │
│  │  3. [layout]                (native)          30ms   │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  💡 The third-party script blocked input.                    │
│     Your render function is too heavy.                       │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

**Note:** Self-Profiling API requires Chrome Origin Trial or flags.

---

## Technical Implementation

### Project Structure

```
cwv-emulator/
├── index.html              # Single-page blog-style article
├── src/
│   ├── main.js             # Minimal: observers + button handler
│   ├── d3-renderer.js      # Timeline rendering
│   └── styles.css          # Blog styling + timeline
├── package.json
└── vite.config.js
```

### UI Concept: Blog-Style with Embedded Experiments

The page reads like a technical blog post. Each phase ends with an interactive
experiment that progressively adds more data to the timeline.

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                    Understanding INP                        ││
│  │              A Visual Guide to Interaction Performance      ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  ════════════════════════════════════════════════════════════  │
│                                                                 │
│  ## Phase 1: Interactions & Event Timing                       │
│                                                                 │
│  An interaction is a sequence, not a single event...           │
│  [Educational content: fields, diagrams, formulas]             │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  🧪 EXPERIMENT: See Event Timing                        │   │
│  │  [CLICK ME]                                             │   │
│  │  Timeline: Events only (pointerdown, pointerup, click)  │   │
│  │  INP: 248ms                                             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ════════════════════════════════════════════════════════════  │
│                                                                 │
│  ## Phase 2: Long Animation Frames                             │
│                                                                 │
│  The browser runs work in frames...                            │
│  [Educational content: fields, diagrams, correlation]          │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  🧪 EXPERIMENT: See LoAF Overlaid                       │   │
│  │  [CLICK ME]                                             │   │
│  │  Timeline: Events + LoAF row                            │   │
│  │  INP: 248ms                                             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ════════════════════════════════════════════════════════════  │
│                                                                 │
│  ## Phase 3: Self-Profiling                                    │
│                                                                 │
│  Self-profiling shows which functions caused slow frames...    │
│  [Educational content: API, stack samples, correlation]        │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  🧪 EXPERIMENT: See Function Attribution                │   │
│  │  [CLICK ME]                                             │   │
│  │  Timeline: Events + LoAF + Profiling row                │   │
│  │  Hot Functions: thirdParty.parse(), App.render()        │   │
│  │  INP: 248ms                                             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Experiment Design: Progressive Disclosure

Each experiment is minimal but builds on the previous:

| Experiment | Button | Timeline Shows | Extra Info |
|------------|--------|----------------|------------|
| Phase 1 | CLICK ME | Events row only | INP value |
| Phase 2 | CLICK ME | Events + LoAF rows | INP + overlap indicators |
| Phase 3 | CLICK ME | Events + LoAF + Profiling | INP + Hot Functions list |

**Shared across all experiments:**

- One button per phase
- One timeline (rows vary by phase)
- INP display with status
- No configuration/settings

---

## Development Plan

### Sprint 1: Blog Structure + Phase 1

- [ ] Create HTML as a scrollable article
- [ ] Write Phase 1 educational content
- [ ] Build Phase 1 experiment (Events-only timeline)
- [ ] Style as clean technical blog

### Sprint 2: Phase 2 Content + Experiment

- [ ] Write Phase 2 educational content (LoAF)
- [ ] Build Phase 2 experiment (Events + LoAF timeline)
- [ ] Add LoAF breakdown visualization
- [ ] Add overlap indicators

### Sprint 3: Phase 3 Content + Experiment

- [ ] Write Phase 3 educational content (Self-Profiling)
- [ ] Build Phase 3 experiment (full 3-layer timeline)
- [ ] Add Hot Functions panel
- [ ] Handle Self-Profiling API availability

### Sprint 4: Polish

- [ ] Typography and visual design
- [ ] Mobile responsiveness
- [ ] Browser compatibility warnings
- [ ] Console logging for debugging

---

## Browser Compatibility

| Feature | Chrome | Edge | Firefox | Safari |
|---------|--------|------|---------|--------|
| Event Timing API | ✅ 76+ | ✅ 79+ | ❌ | ❌ |
| Long Animation Frames | ✅ 123+ | ✅ 123+ | ❌ | ❌ |
| JS Self-Profiling | ✅ Origin Trial | ⚠️ Limited | ❌ | ❌ |

**Note:** This tool is primarily designed for Chromium-based browsers where these APIs are available.

---

## Success Metrics

The emulator is successful when users can:

1. **Phase 1:** Explain what INP measures and identify which event timing phase is slowest
2. **Phase 2:** Correlate a slow interaction with specific long frames and understand the frame breakdown
3. **Phase 3:** Identify the exact functions causing performance issues and know where to look in their code

---

## References

- [Event Timing API - MDN](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming)
- [Long Animation Frames API - MDN](https://developer.mozilla.org/en-US/docs/Web/API/Performance_API/Long_animation_frame_timing)
- [JS Self-Profiling API - WICG](https://wicg.github.io/js-self-profiling/)
- [INP - web.dev](https://web.dev/articles/inp)
- [Optimize INP - web.dev](https://web.dev/articles/optimize-inp)
