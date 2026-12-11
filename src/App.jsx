import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Mic, MicOff, Send, Trash2, Play, Pause, RotateCcw, Octagon,
  Sparkles, CheckCircle2, AlertTriangle, XCircle, ArrowRight, Activity,
  Boxes, Eye, RefreshCw, Cpu, Layers, Terminal, Search, Download,
  Volume2, Compass, ShieldCheck, ChevronRight, Zap, ZoomIn, ZoomOut
} from 'lucide-react';

export default function App() {
  // API Base URL (if accessed via Vite port 5173, talk directly to backend port 8000)
  const apiBase = typeof window !== 'undefined' && window.location.port === '5173' ? 'http://127.0.0.1:8000' : '';

  // Connection and telemetry
  const [connected, setConnected] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const [telemetry, setTelemetry] = useState(null);
  const [systemStatus, setSystemStatus] = useState({
    gemini: { connected: false, model: 'gemini-3.6-flash' },
    simulation: { paused: false, speed: 1.0 },
    whisper: { available: true }
  });

  // Voice & command input
  const [commandInput, setCommandInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);

  // Gemini Brain pipeline (8 stages)
  const [currentStage, setCurrentStage] = useState(0); // 0 = idle, 1..8
  const [pipelineData, setPipelineData] = useState({
    command: '',
    plan: [],
    model: 'gemini-3.6-flash',
    source: 'Gemini 3.6 Flash',
    feedback: '',
    outcome: '',
    details: []
  });

  // Action pipeline
  const [activeSteps, setActiveSteps] = useState([]);
  const [isExecuting, setIsExecuting] = useState(false);

  // Feedback & verification
  const [lastFeedback, setLastFeedback] = useState(null);

  // History & logs
  const [history, setHistory] = useState([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);

  const [logs, setLogs] = useState([]);
  const [logFilter, setLogFilter] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [autoScrollLogs, setAutoScrollLogs] = useState(true);

  // Camera settings
  const [activePreset, setActivePreset] = useState('isometric');
  const [camYaw, setCamYaw] = useState(45);
  const [camPitch, setCamPitch] = useState(-35);
  const [camDistance, setCamDistance] = useState(0.95);

  // Simulation controls
  const [simSpeed, setSimSpeed] = useState(1.0);
  const [simPaused, setSimPaused] = useState(false);

  // Web Speech API ref & Canvas ref
  const recognitionRef = useRef(null);
  const waveCanvasRef = useRef(null);
  const radarCanvasRef = useRef(null);
  const logContainerRef = useRef(null);
  const wsRef = useRef(null);

  // -------------------------------------------------------------
  // WEBSOCKET & INITIAL DATA SETUP
  // -------------------------------------------------------------
  useEffect(() => {
    // Check Web Speech API support
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
    }

    // API Base URL (if accessed via Vite port 5173, talk directly to backend port 8000)
    const apiBase = window.location.port === '5173' ? 'http://127.0.0.1:8000' : '';

    // Connect WebSocket
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsHost = window.location.port === '5173' ? '127.0.0.1:8000' : window.location.host;
    const wsUrl = `${protocol}//${wsHost}/ws/events`;
    
    function connectWS() {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        console.log('Connected to AI Robotic Arm Control Center WebSocket');
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          handleWebSocketMessage(payload);
        } catch (e) {
          console.error('WS Parse Error', e);
        }
      };

      ws.onclose = () => {
        setConnected(false);
        // Reconnect after 3 seconds
        setTimeout(connectWS, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connectWS();

    // Fetch initial status and history
    fetch(`${apiBase}/api/status`)
      .then(r => r.json())
      .then(d => setSystemStatus(d))
      .catch(() => {});

    fetch(`${apiBase}/api/history`)
      .then(r => r.json())
      .then(d => setHistory(d))
      .catch(() => {});

    fetch(`${apiBase}/api/logs`)
      .then(r => r.json())
      .then(d => setLogs(d))
      .catch(() => {});

    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  // -------------------------------------------------------------
  // WEBSOCKET EVENT DISPATCHER
  // -------------------------------------------------------------
  function handleWebSocketMessage(msg) {
    switch (msg.type) {
      case 'CONNECTED':
        if (msg.data) {
          if (msg.data.history) setHistory(msg.data.history);
          if (msg.data.logs) setLogs(msg.data.logs);
        }
        break;

      case 'TELEMETRY':
        setTelemetry(msg.data);
        if (msg.data.paused !== undefined) setSimPaused(msg.data.paused);
        if (msg.data.sim_speed !== undefined) setSimSpeed(msg.data.sim_speed);
        if (msg.data.task_info) {
          setIsExecuting(msg.data.task_info.is_busy);
        }
        break;

      case 'PIPELINE_STAGE':
        setCurrentStage(msg.data.stage_index);
        setPipelineData(prev => ({
          ...prev,
          command: msg.data.command || prev.command,
          plan: msg.data.plan || prev.plan,
          model: msg.data.model || prev.model,
          source: msg.data.source || prev.source,
          feedback: msg.data.feedback || prev.feedback,
          outcome: msg.data.outcome || prev.outcome,
          details: msg.data.details || prev.details
        }));

        if (msg.data.stage_index === 4 && msg.data.plan) {
          // Initialize action steps
          setActiveSteps(msg.data.plan.map((s, idx) => ({
            id: idx + 1,
            action: s.action,
            args: s.args,
            status: 'Pending',
            duration: 0
          })));
        }
        break;

      case 'ACTION_STEP_UPDATE':
        setActiveSteps(prev => {
          const updated = [...prev];
          const idx = msg.data.step_index - 1;
          if (updated[idx]) {
            updated[idx] = {
              ...updated[idx],
              status: msg.data.status,
              message: msg.data.message,
              duration: msg.data.duration || updated[idx].duration
            };
          }
          return updated;
        });
        break;

      case 'TASK_FINISHED':
        setLastFeedback(msg.data);
        setHistory(prev => [msg.data, ...prev.slice(0, 99)]);
        setIsExecuting(false);
        setCurrentStage(8);
        break;

      default:
        break;
    }
  }

  // Auto-scroll logs
  useEffect(() => {
    if (autoScrollLogs && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScrollLogs]);

  // -------------------------------------------------------------
  // RADAR CANVAS RENDERING (TOP-DOWN WORKSPACE VIEW)
  // -------------------------------------------------------------
  useEffect(() => {
    const canvas = radarCanvasRef.current;
    if (!canvas || !telemetry) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Coordinate mapping: Table workspace X: 0.1..0.6, Y: -0.35..0.35
    // Map to canvas: X goes vertically (bottom to top), Y goes horizontally (left to right)
    function toCanvas(x, y) {
      const cx = w / 2 + (y / 0.40) * (w / 2.3);
      const cy = h - 25 - ((x - 0.05) / 0.65) * (h - 50);
      return { cx, cy };
    }

    // Draw grid lines
    ctx.strokeStyle = 'rgba(56, 103, 255, 0.15)';
    ctx.lineWidth = 1;
    for (let r = 50; r <= 150; r += 35) {
      ctx.beginPath();
      ctx.arc(w / 2, h - 20, r, Math.PI, 2 * Math.PI);
      ctx.stroke();
    }

    // Grid crosshair
    ctx.beginPath();
    ctx.moveTo(w / 2, 20);
    ctx.lineTo(w / 2, h - 20);
    ctx.stroke();

    // Robot base at center bottom
    ctx.fillStyle = '#6366F1';
    ctx.beginPath();
    ctx.arc(w / 2, h - 20, 10, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ROBOT BASE', w / 2, h - 6);

    // End effector if available
    if (telemetry.end_effector) {
      const ee = toCanvas(telemetry.end_effector[0], telemetry.end_effector[1]);
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(ee.cx, ee.cy, 6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#F472B6';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Arm line from base to EE
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.4)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(w / 2, h - 20);
      ctx.lineTo(ee.cx, ee.cy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw cubes
    const colorMap = {
      'red cube': '#EF4444',
      'green cube': '#10B981',
      'blue cube': '#3B82F6',
      'yellow cube': '#FBBF24'
    };

    if (telemetry.objects) {
      Object.entries(telemetry.objects).forEach(([name, data]) => {
        const [x, y, z] = data.coords;
        const pt = toCanvas(x, y);
        const col = colorMap[name] || '#94A3B8';

        // Outer glow
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = data.status === 'Grasped' ? 15 : 6;

        ctx.beginPath();
        ctx.roundRect(pt.cx - 7, pt.cy - 7, 14, 14, 3);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Label
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        const shortName = name.replace(' cube', '').toUpperCase();
        ctx.fillText(shortName, pt.cx, pt.cy - 10);
      });
    }
  }, [telemetry]);

  // -------------------------------------------------------------
  // SOUND WAVE ANIMATION FOR RECORDING
  // -------------------------------------------------------------
  useEffect(() => {
    let animId;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let phase = 0;
    function renderWave() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const w = canvas.width;
      const h = canvas.height;
      const mid = h / 2;

      if (isListening) {
        ctx.lineWidth = 2.5;
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, '#3867FF');
        grad.addColorStop(0.5, '#21D4FD');
        grad.addColorStop(1, '#F472B6');
        ctx.strokeStyle = grad;

        ctx.beginPath();
        for (let x = 0; x < w; x++) {
          const amp = Math.sin((x * 0.05) + phase) * Math.sin(phase * 1.5) * (h / 3);
          const y = mid + amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        phase += 0.12;
      } else {
        // Flat peaceful line
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, mid);
        ctx.lineTo(w, mid);
        ctx.stroke();
      }

      animId = requestAnimationFrame(renderWave);
    }

    renderWave();
    return () => cancelAnimationFrame(animId);
  }, [isListening]);

  // -------------------------------------------------------------
  // SPEECH RECOGNITION HANDLERS
  // -------------------------------------------------------------
  function toggleListening() {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }

  function startListening() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognitionRef.current = recognition;
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
          setIsListening(true);
          setTranscript('Listening... Speak now!');
        };

        recognition.onresult = (event) => {
          let interimText = '';
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalText += event.results[i][0].transcript;
            } else {
              interimText += event.results[i][0].transcript;
            }
          }
          const text = finalText || interimText;
          setTranscript(text);
          setCommandInput(text);
        };

        recognition.onerror = (e) => {
          console.error('Speech error', e);
          setIsListening(false);
          setTranscript(`Voice recognition error: ${e.error}. Type command manually.`);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognition.start();
      } catch (err) {
        console.error('Web Speech failed', err);
        triggerHostMicFallback();
      }
    } else {
      triggerHostMicFallback();
    }
  }

  function stopListening() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }
    setIsListening(false);
  }

  // Fallback to PC host microphone via sounddevice + Whisper
  async function triggerHostMicFallback() {
    setIsListening(true);
    setTranscript('Recording on PC microphone via Whisper (3.5s)...');
    try {
      const res = await fetch(`${apiBase}/api/voice/listen`, { method: 'POST' });
      const data = await res.json();
      if (data.text) {
        setTranscript(data.text);
        setCommandInput(data.text);
      } else {
        setTranscript('No speech detected. Please try typing.');
      }
    } catch (e) {
      setTranscript('Could not connect to microphone. You can type commands manually below.');
    } finally {
      setIsListening(false);
    }
  }

  // -------------------------------------------------------------
  // COMMAND SUBMISSION
  // -------------------------------------------------------------
  async function submitCommand(cmdToSend) {
    const cmd = (cmdToSend || commandInput).trim();
    if (!cmd) return;
    if (isExecuting) {
      alert('A robot action is currently in progress. Please wait a few seconds or click Emergency Stop to cancel.');
      return;
    }

    setCurrentStage(1);
    setPipelineData({
      command: cmd,
      plan: [],
      model: systemStatus.gemini.model,
      source: 'Gemini 3.8 Flash',
      feedback: '',
      outcome: '',
      details: []
    });
    setActiveSteps([]);

    try {
      const res = await fetch(`${apiBase}/api/commands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.detail || 'Could not queue command');
        setIsExecuting(false);
        setCurrentStage(0);
      } else {
        setCommandInput('');
        setIsExecuting(true);
      }
    } catch (e) {
      alert('Error submitting command to server: ' + e.message);
      setIsExecuting(false);
      setCurrentStage(0);
    }
  }

  // -------------------------------------------------------------
  // SIMULATION & CAMERA CONTROLS
  // -------------------------------------------------------------
  async function setCameraPreset(preset) {
    setActivePreset(preset);
    await fetch(`${apiBase}/api/simulation/camera`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset })
    });
  }

  async function updateManualCamera(yaw, pitch, dist) {
    setCamYaw(yaw);
    setCamPitch(pitch);
    setCamDistance(dist);
    setActivePreset('custom');
    await fetch(`${apiBase}/api/simulation/camera`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ yaw, pitch, distance: dist })
    });
  }

  async function triggerSimControl(action, speedVal = null) {
    try {
      await fetch(`${apiBase}/api/simulation/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, speed: speedVal })
      });
      if (action === 'stop' || action === 'reset') {
        setIsExecuting(false);
        setCurrentStage(0);
      }
    } catch (e) {
      console.error('Simulation control error:', e);
    }
  }

  async function clearCommandHistory() {
    if (window.confirm('Are you sure you want to clear command history?')) {
      await fetch(`${apiBase}/api/history`, { method: 'DELETE' });
      setHistory([]);
    }
  }

  // -------------------------------------------------------------
  // METRIC COMPUTATIONS
  // -------------------------------------------------------------
  const totalCommands = history.length;
  const successfulTasks = history.filter(h => h.outcome === 'Success').length;
  const failedTasks = history.filter(h => h.outcome === 'Failed').length;
  const successRate = totalCommands > 0 ? Math.round((successfulTasks / totalCommands) * 100) : 100;
  const avgDuration = totalCommands > 0
    ? (history.reduce((acc, h) => acc + (h.duration || 0), 0) / totalCommands).toFixed(1)
    : '0.0';

  const stagesList = [
    { num: 1, title: 'Command Received', desc: 'Voice or typed natural language captured' },
    { num: 2, title: 'NL Interpreted', desc: 'Syntactic parsing & semantic intent resolution' },
    { num: 3, title: 'Objects & Targets Identified', desc: 'Correlating colored cubes with 3D table coordinates' },
    { num: 4, title: 'Action Plan Generated', desc: 'Gemini 3.6 Flash structured skill sequence' },
    { num: 5, title: 'Plan Validated', desc: 'Constraint limits, kinematics, safe workspace bounds' },
    { num: 6, title: 'Arm Actions Executed', desc: 'Real PyBullet inverse kinematics & gripper control' },
    { num: 7, title: 'Result Verified', desc: 'Ground-truth physics displacement & contact checking' },
    { num: 8, title: 'Feedback Generated', desc: 'Verified natural-language completion assessment' },
  ];

  const exampleChips = [
    'Pick up the red cube and place it near the blue cube.',
    'Place the red cube near the blue cube.',
    'Move the green cube to the left of the yellow cube.',
    'Pick up the blue cube and place it behind the red cube.',
    'Arrange all four cubes in a row.',
    'Move the yellow cube to the center of the workspace.',
    'Return the robotic arm to its home position.'
  ];

  return (
    <div className="app-container">
      {/* ============================================================ */}
      {/* A. HEADER & SYSTEM STATUS */}
      {/* ============================================================ */}
      <header className="header-bar">
        <div className="header-title-wrap">
          <div className="robot-logo-badge">
            <Bot size={30} />
          </div>
          <div>
            <h1 className="title-main">AI ROBOTICS CONTROL CENTER</h1>
            <p className="title-sub">
              <span>Voice Intelligence</span> •
              <span style={{ color: '#8B5CF6' }}>Gemini AI</span> •
              <span style={{ color: '#21D4FD' }}>PyBullet Simulation</span>
            </p>
          </div>
        </div>

        {/* Dynamic Status Badges */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div className="status-pill">
            <span className={`status-dot ${connected ? 'dot-green' : 'dot-red'}`} />
            <span>Backend: {connected ? 'Online' : 'Offline'}</span>
          </div>

          <div className="status-pill">
            <span className={`status-dot ${systemStatus.gemini.connected ? 'dot-green' : 'dot-orange'}`} />
            <Sparkles size={14} color="#8B5CF6" />
            <span>Gemini: {systemStatus.gemini.connected ? systemStatus.gemini.model : 'Offline (Rules)'}</span>
          </div>

          <div className="status-pill">
            <span className="status-dot dot-green" />
            <Boxes size={14} color="#3867FF" />
            <span>PyBullet: Active</span>
          </div>

          <div className="status-pill">
            <span className={`status-dot ${isListening ? 'dot-orange' : 'dot-blue'}`} />
            <Mic size={14} color={isListening ? '#FB923C' : '#64748B'} />
            <span>Mic: {isListening ? 'Listening' : (speechSupported ? 'Ready' : 'Fallback')}</span>
          </div>

          <div className="status-pill" style={{ background: isExecuting ? '#FEF3C7' : '#F1F5F9', borderColor: isExecuting ? '#F59E0B' : '#E2E8F0' }}>
            <Activity size={14} color={isExecuting ? '#D97706' : '#10B981'} />
            <span style={{ color: isExecuting ? '#D97706' : '#10B981', fontWeight: 700 }}>
              {isExecuting ? 'Robot Moving...' : 'Arm Idle'}
            </span>
          </div>

          <button className="btn-secondary" onClick={() => triggerSimControl('reset')} title="Reset Scene">
            <RotateCcw size={15} />
            <span>Reset Scene</span>
          </button>

          {isExecuting && (
            <button className="btn-danger" onClick={() => triggerSimControl('stop')} title="Emergency Stop">
              <Octagon size={15} />
              <span>Emergency Stop</span>
            </button>
          )}
        </div>
      </header>

      {/* ============================================================ */}
      {/* J. STATISTICS AND PERFORMANCE CARDS */}
      {/* ============================================================ */}
      <section className="stats-grid">
        <div className="stat-card" style={{ borderLeftColor: '#3867FF' }}>
          <div>
            <div className="stat-val">{totalCommands}</div>
            <div className="stat-lbl">Total Commands</div>
          </div>
          <div className="stat-icon" style={{ background: '#EFF6FF', color: '#3867FF' }}>
            <Layers size={22} />
          </div>
        </div>

        <div className="stat-card" style={{ borderLeftColor: '#10B981' }}>
          <div>
            <div className="stat-val" style={{ color: '#059669' }}>{successfulTasks}</div>
            <div className="stat-lbl">Successful Tasks</div>
          </div>
          <div className="stat-icon" style={{ background: '#ECFDF5', color: '#10B981' }}>
            <CheckCircle2 size={22} />
          </div>
        </div>

        <div className="stat-card" style={{ borderLeftColor: '#EF4444' }}>
          <div>
            <div className="stat-val" style={{ color: '#DC2626' }}>{failedTasks}</div>
            <div className="stat-lbl">Failed Tasks</div>
          </div>
          <div className="stat-icon" style={{ background: '#FEF2F2', color: '#EF4444' }}>
            <XCircle size={22} />
          </div>
        </div>

        <div className="stat-card" style={{ borderLeftColor: '#8B5CF6' }}>
          <div>
            <div className="stat-val" style={{ color: '#7C3AED' }}>{successRate}%</div>
            <div className="stat-lbl">Success Rate</div>
          </div>
          <div className="stat-icon" style={{ background: '#FAF5FF', color: '#8B5CF6' }}>
            <ShieldCheck size={22} />
          </div>
        </div>

        <div className="stat-card" style={{ borderLeftColor: '#FB923C' }}>
          <div>
            <div className="stat-val" style={{ fontSize: '18px', color: '#D97706' }}>
              {isExecuting ? 'Executing' : 'Standby'}
            </div>
            <div className="stat-lbl">Current Task State</div>
          </div>
          <div className="stat-icon" style={{ background: '#FFFBEB', color: '#D97706' }}>
            <Activity size={22} />
          </div>
        </div>

        <div className="stat-card" style={{ borderLeftColor: '#21D4FD' }}>
          <div>
            <div className="stat-val" style={{ color: '#0284C7' }}>{avgDuration}s</div>
            <div className="stat-lbl">Avg Execution Time</div>
          </div>
          <div className="stat-icon" style={{ background: '#F0F9FF', color: '#0284C7' }}>
            <Zap size={22} />
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/* MAIN CONTENT: SIMULATION VIEWPORT + VOICE/GEMINI STUDIO */}
      {/* ============================================================ */}
      <div className="main-grid">
        {/* B. LIVE PYBULLET SIMULATION PANEL */}
        <section className="card-navy" style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid #1E293B' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Compass size={18} color="#3867FF" />
              <h2 style={{ fontSize: '16px', fontWeight: 700, letterSpacing: '-0.2px' }}>
                PyBullet Live Environment Stream
              </h2>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="live-badge">
                <span className="status-dot dot-red" style={{ width: '6px', height: '6px' }} />
                LIVE SIMULATION
              </span>
              <span style={{ fontSize: '11px', color: '#64748B', fontFamily: 'monospace' }}>Full Arm View • 16:9 • 25 FPS</span>
            </div>
          </div>

          {/* Video Stream Container */}
          <div className="sim-viewport-wrap">
            {connected && !streamError ? (
              <img
                src={`${apiBase}/api/simulation/stream`}
                alt="PyBullet Live Simulation Feed"
                className="sim-video-feed"
                onError={() => {
                  setStreamError(true);
                  setTimeout(() => setStreamError(false), 4000);
                }}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: '30px', color: '#94A3B8' }}>
                <Bot size={48} color="#3867FF" style={{ margin: '0 auto 12px', opacity: 0.8 }} />
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#F8FAFC', marginBottom: '6px' }}>
                  {connected ? 'Initializing Camera Feed...' : 'Connecting to PyBullet Backend...'}
                </div>
                <div style={{ fontSize: '12px', color: '#64748B' }}>
                  Backend server is starting on <code>http://127.0.0.1:8000</code>
                </div>
              </div>
            )}

            {/* Overlay indicators */}
            <div className="viewport-overlay-top">
              <div style={{ background: 'rgba(15, 23, 42, 0.85)', backdropFilter: 'blur(8px)', padding: '5px 10px', borderRadius: '8px', fontSize: '11px', color: '#38BDF8', border: '1px solid #334155' }}>
                Franka Panda • 7-DOF Robotic Arm
              </div>
              <div style={{ background: 'rgba(15, 23, 42, 0.85)', backdropFilter: 'blur(8px)', padding: '5px 10px', borderRadius: '8px', fontSize: '11px', color: '#F8FAFC', border: '1px solid #334155' }}>
                Held: <span style={{ color: telemetry?.held_object ? '#34D399' : '#94A3B8', fontWeight: 700 }}>
                  {telemetry?.held_object || 'None'}
                </span>
              </div>
            </div>
          </div>

          {/* Camera Presets & Simulation Controls */}
          <div className="camera-controls-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#94A3B8', marginRight: '4px' }}>Camera:</span>
              <button
                className={`preset-btn ${activePreset === 'isometric' ? 'active' : ''}`}
                onClick={() => setCameraPreset('isometric')}
              >
                Default Isometric
              </button>
              <button
                className={`preset-btn ${activePreset === 'top_down' ? 'active' : ''}`}
                onClick={() => setCameraPreset('top_down')}
              >
                Top-Down
              </button>
              <button
                className={`preset-btn ${activePreset === 'front' ? 'active' : ''}`}
                onClick={() => setCameraPreset('front')}
              >
                Front View
              </button>
              <button
                className={`preset-btn ${activePreset === 'side' ? 'active' : ''}`}
                onClick={() => setCameraPreset('side')}
              >
                Side View
              </button>
              <button
                className="preset-btn"
                title="Zoom In"
                onClick={() => setCameraPreset('zoom_in')}
              >
                <ZoomIn size={12} />
                <span>Zoom +</span>
              </button>
              <button
                className="preset-btn"
                title="Zoom Out"
                onClick={() => setCameraPreset('zoom_out')}
              >
                <ZoomOut size={12} />
                <span>Zoom -</span>
              </button>
              <button
                className="preset-btn"
                title="Reset Camera View"
                onClick={() => setCameraPreset('default')}
              >
                <RotateCcw size={12} />
                <span>Reset View</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                className="preset-btn"
                style={{ borderColor: simPaused ? '#F59E0B' : '#334155', color: simPaused ? '#F59E0B' : '#94A3B8' }}
                onClick={() => triggerSimControl(simPaused ? 'resume' : 'pause')}
              >
                {simPaused ? <Play size={13} /> : <Pause size={13} />}
                <span>{simPaused ? 'Resume' : 'Pause'}</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: '#1E293B', padding: '3px 8px', borderRadius: '8px', border: '1px solid #334155' }}>
                <span style={{ fontSize: '11px', color: '#94A3B8' }}>Speed:</span>
                {[0.5, 1.0, 2.0].map(s => (
                  <button
                    key={s}
                    style={{
                      background: simSpeed === s ? '#3867FF' : 'transparent',
                      color: simSpeed === s ? 'white' : '#94A3B8',
                      border: 'none',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                    onClick={() => triggerSimControl('speed', s)}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: VOICE STUDIO + GEMINI AI BRAIN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* C. VOICE COMMAND STUDIO */}
          <section className="card-glass" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Volume2 size={18} color="#3867FF" />
                <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Voice Command Studio</h2>
              </div>
              <span className="status-pill" style={{ fontSize: '11px' }}>
                <span className={`status-dot ${isListening ? 'dot-orange' : 'dot-green'}`} />
                {isListening ? 'Listening Active' : 'Ready for Speech'}
              </span>
            </div>

            {/* Mic Button & Sound Wave */}
            <div className="mic-btn-container">
              <button
                className={`mic-button ${isListening ? 'recording' : ''}`}
                onClick={toggleListening}
                title={isListening ? 'Click to Stop Listening' : 'Click to Speak Command'}
              >
                {isListening ? <MicOff size={32} /> : <Mic size={32} />}
              </button>
              <canvas ref={waveCanvasRef} width={340} height={38} className="wave-canvas" />
              <div style={{ fontSize: '12px', fontWeight: 600, color: isListening ? '#EF4444' : '#64748B', marginTop: '6px' }}>
                {isListening ? 'Listening to voice command... Click again to stop.' : 'Click microphone to speak or type command below'}
              </div>
            </div>

            {/* Live Transcription / Input Field */}
            <div style={{ marginTop: '14px' }}>
              {transcript && (
                <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '10px', padding: '10px 14px', marginBottom: '10px', fontSize: '13px', color: '#1E40AF', fontStyle: 'italic' }}>
                  🗣️ "{transcript}"
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  placeholder='e.g., "Pick up the red cube and place it near the blue cube"'
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && submitCommand()}
                  style={{
                    flex: 1,
                    padding: '12px 14px',
                    borderRadius: '12px',
                    border: '1px solid #CBD5E1',
                    fontSize: '13px',
                    outline: 'none',
                    transition: 'border-color 0.2s',
                    background: 'white'
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#3867FF'}
                  onBlur={(e) => e.target.style.borderColor = '#CBD5E1'}
                />
                <button
                  className="btn-primary"
                  onClick={() => submitCommand()}
                  disabled={isExecuting || !commandInput.trim()}
                  style={{ opacity: isExecuting || !commandInput.trim() ? 0.6 : 1 }}
                >
                  <Send size={15} />
                  <span>{isExecuting ? 'Busy...' : 'Send'}</span>
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => { setCommandInput(''); setTranscript(''); }}
                  title="Clear text"
                >
                  <Trash2 size={15} />
                </button>
              </div>

              {/* Quick Command Chips */}
              <div style={{ marginTop: '12px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', marginBottom: '6px' }}>
                  Example Instructions:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {exampleChips.map((chip, i) => (
                    <button
                      key={i}
                      className="quick-chip"
                      onClick={() => {
                        setCommandInput(chip);
                        submitCommand(chip);
                      }}
                    >
                      <Sparkles size={11} color="#8B5CF6" />
                      <span>{chip}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* D. GEMINI AI BRAIN PANEL */}
          <section className="card-glass" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Cpu size={18} color="#8B5CF6" />
                <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Gemini AI Brain</h2>
              </div>
              <span className="status-pill" style={{ background: '#FAF5FF', borderColor: '#E9D5FF', color: '#7C3AED' }}>
                <Sparkles size={13} color="#8B5CF6" />
                <span>{pipelineData.model}</span>
              </span>
            </div>

            {/* 8-Stage Tracker */}
            <div className="stages-flow">
              {stagesList.map((stage) => {
                const isActive = currentStage === stage.num;
                const isDone = currentStage > stage.num;
                return (
                  <div
                    key={stage.num}
                    className={`stage-item ${isActive ? 'active' : ''} ${isDone ? 'completed' : ''}`}
                  >
                    <div className="stage-num">
                      {isDone ? <CheckCircle2 size={14} /> : stage.num}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: isActive ? '#6D28D9' : isDone ? '#065F46' : '#334155' }}>
                        {stage.title}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748B' }}>
                        {stage.desc}
                      </div>
                    </div>
                    {isActive && (
                      <span className="status-dot dot-orange" />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* ============================================================ */}
      {/* SECOND ROW: ACTION PIPELINE & NATURAL-LANGUAGE FEEDBACK */}
      {/* ============================================================ */}
      <div className="sub-grid-2">
        {/* E. REAL-TIME ACTION EXECUTION PANEL */}
        <section className="card-glass" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Activity size={18} color="#3867FF" />
              <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Robot Action Pipeline</h2>
            </div>
            <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>
              {activeSteps.length > 0 ? `${activeSteps.filter(s => s.status === 'Completed').length}/${activeSteps.length} Steps Finished` : 'Awaiting Plan'}
            </span>
          </div>

          {activeSteps.length === 0 ? (
            <div style={{ padding: '36px 20px', textAlign: 'center', background: '#F8FAFC', borderRadius: '12px', border: '1px dashed #CBD5E1' }}>
              <Bot size={36} color="#94A3B8" style={{ margin: '0 auto 8px' }} />
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#64748B' }}>No task currently executing</div>
              <div style={{ fontSize: '12px', color: '#94A3B8' }}>Speak or submit a command to generate an action pipeline.</div>
            </div>
          ) : (
            <div className="pipeline-list">
              {activeSteps.map((step) => {
                const isExec = step.status === 'Executing';
                const isDone = step.status === 'Completed';
                const isFail = step.status === 'Failed';

                return (
                  <div
                    key={step.id}
                    className={`action-card ${isExec ? 'executing' : isDone ? 'completed' : isFail ? 'failed' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: '28px', height: '28px', borderRadius: '8px',
                        background: isDone ? '#10B981' : isExec ? '#F59E0B' : isFail ? '#EF4444' : '#E2E8F0',
                        color: isDone || isExec || isFail ? 'white' : '#64748B',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, fontSize: '12px'
                      }}>
                        {step.id}
                      </div>
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#1E293B', fontFamily: 'monospace' }}>
                          {step.action}({step.args.join(', ')})
                        </div>
                        {step.message && (
                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                            {step.message}
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {step.duration > 0 && (
                        <span style={{ fontSize: '11px', color: '#64748B', fontFamily: 'monospace' }}>
                          {step.duration}s
                        </span>
                      )}
                      <span className="status-pill" style={{
                        background: isDone ? '#DCFCE7' : isExec ? '#FEF3C7' : isFail ? '#FEE2E2' : '#F1F5F9',
                        color: isDone ? '#166534' : isExec ? '#92400E' : isFail ? '#991B1B' : '#64748B',
                        borderColor: 'transparent'
                      }}>
                        {step.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* F. NATURAL-LANGUAGE FEEDBACK PANEL */}
        <section className="card-glass" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={18} color="#10B981" />
              <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Robot Feedback & Understanding</h2>
            </div>
            {lastFeedback && (
              <span className={`status-pill ${lastFeedback.outcome === 'Success' ? 'dot-green' : 'dot-red'}`} style={{
                background: lastFeedback.outcome === 'Success' ? '#ECFDF5' : '#FEF2F2',
                color: lastFeedback.outcome === 'Success' ? '#065F46' : '#991B1B',
                fontWeight: 700
              }}>
                {lastFeedback.outcome}
              </span>
            )}
          </div>

          {!lastFeedback ? (
            <div style={{ padding: '36px 20px', textAlign: 'center', background: '#F8FAFC', borderRadius: '12px', border: '1px dashed #CBD5E1' }}>
              <Bot size={36} color="#94A3B8" style={{ margin: '0 auto 8px' }} />
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#64748B' }}>Awaiting Task Completion</div>
              <div style={{ fontSize: '12px', color: '#94A3B8' }}>Verified physics feedback will be generated after execution completes.</div>
            </div>
          ) : (
            <div>
              {/* Outcome Banner */}
              <div className={`outcome-banner ${lastFeedback.outcome === 'Success' ? 'success' : lastFeedback.outcome === 'Partial' ? 'warning' : 'failed'}`}>
                {lastFeedback.outcome === 'Success' ? (
                  <CheckCircle2 size={24} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                ) : lastFeedback.outcome === 'Partial' ? (
                  <AlertTriangle size={24} color="#D97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                ) : (
                  <XCircle size={24} color="#DC2626" style={{ flexShrink: 0, marginTop: '2px' }} />
                )}
                <div>
                  <div style={{ fontWeight: 800, fontSize: '14px', marginBottom: '2px' }}>
                    {lastFeedback.outcome === 'Success' ? 'Task Verified Successfully' : lastFeedback.outcome === 'Partial' ? 'Partial Task Verification' : 'Task Failed'}
                  </div>
                  <div style={{ fontSize: '13px', lineHeight: 1.4 }}>
                    "{lastFeedback.feedback}"
                  </div>
                </div>
              </div>

              {/* Verification Details */}
              {lastFeedback.details && lastFeedback.details.length > 0 && (
                <div style={{ marginBottom: '14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Physics Verification Criteria:
                  </div>
                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {lastFeedback.details.map((d, i) => (
                      <li key={i} style={{ fontSize: '12px', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle2 size={13} color="#10B981" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Coordinate Deltas Comparison */}
              {lastFeedback.deltas && (
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Workspace Object Coordinates (Before vs After):
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {Object.entries(lastFeedback.deltas).map(([name, d]) => (
                      <div key={name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontFamily: 'monospace' }}>
                        <span style={{ fontWeight: 700, color: '#1E293B' }}>{name}</span>
                        <span style={{ color: '#64748B' }}>({d.initial.join(', ')})</span>
                        <ArrowRight size={12} color="#94A3B8" />
                        <span style={{ fontWeight: 600, color: d.displacement > 0.03 ? '#2563EB' : '#64748B' }}>
                          ({d.final.join(', ')})
                        </span>
                        <span style={{ color: d.displacement > 0.03 ? '#10B981' : '#94A3B8', fontWeight: 700 }}>
                          Δ {d.displacement}m
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* ============================================================ */}
      {/* THIRD ROW: CUBE POSITION MONITOR & COMMAND HISTORY */}
      {/* ============================================================ */}
      <div className="sub-grid-2">
        {/* G. CUBE POSITION AND WORKSPACE MONITOR */}
        <section className="card-glass" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Boxes size={18} color="#3867FF" />
              <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Cube Position & Workspace Monitor</h2>
            </div>
            <span style={{ fontSize: '11px', color: '#64748B' }}>Authoritative PyBullet Coords</span>
          </div>

          {/* Interactive Top-down Radar Canvas */}
          <div className="radar-canvas-wrap" style={{ marginBottom: '16px' }}>
            <canvas ref={radarCanvasRef} width={480} height={220} style={{ width: '100%', height: '100%' }} />
          </div>

          {/* 4 Colored Cube Cards */}
          <div className="cube-grid">
            {telemetry?.objects ? (
              Object.entries(telemetry.objects).map(([name, data]) => {
                const colorMap = {
                  'red cube': '#EF4444',
                  'green cube': '#10B981',
                  'blue cube': '#3B82F6',
                  'yellow cube': '#FBBF24'
                };
                const col = colorMap[name] || '#94A3B8';
                const isHeld = telemetry.held_object === name;

                return (
                  <div key={name} className="cube-card" style={{ borderColor: isHeld ? col : '#E2E8F0' }}>
                    <div className="cube-color-strip" style={{ background: col }} />
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#1E293B', textTransform: 'capitalize' }}>
                      {name}
                    </div>
                    <div style={{ fontSize: '11px', fontFamily: 'monospace', color: '#475569', margin: '4px 0' }}>
                      X: {data.coords[0].toFixed(2)}<br />
                      Y: {data.coords[1].toFixed(2)}<br />
                      Z: {data.coords[2].toFixed(2)}
                    </div>
                    <span className="status-pill" style={{
                      fontSize: '10px',
                      padding: '3px 8px',
                      background: isHeld ? '#FEF3C7' : data.status === 'On Ground' ? '#F1F5F9' : '#ECFDF5',
                      color: isHeld ? '#B45309' : '#334155'
                    }}>
                      {data.status}
                    </span>
                  </div>
                );
              })
            ) : (
              <div style={{ color: '#94A3B8', fontSize: '12px' }}>Loading simulation telemetry...</div>
            )}
          </div>
        </section>

        {/* H. COMMAND HISTORY */}
        <section className="card-glass" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={18} color="#8B5CF6" />
              <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Command History</h2>
            </div>
            <button className="btn-secondary" style={{ padding: '6px 12px', fontSize: '11px' }} onClick={clearCommandHistory}>
              <Trash2 size={12} />
              <span>Clear History</span>
            </button>
          </div>

          {/* Search & Filters */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: '10px', top: '10px' }} />
              <input
                type="text"
                placeholder="Search past commands..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px 8px 30px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  fontSize: '12px',
                  outline: 'none'
                }}
              />
            </div>

            {['ALL', 'Success', 'Failed'].map(f => (
              <button
                key={f}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  border: '1px solid',
                  borderColor: historyFilter === f ? '#3867FF' : '#E2E8F0',
                  background: historyFilter === f ? '#EFF6FF' : 'white',
                  color: historyFilter === f ? '#3867FF' : '#64748B',
                  cursor: 'pointer'
                }}
                onClick={() => setHistoryFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>

          {/* History List */}
          <div style={{ maxHeight: '310px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {history
              .filter(h => historyFilter === 'ALL' || h.outcome === historyFilter)
              .filter(h => !historySearch || h.command.toLowerCase().includes(historySearch.toLowerCase()))
              .map((item, idx) => (
                <div
                  key={item.id || idx}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    background: 'white',
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                  onClick={() => setSelectedHistoryItem(item)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#1E293B' }}>
                      "{item.command}"
                    </span>
                    <span className="status-pill" style={{
                      fontSize: '10px',
                      padding: '3px 8px',
                      background: item.outcome === 'Success' ? '#DCFCE7' : '#FEE2E2',
                      color: item.outcome === 'Success' ? '#166534' : '#991B1B'
                    }}>
                      {item.outcome}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px', display: 'flex', gap: '12px' }}>
                    <span>🕒 {item.timestamp}</span>
                    <span>⏱️ {item.duration}s</span>
                    <span>🧠 {item.model}</span>
                  </div>
                </div>
              ))}
            {history.length === 0 && (
              <div style={{ textAlign: 'center', color: '#94A3B8', fontSize: '12px', padding: '20px' }}>
                No commands recorded yet.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ============================================================ */}
      {/* BOTTOM: SYSTEM ACTIVITY & LOGS */}
      {/* ============================================================ */}
      <section className="card-navy" style={{ padding: '20px', marginTop: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Terminal size={18} color="#21D4FD" />
            <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Live System Activity & Logs</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {['ALL', 'INFO', 'SUCCESS', 'WARNING', 'ERROR'].map(lvl => (
              <button
                key={lvl}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  fontSize: '10px',
                  fontWeight: 700,
                  border: '1px solid #334155',
                  background: logFilter === lvl ? '#3867FF' : '#1E293B',
                  color: logFilter === lvl ? 'white' : '#94A3B8',
                  cursor: 'pointer'
                }}
                onClick={() => setLogFilter(lvl)}
              >
                {lvl}
              </button>
            ))}
            <button
              className="preset-btn"
              style={{ fontSize: '11px', padding: '4px 8px' }}
              onClick={() => {
                const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `robot_arm_logs_${Date.now()}.json`;
                a.click();
              }}
            >
              <Download size={12} />
              <span>Export</span>
            </button>
          </div>
        </div>

        <div className="terminal-window" ref={logContainerRef}>
          {logs
            .filter(l => logFilter === 'ALL' || l.level === logFilter)
            .map((l, i) => (
              <div key={i} className="log-row">
                <span style={{ color: '#64748B' }}>[{l.timestamp}]</span>
                <span className={`log-level-${l.level.toLowerCase()}`}>[{l.level}]</span>
                {l.category && <span style={{ color: '#818CF8' }}>[{l.category}]</span>}
                <span style={{ color: '#E2E8F0' }}>{l.message}</span>
              </div>
            ))}
          {logs.length === 0 && (
            <div style={{ color: '#64748B' }}>No system logs yet.</div>
          )}
        </div>
      </section>

      {/* MODAL: DETAIL INSPECTOR FOR HISTORY ITEM */}
      {selectedHistoryItem && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }} onClick={() => setSelectedHistoryItem(null)}>
          <div className="card-glass" style={{ maxWidth: '640px', width: '90%', padding: '24px', background: 'white' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800 }}>Command Execution Details</h3>
              <button onClick={() => setSelectedHistoryItem(null)} style={{ border: 'none', background: 'none', fontSize: '18px', cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '12px', color: '#64748B' }}>Command:</div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#1E293B' }}>"{selectedHistoryItem.command}"</div>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '12px', color: '#64748B' }}>Feedback:</div>
              <div style={{ fontSize: '13px', color: '#0F172A' }}>{selectedHistoryItem.feedback}</div>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '4px' }}>Action Plan:</div>
              <pre style={{ background: '#F8FAFC', padding: '10px', borderRadius: '8px', fontSize: '11px', maxHeight: '180px', overflowY: 'auto' }}>
                {JSON.stringify(selectedHistoryItem.plan, null, 2)}
              </pre>
            </div>
            <button className="btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setSelectedHistoryItem(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
