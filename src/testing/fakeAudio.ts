type ParamEvent = readonly [kind: "exponential" | "linear" | "set", value: number, at: number];

/** An audio parameter whose scheduled value can be read at any time. */
export class FakeParam {
  events: ParamEvent[] = [];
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
  setValueAtTime(value: number, at: number) {
    this.events.push(["set", value, at]);
  }
  at(time: number): number {
    let [value, since] = [this.value, 0];
    for (const [kind, target, at] of this.events) {
      if (at > time) {
        if (kind === "set") {
          return value;
        }
        const part = (time - since) / (at - since);
        return kind === "linear"
          ? value + (target - value) * part
          : value * (target / value) ** part;
      }
      [value, since] = [target, at];
    }
    return value;
  }
}

export class FakeNode {
  readonly outputs: FakeNode[] = [];
  readonly gain = new FakeParam(1);
  readonly frequency = new FakeParam(350);
  readonly detune = new FakeParam(0);
  readonly delayTime = new FakeParam(0);
  readonly Q = new FakeParam(1);
  type = "sine";
  buffer: unknown;
  startAt = Infinity;
  stopAt = Infinity;
  onended: (() => void) | undefined;
  readonly kind: "buffer" | "delay" | "destination" | "filter" | "gain" | "wave";

  constructor(kind: "buffer" | "delay" | "destination" | "filter" | "gain" | "wave") {
    this.kind = kind;
  }
  connect(next: FakeNode) {
    this.outputs.push(next);
    return next;
  }
  disconnect() {
    this.outputs.length = 0;
  }
  start(at = 0) {
    this.startAt = at;
  }
  stop(at = 0) {
    this.stopAt = at;
  }
}

/** A Web Audio context whose clock, state and ended sources the test drives. */
export class FakeAudio {
  readonly destination = new FakeNode("destination");
  readonly nodes: FakeNode[] = [];
  readonly sampleRate = 8000;
  currentTime = 0;
  state = "running";
  onstatechange: (() => void) | null = null;
  private make(kind: FakeNode["kind"]) {
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  }
  createBiquadFilter = () => this.make("filter");
  createBuffer = () => ({ getChannelData: () => new Float32Array(2400) });
  createBufferSource = () => this.make("buffer");
  createDelay = () => this.make("delay");
  createGain = () => this.make("gain");
  createOscillator = () => this.make("wave");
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
  /** The gain product from `node` to the output at `time`, along its first connections. */
  level(node: FakeNode, time: number): number {
    const next = node.outputs[0];
    return (node.kind === "gain" ? node.gain.at(time) : 1) * (next ? this.level(next, time) : 1);
  }
}
