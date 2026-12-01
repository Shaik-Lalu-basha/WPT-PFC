import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  BatteryCharging,
  BookOpen,
  ChartNoAxesCombined,
  CircleHelp,
  Cpu,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  LoaderCircle,
  Play,
  Radio,
  RefreshCw,
  Save,
  Settings2,
  ShieldAlert,
  Sparkles,
  Waves,
  Zap,
} from "lucide-react";
import WirelessScene from "./WirelessScene";

const Plot = lazy(async () => {
  const [factory, plotly] = await Promise.all([
    import("react-plotly.js/factory"),
    import("plotly.js-basic-dist-min"),
  ]);
  return { default: factory.default(plotly.default) };
});

type Config = {
  nominal_power_w: 250 | 500 | 1000;
  ac_voltage_rms_v: number;
  line_frequency_hz: number;
  voltage_sag_percent: number;
  input_phase_deg: number;
  resonant_frequency_hz: number;
  operating_frequency_hz: number;
  primary_inductance_h: number;
  secondary_inductance_h: number;
  primary_resistance_ohm: number;
  secondary_resistance_ohm: number;
  coupling_at_reference: number;
  reference_gap_mm: number;
  air_gap_mm: number;
  coil_radius_mm: number;
  lateral_misalignment_mm: number;
  angular_misalignment_deg: number;
  equivalent_drive_limit_rms_v: number;
  battery_nominal_voltage_v: number;
  battery_max_charge_voltage_v: number;
  battery_capacity_ah: number;
  battery_initial_soc: number;
  battery_internal_resistance_ohm: number;
  battery_cc_current_a: number;
  current_loop_bandwidth_hz: number;
  startup_ramp_ms: number;
  simulation_duration_s: number;
  battery_samples: number;
  waveform_cycles: number;
  waveform_samples_per_cycle: number;
};

type Metrics = Record<string, number | string>;

type Simulation = {
  model_id: string;
  model_boundary: string;
  config: Config;
  metrics: Metrics;
  warnings: string[];
  waveforms: {
    ac_time_s: number[];
    ac_voltage_v: number[];
    ac_current_reference_a: number[];
    ac_current_a: number[];
    battery_time_s: number[];
    battery_soc: number[];
    battery_voltage_v: number[];
    battery_current_a: number[];
    battery_power_w: number[];
  };
  harmonics: { order: number; frequency_hz: number; relative_percent: number }[];
};

type Experiment = {
  id: number;
  name: string;
  created_at: string;
  model_id: string;
  available?: boolean;
  slug?: string;
  description?: string;
};

type StreamMessage =
  | { type: "sample"; time_s: number; voltage_v: number; current_a: number }
  | { type: "complete"; result: Simulation }
  | { type: "error"; message: string };

type Page = "overview" | "digital-twin" | "experiments" | "reports" | "model";

const initialConfig: Config = {
  nominal_power_w: 500,
  ac_voltage_rms_v: 230,
  line_frequency_hz: 50,
  voltage_sag_percent: 0,
  input_phase_deg: 0,
  resonant_frequency_hz: 85000,
  operating_frequency_hz: 85000,
  primary_inductance_h: 200e-6,
  secondary_inductance_h: 200e-6,
  primary_resistance_ohm: 0.18,
  secondary_resistance_ohm: 0.18,
  coupling_at_reference: 0.25,
  reference_gap_mm: 120,
  air_gap_mm: 120,
  coil_radius_mm: 150,
  lateral_misalignment_mm: 0,
  angular_misalignment_deg: 0,
  equivalent_drive_limit_rms_v: 180,
  battery_nominal_voltage_v: 96,
  battery_max_charge_voltage_v: 109.2,
  battery_capacity_ah: 50,
  battery_initial_soc: 0.45,
  battery_internal_resistance_ohm: 0.15,
  battery_cc_current_a: 15,
  current_loop_bandwidth_hz: 1200,
  startup_ramp_ms: 50,
  simulation_duration_s: 1800,
  battery_samples: 361,
  waveform_cycles: 6,
  waveform_samples_per_cycle: 256,
};

const navItems: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Simulation", icon: LayoutDashboard },
  { id: "digital-twin", label: "3D digital twin", icon: Radio },
  { id: "experiments", label: "Experiments", icon: FlaskConical },
  { id: "reports", label: "Reports & data", icon: ArrowDownToLine },
  { id: "model", label: "Model boundary", icon: BookOpen },
];

const number = (value: unknown, digits = 2) =>
  typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "—";

function MetricCard({
  label,
  value,
  unit,
  icon: Icon,
  accent = "blue",
}: {
  label: string;
  value: string;
  unit: string;
  icon: typeof Activity;
  accent?: string;
}) {
  return (
    <div className={`metric-card ${accent}`}>
      <div className="metric-icon"><Icon size={17} /></div>
      <span className="metric-label">{label}</span>
      <div className="metric-value">{value}<small>{unit}</small></div>
    </div>
  );
}

function Field({
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="field">
      <span>{label}<small>{unit}</small></span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function PlotPanel({
  title,
  subtitle,
  data,
  height = 260,
  xLabel = "Time (s)",
  yLabel = "Value",
}: {
  title: string;
  subtitle: string;
  data: { x: number[]; y: number[]; name: string; color: string }[];
  height?: number;
  xLabel?: string;
  yLabel?: string;
}) {
  return (
    <section className="panel plot-panel">
      <div className="panel-head">
        <div><h3>{title}</h3><p>{subtitle}</p></div>
        <button className="icon-button" title="Interactive chart"><ChartNoAxesCombined size={16} /></button>
      </div>
      <Suspense fallback={<div className="chart-loading">Loading interactive chart engine…</div>}>
        <Plot
          data={data.map((trace) => ({
            x: trace.x,
            y: trace.y,
            name: trace.name,
            type: "scatter" as const,
            mode: "lines" as const,
            line: { color: trace.color, width: 2 },
          }))}
          layout={{
            autosize: true,
            height,
            margin: { l: 56, r: 14, t: 12, b: 40 },
            paper_bgcolor: "rgba(0,0,0,0)",
            plot_bgcolor: "rgba(0,0,0,0)",
            font: { color: "#687887", size: 12, family: "Segoe UI, sans-serif" },
            legend: { orientation: "h", y: -0.22, x: 0, font: { size: 12 } },
            xaxis: { gridcolor: "#e7ebef", zerolinecolor: "#d8dfe5", linecolor: "#d8dfe5", title: { text: xLabel, font: { size: 12, color: "#536575" } } },
            yaxis: { gridcolor: "#e7ebef", zerolinecolor: "#d8dfe5", linecolor: "#d8dfe5", title: { text: yLabel, font: { size: 12, color: "#536575" } } },
            showlegend: data.length > 1,
          }}
          config={{ displaylogo: false, responsive: true, modeBarButtonsToRemove: ["lasso2d", "select2d"] }}
          useResizeHandler
          style={{ width: "100%" }}
        />
      </Suspense>
    </section>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("overview");
  const [config, setConfig] = useState<Config>(initialConfig);
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [sweep, setSweep] = useState<{ axis: string; points: { x: number; power_w: number; efficiency_percent: number; coupling: number; power_factor: number }[] } | null>(null);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [catalog, setCatalog] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [apiStatus, setApiStatus] = useState("Connecting");
  const [streamStatus, setStreamStatus] = useState("Idle");

  const update = useCallback(<K extends keyof Config>(key: K, value: Config[K]) => {
    setConfig((current) => ({ ...current, [key]: value }));
  }, []);

  const loadExperiments = useCallback(async () => {
    try {
      const response = await fetch("/api/experiments");
      if (response.ok) setExperiments(await response.json() as Experiment[]);
    } catch {
      setApiStatus("Offline");
    }
  }, []);

  useEffect(() => {
    fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) throw new Error("Backend unavailable");
        setApiStatus("Online");
      })
      .catch(() => setApiStatus("Offline"));
    fetch("/api/experiments/catalog")
      .then((response) => response.json())
      .then((items: Experiment[]) => setCatalog(items))
      .catch(() => setCatalog([]));
    void loadExperiments();
  }, [loadExperiments]);

  const run = useCallback(async (nextConfig = config) => {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextConfig),
      });
      const payload = await response.json() as Simulation | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail ?? "Simulation failed" : "Simulation failed");
      setSimulation(payload as Simulation);
      setSweep(null);
      setApiStatus("Online");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Simulation request failed");
      setApiStatus("Offline");
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    void run(initialConfig);
  }, []);

  const saveExperiment = async () => {
    if (!simulation) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: `WPT run ${new Date().toLocaleString()}`, config }),
      });
      const payload = await response.json() as { detail?: string; id?: number };
      if (!response.ok) throw new Error(payload.detail ?? "Could not save experiment");
      setNotice(`Experiment #${payload.id} saved.`);
      await loadExperiments();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save experiment");
    } finally {
      setLoading(false);
    }
  };

  const runExperiment = async (item: Experiment) => {
    if (!item.slug) return;
    if (item.available === false) {
      setNotice(item.description ?? "This experiment is unavailable for the current model.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/experiments/run/${item.slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const payload = await response.json() as { detail?: string; result?: Simulation };
      if (!response.ok) throw new Error(payload.detail ?? "Experiment failed");
      if (payload.result) setSimulation(payload.result);
      setNotice(`${item.name} complete; saved as experiment #${(payload as { id?: number }).id ?? "—"}.`);
      setPage("overview");
      await loadExperiments();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Experiment failed");
    } finally {
      setLoading(false);
    }
  };

  const runSweep = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/sweep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config, axis: "air_gap_mm", start: 60, stop: 300, points: 25 }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail ?? "Sweep failed");
      setSweep(payload);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sweep failed");
    } finally {
      setLoading(false);
    }
  };

  const optimize = async () => {
    setOptimizing(true);
    setError("");
    try {
      const response = await fetch("/api/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail ?? "Optimization failed");
      const result = payload.simulation as Simulation;
      setConfig(result.config);
      setSimulation(result);
      setNotice(`Search complete: ${number(payload.frequency_hz / 1000, 2)} kHz maximizes modelled link efficiency.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Optimization failed");
    } finally {
      setOptimizing(false);
    }
  };

  const streamPreview = () => {
    setStreamStatus("Connecting");
    const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/simulate`);
    socket.onopen = () => {
      setStreamStatus("Streaming");
      socket.send(JSON.stringify(config));
    };
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data) as StreamMessage;
      if (message.type === "complete") {
        setSimulation(message.result);
        setStreamStatus("Complete");
        socket.close();
      } else if (message.type === "error") {
        setStreamStatus("Failed");
        setError(message.message);
        socket.close();
      }
    };
    socket.onerror = () => setStreamStatus("Failed");
  };

  const metrics = simulation?.metrics;
  const scenePowerW = typeof metrics?.wireless_received_power_w === "number"
    ? metrics.wireless_received_power_w
    : config.nominal_power_w;
  const voltagePlot = useMemo(() => simulation ? [
    { x: simulation.waveforms.ac_time_s, y: simulation.waveforms.ac_voltage_v, name: "Input voltage", color: "#36bffa" },
  ] : [], [simulation]);
  const currentPlot = useMemo(() => simulation ? [
    { x: simulation.waveforms.ac_time_s, y: simulation.waveforms.ac_current_reference_a, name: "Current reference", color: "#7c8da0" },
    { x: simulation.waveforms.ac_time_s, y: simulation.waveforms.ac_current_a, name: "Tracked input current", color: "#52e0c4" },
  ] : [], [simulation]);
  const batteryPlot = useMemo(() => simulation ? [
    { x: simulation.waveforms.battery_time_s, y: simulation.waveforms.battery_current_a, name: "Charge current", color: "#b28cff" },
    { x: simulation.waveforms.battery_time_s, y: simulation.waveforms.battery_soc.map((value) => value * 100), name: "SOC × 100", color: "#52e0c4" },
  ] : [], [simulation]);
  const gapPlot = useMemo(() => sweep ? [
    { x: sweep.points.map((point) => point.x), y: sweep.points.map((point) => point.power_w), name: "Received power", color: "#36bffa" },
  ] : [], [sweep]);

  const download = (href: string) => {
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.click();
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Zap size={19} fill="currentColor" /></div>
          <div><strong>WPT<span>-PFC</span> PROJECT</strong><small>ENGINEERING SIMULATOR</small></div>
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${page === id ? "active" : ""}`} onClick={() => setPage(id)}>
              <Icon size={17} /><span>{label}</span>{id === "overview" && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="status-card">
            <div className={`status-dot ${apiStatus === "Online" ? "online" : ""}`} />
            <div><strong>Simulation API</strong><small>{apiStatus}</small></div>
          </div>
          <div className="user-card"><div className="avatar">WP</div><div><strong>WIRELESS CHARGING PROJECT</strong><small>ENGINEERING SIMULATOR</small></div><Settings2 size={16} /></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>WPT-PFC PROJECT</span><b>/</b>{navItems.find((item) => item.id === page)?.label}</div>
          <div className="topbar-actions">
            <span className="model-badge"><span /> REDUCED-ORDER MODEL</span>
            <button className="icon-button" title="Safety notice"><ShieldAlert size={17} /></button>
            <button className="icon-button" title="About"><CircleHelp size={17} /></button>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">ENGINEERING WORKSPACE · MODEL {simulation?.model_id ?? "LOADING"}</p>
              <h1>{page === "overview" ? "Wireless charging simulation" : navItems.find((item) => item.id === page)?.label}</h1>
              <p className="subheading">Single-stage PFC-WPT system-level equivalent · simulated electrical quantities only</p>
            </div>
            <div className="heading-actions">
              <button className="secondary-button" onClick={streamPreview}><Waves size={16} /> Live stream <span className="stream-state">{streamStatus}</span></button>
              <button className="primary-button" onClick={() => void run()} disabled={loading}>
                {loading ? <LoaderCircle className="spin" size={16} /> : <Play size={16} fill="currentColor" />}
                {loading ? "Simulating" : "Run simulation"}
              </button>
            </div>
          </div>

          <div className="notice warning">
            <ShieldAlert size={17} />
            <div><strong>Simulation boundary</strong><span>Reduced-order equivalent model only. The exact switching topology and ngspice model are unavailable pending primary circuit-state verification. No physical hardware is connected.</span></div>
            <button className="text-button" onClick={() => setPage("model")}>Details</button>
          </div>
          {error && <div className="notice error"><ShieldAlert size={17} /><span>{error}</span></div>}
          {notice && <div className="notice success"><Activity size={17} /><span>{notice}</span><button className="close-button" onClick={() => setNotice("")}>×</button></div>}

          {page === "overview" && (
            <>
              <div className="metric-grid">
                <MetricCard label="Grid active power" value={number(metrics?.grid_active_power_w)} unit="W" icon={Zap} />
                <MetricCard label="True power factor" value={number(metrics?.power_factor, 3)} unit="PF" icon={Gauge} accent="teal" />
                <MetricCard label="Input current THD" value={number(metrics?.current_thd_percent, 2)} unit="%" icon={Activity} accent="violet" />
                <MetricCard label="Wireless link efficiency" value={number(typeof metrics?.wireless_link_efficiency === "number" ? metrics.wireless_link_efficiency * 100 : null, 1)} unit="%" icon={Radio} accent="green" />
                <MetricCard label="Battery charge current" value={number(metrics?.battery_current_a)} unit="A" icon={BatteryCharging} accent="violet" />
                <MetricCard label="Battery state of charge" value={number(typeof metrics?.battery_soc === "number" ? metrics.battery_soc * 100 : null, 1)} unit="%" icon={Gauge} accent="green" />
              </div>

              <div className="lab-grid">
                <section className="panel controls-panel">
                  <div className="panel-head"><div><h3>Operating parameters</h3><p>Validated server-side before every run</p></div><Settings2 size={17} /></div>
                  <div className="control-section">
                    <div className="section-title"><Zap size={14} /> Grid & power stage</div>
                    <label className="field"><span>Nominal power<small>W</small></span>
                      <select value={config.nominal_power_w} onChange={(event) => update("nominal_power_w", Number(event.target.value) as Config["nominal_power_w"])}>
                        <option value={250}>250 W</option><option value={500}>500 W</option><option value={1000}>1000 W</option>
                      </select>
                    </label>
                    <Field label="AC voltage" unit="V RMS" value={config.ac_voltage_rms_v} min={80} max={265} step={1} onChange={(value) => update("ac_voltage_rms_v", value)} />
                    <Field label="Voltage sag" unit="%" value={config.voltage_sag_percent} min={0} max={30} step={1} onChange={(value) => update("voltage_sag_percent", value)} />
                    <Field label="Current-loop bandwidth" unit="Hz" value={config.current_loop_bandwidth_hz} min={50} max={20000} step={50} onChange={(value) => update("current_loop_bandwidth_hz", value)} />
                  </div>
                  <div className="control-section">
                    <div className="section-title"><Waves size={14} /> Resonant wireless link</div>
                    <Field label="Operating frequency" unit="kHz" value={config.operating_frequency_hz / 1000} min={30} max={200} step={0.5} onChange={(value) => update("operating_frequency_hz", value * 1000)} />
                    <Field label="Air gap" unit="mm" value={config.air_gap_mm} min={10} max={1000} step={5} onChange={(value) => update("air_gap_mm", value)} />
                    <Field label="Lateral misalignment" unit="mm" value={config.lateral_misalignment_mm} min={0} max={1000} step={5} onChange={(value) => update("lateral_misalignment_mm", value)} />
                    <Field label="Angular misalignment" unit="deg" value={config.angular_misalignment_deg} min={0} max={90} step={1} onChange={(value) => update("angular_misalignment_deg", value)} />
                    <Field label="Reference coupling" unit="k" value={config.coupling_at_reference} min={0} max={0.8} step={0.01} onChange={(value) => update("coupling_at_reference", value)} />
                  </div>
                  <div className="control-section">
                    <div className="section-title"><BatteryCharging size={14} /> Battery CC-CV</div>
                    <Field label="Initial SOC" unit="%" value={config.battery_initial_soc * 100} min={0} max={100} step={1} onChange={(value) => update("battery_initial_soc", value / 100)} />
                    <Field label="CC current limit" unit="A" value={config.battery_cc_current_a} min={0} max={100} step={0.5} onChange={(value) => update("battery_cc_current_a", value)} />
                    <Field label="Simulation duration" unit="min" value={config.simulation_duration_s / 60} min={1} max={1440} step={1} onChange={(value) => update("simulation_duration_s", value * 60)} />
                  </div>
                  <div className="control-footer">
                    <button className="secondary-button full" onClick={() => setConfig(initialConfig)}><RefreshCw size={15} /> Reset defaults</button>
                    <button className="primary-button full" onClick={() => void run()} disabled={loading}><Play size={14} /> Run with these values</button>
                  </div>
                </section>

                <div className="visual-column">
                  <section className="panel scene-panel">
                    <div className="panel-head"><div><h3>Wireless charging digital twin</h3><p>Procedural scene · field effects are illustrative</p></div><button className="text-button" onClick={() => setPage("digital-twin")}>Expand</button></div>
                    <div className="scene-wrap"><WirelessScene gapMm={config.air_gap_mm} offsetMm={config.lateral_misalignment_mm} tiltDeg={config.angular_misalignment_deg} powerW={scenePowerW} /></div>
                    <div className="scene-stats"><span><i className="legend-dot cyan" /> Coupling estimate <b>{number(metrics?.estimated_coupling, 3)}</b></span><span><i className="legend-dot violet" /> Transfer <b>{number(metrics?.wireless_received_power_w)} W</b></span></div>
                  </section>
                  <div className="chart-grid">
                    <PlotPanel title="AC input voltage" subtitle="Simulated grid waveform" data={voltagePlot} height={220} xLabel="Time (s)" yLabel="Voltage (V)" />
                    <PlotPanel title="PFC current tracking" subtitle="Reference vs equivalent loop response" data={currentPlot} height={220} xLabel="Time (s)" yLabel="Current (A)" />
                  </div>
                  <div className="chart-grid">
                    <PlotPanel title="Air-gap power sweep" subtitle={sweep ? "Recomputed model output across gap values" : "Run a parameter sweep to populate"} data={gapPlot} height={220} xLabel="Air gap (mm)" yLabel="Received power (W)" />
                    <PlotPanel title="Battery CC-CV profile" subtitle="Charge current and state of charge" data={batteryPlot} height={220} xLabel="Time (s)" yLabel="Current (A) / SOC (%)" />
                  </div>
                  <section className="panel quick-actions">
                    <div><h3>Engineering actions</h3><p>Each action runs the same validated backend model.</p></div>
                    <div className="action-row">
                      <button className="secondary-button" onClick={() => void runSweep()} disabled={loading}><ChartNoAxesCombined size={15} /> Air-gap sweep</button>
                      <button className="secondary-button" onClick={() => void optimize()} disabled={optimizing}><Sparkles size={15} /> {optimizing ? "Optimizing" : "Optimize frequency"}</button>
                      <button className="secondary-button" onClick={() => void saveExperiment()} disabled={!simulation || loading}><Save size={15} /> Save experiment</button>
                    </div>
                  </section>
                </div>
              </div>
            </>
          )}

          {page === "digital-twin" && (
            <section className="panel expanded-scene">
              <div className="panel-head"><div><h3>EV wireless charging scene</h3><p>Adjust air gap and coil alignment in the simulation controls.</p></div><span className="model-badge"><span /> PROCEDURAL GEOMETRY</span></div>
              <div className="scene-large"><WirelessScene gapMm={config.air_gap_mm} offsetMm={config.lateral_misalignment_mm} tiltDeg={config.angular_misalignment_deg} powerW={scenePowerW} /></div>
              <div className="twin-controls">
                <Field label="Air gap" unit="mm" value={config.air_gap_mm} min={10} max={1000} step={5} onChange={(value) => update("air_gap_mm", value)} />
                <Field label="Lateral misalignment" unit="mm" value={config.lateral_misalignment_mm} min={0} max={1000} step={5} onChange={(value) => update("lateral_misalignment_mm", value)} />
                <Field label="Tilt" unit="deg" value={config.angular_misalignment_deg} min={0} max={90} step={1} onChange={(value) => update("angular_misalignment_deg", value)} />
                <button className="primary-button" onClick={() => void run()} disabled={loading}><Play size={14} /> Recalculate coupling & power</button>
              </div>
              <div className="notice info"><CircleHelp size={16} /><span>Field lines and animated flow are illustrative. Coupling uses an uncalibrated geometry approximation, not a validated electromagnetic field solver.</span></div>
            </section>
          )}

          {page === "experiments" && (
            <section className="panel">
              <div className="panel-head"><div><h3>Reproducible experiment library</h3><p>15 parameterized scenarios. Outputs are calculated by the backend model.</p></div><FlaskConical size={18} /></div>
              <div className="experiment-grid">
                {catalog.map((item) => (
                  <article className={`experiment-card ${item.available === false ? "disabled" : ""}`} key={item.slug}>
                    <div className="experiment-icon"><Cpu size={17} /></div>
                    <h4>{item.name}</h4>
                    <p>{item.description}</p>
                    <button className="text-button" disabled={item.available === false || loading} onClick={() => void runExperiment(item)}>
                      {item.available === false ? "Unavailable" : "Run & save"} {!item.available && <span>→</span>}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}

          {page === "reports" && (
            <section className="panel">
              <div className="panel-head"><div><h3>Saved experiments</h3><p>Download computed CSV data and PDF summary reports.</p></div><button className="icon-button" onClick={() => void loadExperiments()} title="Refresh"><RefreshCw size={16} /></button></div>
              {experiments.length === 0 ? <div className="empty-state"><FlaskConical size={26} /><h3>No saved runs yet</h3><p>Run a simulation and select “Save experiment” to store the input configuration and computed results.</p></div> :
                <div className="table-wrap"><table><thead><tr><th>Experiment</th><th>Created</th><th>Model version</th><th>Downloads</th></tr></thead><tbody>
                  {experiments.map((item) => <tr key={item.id}><td><strong>#{item.id} · {item.name}</strong></td><td>{new Date(item.created_at).toLocaleString()}</td><td><code>{item.model_id}</code></td><td><button className="download-button" onClick={() => download(`/api/experiments/${item.id}/csv`)}>CSV</button><button className="download-button" onClick={() => download(`/api/experiments/${item.id}/report`)}>PDF</button></td></tr>)}
                </tbody></table></div>}
            </section>
          )}

          {page === "model" && (
            <div className="model-page">
              <section className="panel">
                <div className="panel-head"><div><h3>Model definition & validation boundary</h3><p>What this prototype computes—and what it deliberately does not claim.</p></div><BookOpen size={18} /></div>
                <div className="model-copy">
                  <h4>Computed in this build</h4>
                  <ul><li>AC source waveform and closed-loop equivalent input-current tracking with measured RMS, real power, true PF, and harmonic spectrum.</li>
                    <li>Series-series compensated coupled-coil phasor solution using mutual inductance and complex impedance.</li>
                    <li>Air-gap and misalignment coupling estimate using an explicitly uncalibrated dipole-style geometry relationship.</li>
                    <li>Battery CC-CV equivalent with internal resistance, SOC integration, and drive-limit handling.</li>
                    <li>Frequency/air-gap sweeps, bounded frequency optimization, experiment persistence, CSV export, PDF reports, and WebSocket waveform streaming.</li></ul>
                  <h4>Not verified or included</h4>
                  <ul><li>Topology-specific four-switch/four-diode commutation states, semiconductor stress/loss calculations, PWM, or switching ripple.</li>
                    <li>ngspice netlist or averaged-versus-switched validation. These are unavailable until the primary source circuit and switching description are verified.</li>
                    <li>Calibrated electromagnetic coupling, thermal/EMI/foreign-object analysis, hardware results, or grid-code certification.</li>
                    <li>Converter losses are excluded (ideal power stage); only coil copper and battery internal-resistance losses are calculated.</li></ul>
                  <div className="notice warning"><ShieldAlert size={17} /><span>Do not connect this application to mains or physical charging hardware. It is software-only and provides no electrical safety certification.</span></div>
                </div>
              </section>
              <section className="panel">
                <div className="panel-head"><div><h3>Topology research artifacts</h3><p>Source-backed decision record.</p></div><BookOpen size={18} /></div>
                <div className="doc-links">
                  <a href="/research/literature_review.md" target="_blank" rel="noreferrer">Literature review</a>
                  <a href="/research/topology_comparison.md" target="_blank" rel="noreferrer">Topology comparison</a>
                  <a href="/research/topology_selection.md" target="_blank" rel="noreferrer">Topology selection & gate</a>
                </div>
              </section>
            </div>
          )}

          <footer className="footer">
            <span>WPT-PFC PROJECT · software simulation</span>
            <span><i className="status-dot online" /> API {apiStatus} · WebSocket {streamStatus}</span>
            <span>Not a physical charger</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
