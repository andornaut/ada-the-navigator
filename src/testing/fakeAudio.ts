type ParamEvent =
  | readonly [kind: "exponential" | "linear" | "set", value: number, at: number]
  | readonly [kind: "target", value: number, at: number, decay: number];

/** An audio parameter whose scheduled value can be read at any time. */
export class FakeParam {
  events: ParamEvent[] = [];
  /** Each value curve: its values, start and length. */
  readonly curves: (readonly [values: Float32Array, at: number, seconds: number])[] = [];
  value: number;

  constructor(value: number) {
    this.value = value;
  }

  cancelScheduledValues(at: number) {
    this.events = this.events.filter(([, , time]) => time < at);
  }
  exponentialRampToValueAtTime(value: number, at: number) {
    this.events.push(["exponential", value, at]);
  }
  linearRampToValueAtTime(value: number, at: number) {
    this.events.push(["linear", value, at]);
  }
  setTargetAtTime(value: number, at: number, decay: number) {
    this.events.push(["target", value, at, decay]);
  }
  setValueAtTime(value: number, at: number) {
    this.events.push(["set", value, at]);
  }
  setValueCurveAtTime(values: Float32Array, at: number, seconds: number) {
    this.curves.push([values, at, seconds]);
  }
  at(time: number): number {
    let [value, since] = [this.value, 0];
    let toward: { decay: number; target: number } | undefined;
    const settled = (until: number) =>
      toward
        ? toward.target + (value - toward.target) * Math.exp((since - until) / toward.decay)
        : value;
    for (const [kind, target, at, decay] of this.events) {
      if (at > time) {
        if (kind === "set" || kind === "target") {
          return settled(time);
        }
        const part = (time - since) / (at - since);
        return kind === "linear"
          ? value + (target - value) * part
          : value * (target / value) ** part;
      }
      [value, since] = [kind === "target" ? settled(at) : target, at];
      toward = kind === "target" ? { decay, target } : undefined;
    }
    return settled(time);
  }
}

type NodeKind =
  "buffer" | "convolver" | "delay" | "destination" | "filter" | "gain" | "shaper" | "wave";

export class FakeNode {
  readonly outputs: FakeNode[] = [];
  /** The parameters this node modulates. */
  readonly modulates: FakeParam[] = [];
  readonly gain = new FakeParam(1);
  readonly frequency = new FakeParam(350);
  readonly detune = new FakeParam(0);
  readonly delayTime = new FakeParam(0);
  readonly Q = new FakeParam(1);
  readonly playbackRate = new FakeParam(1);
  type = "sine";
  buffer: unknown;
  /** A shaper's curve. */
  curve: Float32Array | undefined;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  normalize = true;
  startAt = Infinity;
  /** Where in its buffer a source starts. */
  offset = 0;
  stopAt = Infinity;
  onended: (() => void) | undefined;
  readonly kind: NodeKind;

  constructor(kind: NodeKind) {
    this.kind = kind;
  }
  connect(next: FakeNode | FakeParam) {
    if (next instanceof FakeParam) {
      this.modulates.push(next);
    } else {
      this.outputs.push(next);
    }
    return next;
  }
  disconnect() {
    this.outputs.length = 0;
  }
  start(at = 0, offset = 0) {
    this.startAt = at;
    this.offset = offset;
  }
  stop(at = 0) {
    this.stopAt = at;
  }
}

/** A Web Audio context whose clock, state and ended sources the test drives. */
export class FakeAudio {
  readonly destination = new FakeNode("destination");
  readonly nodes: FakeNode[] = [];
  readonly sampleRate: number;
  currentTime = 0;
  state = "running";
  onstatechange: (() => void) | null = null;

  constructor(sampleRate = 8000) {
    this.sampleRate = sampleRate;
  }
  private make(kind: FakeNode["kind"]) {
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  }
  createBiquadFilter = () => this.make("filter");
  createBuffer = (_channels: number, length: number, sampleRate: number) => {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples, length, sampleRate };
  };
  createBufferSource = () => this.make("buffer");
  createConvolver = () => this.make("convolver");
  createDelay = () => this.make("delay");
  createGain = () => this.make("gain");
  createOscillator = () => this.make("wave");
  createWaveShaper = () => this.make("shaper");
  close = () => Promise.resolve();
  resume = () => {
    this.setState("running");
    return Promise.resolve();
  };
  setState(state: string) {
    this.state = state;
    this.onstatechange?.();
  }
  /** Moves the clock and ends the sources that stop on the way. */
  advanceTo(time: number) {
    this.currentTime = time;
    for (const node of this.nodes) {
      if (node.onended && Math.max(node.stopAt, 0) <= time) {
        const ended = node.onended;
        node.onended = undefined;
        ended();
      }
    }
  }
  get sources() {
    return this.nodes.filter(({ kind }) => kind === "buffer" || kind === "wave");
  }
  /** Nodes still connected towards the output. */
  get live() {
    return this.nodes.filter(({ outputs }) => outputs.length > 0);
  }
  /**
   * The gain product from `node` at `time`, along its first connections, up to the output stage or
   * the output itself.
   */
  level(node: FakeNode, time: number): number {
    const next = node.outputs[0];
    if (next?.kind === "shaper") {
      return 1;
    }
    return (node.kind === "gain" ? node.gain.at(time) : 1) * (next ? this.level(next, time) : 1);
  }
}

/** An offline context whose render the test finishes or fails. */
export class FakeOfflineAudio extends FakeAudio {
  readonly length: number;
  /** Settles the render once it has started. */
  finish: (() => void) | undefined;
  fail: (() => void) | undefined;

  constructor(length: number, sampleRate: number) {
    super(sampleRate);
    this.length = length;
  }
  startRendering = () =>
    new Promise<object>((resolve, reject) => {
      this.finish = () => resolve({ length: this.length, rendered: this });
      this.fail = () => reject(new Error("The render failed"));
    });
}
