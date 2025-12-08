# Understanding INP - A Visual Guide

An interactive educational tool for learning **Interaction to Next Paint (INP)**, a Core Web Vitals metric that measures page responsiveness.

## What is INP?

INP measures how quickly a page responds to user interactions:

- 🟢 **Good**: < 200ms
- 🟡 **Needs Improvement**: 200-500ms  
- 🔴 **Poor**: > 500ms

## Features

### 📚 Three Layers of Performance APIs

1. **Event Timing** - How browser measures interaction latency through `PerformanceEventTiming`
2. **Long Animation Frames (LoAF)** - What caused delays with `PerformanceLongAnimationFrameTiming`
3. **JS Self-Profiling** - Where in your code time was spent with detailed call stacks

### 🎯 Interactive Experiments

Each section includes:

- Visual flamechart showing timing breakdown
- Real-time INP calculation
- Toggle between Events, LoAF, and Profiler data
- MDN documentation links for every API property

### 🎨 Visual Learning

- ASCII diagrams explaining timing phases
- Color-coded segments (Input Delay, Processing Time, Presentation Delay)
- Sequential script execution visualization
- Animated demonstrations

## Quick Start

```bash
npm install
npm run dev
```

Visit `http://localhost:5173`

## Deployment

The project is automatically deployed to GitHub Pages when changes are pushed to the `main` branch.

**Live Demo:** [https://yourusername.github.io/cwv-emulator/](https://yourusername.github.io/cwv-emulator/)

### Manual Deployment

```bash
npm run build
npm run deploy
```

### GitHub Pages Setup

1. Go to your repository Settings → Pages
2. Set Source to "GitHub Actions"
3. Push to `main` branch to trigger deployment

The GitHub Actions workflow automatically builds and deploys the site.

## License

MIT
