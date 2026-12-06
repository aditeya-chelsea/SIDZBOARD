import React, { useCallback, useEffect, useRef, useState } from "react";
import { Gamepad2, Play, RotateCcw, Trophy, Zap } from "lucide-react";

type GameTab = "snake" | "reflex" | "sequencer";

export const GamesPage: React.FC = () => {
  const [activeGame, setActiveGame] = useState<GameTab>("snake");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-ink-primary">
            SIDZBOARD Arcade
          </h1>
          <p className="text-xs text-ink-secondary">
            Interactive hardware-themed mini games running natively inside the desktop shell.
          </p>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-full bg-surface-primary border border-line">
          {(
            [
              { id: "snake", label: "Kernel Snake" },
              { id: "reflex", label: "Reflex Calibration" },
              { id: "sequencer", label: "Bus Sequencer" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveGame(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                activeGame === tab.id
                  ? "bg-accent text-ink-inverse font-semibold"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeGame === "snake" && <KernelSnakeGame />}
      {activeGame === "reflex" && <ReflexBenchmarkGame />}
      {activeGame === "sequencer" && <BusSequencerGame />}
    </div>
  );
};

/* ---------------- 1. KERNEL SNAKE ---------------- */
const GRID = 20;
const CELL = 18;

const KernelSnakeGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<number>(() =>
    Number(localStorage.getItem("sidzboard_snake_best") || 0)
  );

  const stateRef = useRef({
    snake: [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 15, y: 10 },
    score: 0,
  });

  const resetGame = useCallback(() => {
    stateRef.current = {
      snake: [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 },
      ],
      dir: { x: 1, y: 0 },
      nextDir: { x: 1, y: 0 },
      food: {
        x: Math.floor(Math.random() * GRID),
        y: Math.floor(Math.random() * GRID),
      },
      score: 0,
    };
    setScore(0);
    setGameOver(false);
    setRunning(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!running) return;
      const d = stateRef.current.dir;
      if ((e.key === "ArrowUp" || e.key === "w") && d.y !== 1) {
        e.preventDefault();
        stateRef.current.nextDir = { x: 0, y: -1 };
      } else if ((e.key === "ArrowDown" || e.key === "s") && d.y !== -1) {
        e.preventDefault();
        stateRef.current.nextDir = { x: 0, y: 1 };
      } else if ((e.key === "ArrowLeft" || e.key === "a") && d.x !== 1) {
        e.preventDefault();
        stateRef.current.nextDir = { x: -1, y: 0 };
      } else if ((e.key === "ArrowRight" || e.key === "d") && d.x !== -1) {
        e.preventDefault();
        stateRef.current.nextDir = { x: 1, y: 0 };
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running]);

  useEffect(() => {
    const draw = () => {
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      const s = stateRef.current;

      ctx.fillStyle = "#141514";
      ctx.fillRect(0, 0, GRID * CELL, GRID * CELL);

      ctx.strokeStyle = "rgba(255,255,255,0.035)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= GRID; i++) {
        ctx.beginPath();
        ctx.moveTo(i * CELL, 0);
        ctx.lineTo(i * CELL, GRID * CELL);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * CELL);
        ctx.lineTo(GRID * CELL, i * CELL);
        ctx.stroke();
      }

      // Food node
      ctx.fillStyle = "#E59A3C";
      ctx.beginPath();
      ctx.arc(
        s.food.x * CELL + CELL / 2,
        s.food.y * CELL + CELL / 2,
        CELL * 0.36,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Snake segments
      s.snake.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? "#D8F275" : "#5CD483";
        ctx.fillRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4);
      });
    };

    draw();
    if (!running) return;

    const speedMs = Math.max(70, 145 - Math.floor(score / 3) * 6);
    const id = window.setInterval(() => {
      const s = stateRef.current;
      s.dir = s.nextDir;
      const head = {
        x: s.snake[0].x + s.dir.x,
        y: s.snake[0].y + s.dir.y,
      };

      const hitWall =
        head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID;
      const hitSelf = s.snake.some((p) => p.x === head.x && p.y === head.y);
      if (hitWall || hitSelf) {
        setRunning(false);
        setGameOver(true);
        return;
      }

      s.snake.unshift(head);
      if (head.x === s.food.x && head.y === s.food.y) {
        s.score += 1;
        setScore(s.score);
        if (s.score > best) {
          setBest(s.score);
          localStorage.setItem("sidzboard_snake_best", String(s.score));
        }
        s.food = {
          x: Math.floor(Math.random() * GRID),
          y: Math.floor(Math.random() * GRID),
        };
      } else {
        s.snake.pop();
      }

      draw();
    }, speedMs);

    return () => window.clearInterval(id);
  }, [running, score, best]);

  return (
    <div className="panel-frame p-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
      <div className="md:col-span-7 flex justify-center">
        <div className="relative rounded-xl overflow-hidden border border-line-strong shadow-xl">
          <canvas
            ref={canvasRef}
            width={GRID * CELL}
            height={GRID * CELL}
            className="block"
          />
          {!running && (
            <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
              <Gamepad2 className="w-8 h-8 text-accent" />
              <div className="text-base font-semibold text-ink-primary">
                {gameOver ? `Bus Collision · Score ${score}` : "Kernel Snake"}
              </div>
              <button
                type="button"
                onClick={resetGame}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent text-ink-inverse text-xs font-semibold hover:bg-accent-hover transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                {gameOver ? "Play Again" : "Start Run"}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="md:col-span-5 space-y-4">
        <div className="sub-panel p-4 flex items-center justify-between">
          <div>
            <div className="tech-label">Packets Collected</div>
            <div className="mt-1 text-2xl font-semibold text-ink-primary tabular-nums">
              {score}
            </div>
          </div>
          <div className="text-right">
            <div className="tech-label flex items-center gap-1 justify-end">
              <Trophy className="w-3 h-3 text-accent" /> High Score
            </div>
            <div className="mt-1 text-2xl font-semibold text-accent tabular-nums">
              {best}
            </div>
          </div>
        </div>

        <p className="text-xs text-ink-secondary leading-relaxed">
          Use <strong className="text-ink-primary">Arrow Keys</strong> or{" "}
          <strong className="text-ink-primary">W / A / S / D</strong> to route the
          signal snake and collect amber telemetry packets without hitting the chassis
          walls.
        </p>

        {/* On-screen D-Pad for mouse/touch play */}
        <div className="grid grid-cols-3 gap-1.5 w-36 mx-auto md:mx-0">
          <div />
          <button
            type="button"
            onClick={() => {
              if (stateRef.current.dir.y !== 1)
                stateRef.current.nextDir = { x: 0, y: -1 };
            }}
            className="py-2 rounded-lg bg-surface-secondary border border-line hover:border-accent text-xs font-semibold"
          >
            ↑
          </button>
          <div />
          <button
            type="button"
            onClick={() => {
              if (stateRef.current.dir.x !== 1)
                stateRef.current.nextDir = { x: -1, y: 0 };
            }}
            className="py-2 rounded-lg bg-surface-secondary border border-line hover:border-accent text-xs font-semibold"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => {
              if (stateRef.current.dir.y !== -1)
                stateRef.current.nextDir = { x: 0, y: 1 };
            }}
            className="py-2 rounded-lg bg-surface-secondary border border-line hover:border-accent text-xs font-semibold"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => {
              if (stateRef.current.dir.x !== -1)
                stateRef.current.nextDir = { x: 1, y: 0 };
            }}
            className="py-2 rounded-lg bg-surface-secondary border border-line hover:border-accent text-xs font-semibold"
          >
            →
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 2. REFLEX CALIBRATION ---------------- */
const ReflexBenchmarkGame: React.FC = () => {
  const [phase, setPhase] = useState<
    "idle" | "waiting" | "ready" | "early" | "result"
  >("idle");
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [bestMs, setBestMs] = useState<number | null>(() => {
    const raw = localStorage.getItem("sidzboard_reflex_best");
    return raw ? Number(raw) : null;
  });
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const beginRound = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPhase("waiting");
    const delay = 1200 + Math.random() * 2400;
    timerRef.current = window.setTimeout(() => {
      startTimeRef.current = performance.now();
      setPhase("ready");
    }, delay);
  };

  const handleTrigger = () => {
    if (phase === "idle" || phase === "result" || phase === "early") {
      beginRound();
      return;
    }
    if (phase === "waiting") {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setPhase("early");
      return;
    }
    if (phase === "ready") {
      const elapsed = Math.round(performance.now() - startTimeRef.current);
      setLastMs(elapsed);
      setHistory((prev) => [elapsed, ...prev].slice(0, 5));
      if (bestMs === null || elapsed < bestMs) {
        setBestMs(elapsed);
        localStorage.setItem("sidzboard_reflex_best", String(elapsed));
      }
      setPhase("result");
    }
  };

  const avgMs =
    history.length > 0
      ? Math.round(history.reduce((a, b) => a + b, 0) / history.length)
      : null;

  return (
    <div className="panel-frame p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
      <button
        type="button"
        onClick={handleTrigger}
        className={`md:col-span-8 min-h-[270px] rounded-xl border p-6 flex flex-col items-center justify-center gap-3 transition-all cursor-pointer ${
          phase === "ready"
            ? "bg-accent text-ink-inverse border-accent scale-[1.01]"
            : phase === "waiting"
            ? "bg-[#312317] text-[#E59A3C] border-[#E59A3C]/40"
            : phase === "early"
            ? "bg-status-crit-bg text-status-crit border-status-crit/40"
            : "bg-surface-secondary text-ink-primary border-line hover:border-line-strong"
        }`}
      >
        <Zap className="w-9 h-9" />
        <div className="text-xl font-semibold">
          {phase === "idle" && "Click to Start Reflex Calibration"}
          {phase === "waiting" && "Hold steady… Wait for lime flash"}
          {phase === "ready" && "INTERRUPT! CLICK NOW!"}
          {phase === "early" && "Too early! Click to retry"}
          {phase === "result" && `${lastMs} ms — Click for next round`}
        </div>
        <div className="text-xs opacity-75">
          Measures human-to-compositor reaction latency in milliseconds.
        </div>
      </button>

      <div className="md:col-span-4 sub-panel p-4 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex justify-between items-center border-b border-line pb-2">
            <span className="tech-label">Best Latency</span>
            <span className="text-lg font-semibold text-accent tabular-nums">
              {bestMs !== null ? `${bestMs} ms` : "—"}
            </span>
          </div>
          <div className="flex justify-between items-center border-b border-line pb-2">
            <span className="tech-label">5-Round Average</span>
            <span className="text-base font-semibold text-ink-primary tabular-nums">
              {avgMs !== null ? `${avgMs} ms` : "—"}
            </span>
          </div>
          <div>
            <div className="tech-label mb-1.5">Recent Runs</div>
            <div className="flex flex-wrap gap-1.5">
              {history.length === 0 ? (
                <span className="text-xs text-ink-muted">No samples yet</span>
              ) : (
                history.map((h, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded bg-surface-primary border border-line text-xs tabular-nums"
                  >
                    {h} ms
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setHistory([]);
            setPhase("idle");
          }}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-primary border border-line text-xs text-ink-secondary hover:text-ink-primary"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Session
        </button>
      </div>
    </div>
  );
};

/* ---------------- 3. BUS SEQUENCER ---------------- */
const NODES = [
  { id: 0, label: "CPU", activeClass: "bg-[#D8F275] text-[#141514] border-[#D8F275]" },
  { id: 1, label: "GPU", activeClass: "bg-[#E59A3C] text-[#141514] border-[#E59A3C]" },
  { id: 2, label: "RAM", activeClass: "bg-[#5CD483] text-[#141514] border-[#5CD483]" },
  { id: 3, label: "NVMe", activeClass: "bg-[#766DF4] text-white border-[#766DF4]" },
];

const BusSequencerGame: React.FC = () => {
  const [sequence, setSequence] = useState<number[]>([]);
  const [playerIdx, setPlayerIdx] = useState(0);
  const [litNode, setLitNode] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "showing" | "input" | "lost">(
    "idle"
  );
  const [bestRound, setBestRound] = useState<number>(() =>
    Number(localStorage.getItem("sidzboard_seq_best") || 0)
  );

  const playSequence = useCallback(async (seq: number[]) => {
    setStatus("showing");
    for (const n of seq) {
      await new Promise((r) => setTimeout(r, 240));
      setLitNode(n);
      await new Promise((r) => setTimeout(r, 380));
      setLitNode(null);
    }
    setPlayerIdx(0);
    setStatus("input");
  }, []);

  const startNewGame = () => {
    const first = [Math.floor(Math.random() * 4)];
    setSequence(first);
    playSequence(first);
  };

  const handlePress = (id: number) => {
    if (status !== "input") return;
    setLitNode(id);
    window.setTimeout(() => setLitNode(null), 180);

    if (sequence[playerIdx] !== id) {
      setStatus("lost");
      return;
    }

    const nextIdx = playerIdx + 1;
    if (nextIdx === sequence.length) {
      const level = sequence.length;
      if (level > bestRound) {
        setBestRound(level);
        localStorage.setItem("sidzboard_seq_best", String(level));
      }
      const nextSeq = [...sequence, Math.floor(Math.random() * 4)];
      setSequence(nextSeq);
      playSequence(nextSeq);
    } else {
      setPlayerIdx(nextIdx);
    }
  };

  return (
    <div className="panel-frame p-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
      <div className="md:col-span-7 grid grid-cols-2 gap-3 max-w-sm mx-auto w-full">
        {NODES.map((n) => {
          const isLit = litNode === n.id;
          return (
            <button
              key={n.id}
              type="button"
              disabled={status !== "input"}
              onClick={() => handlePress(n.id)}
              className={`h-28 rounded-xl border text-base font-semibold transition-all duration-150 ${
                isLit
                  ? `${n.activeClass} scale-[1.03] shadow-lg`
                  : "bg-surface-secondary border-line text-ink-primary hover:border-line-strong"
              }`}
            >
              {n.label}
            </button>
          );
        })}
      </div>

      <div className="md:col-span-5 sub-panel p-4 space-y-4">
        <div className="flex justify-between items-center border-b border-line pb-2">
          <span className="tech-label">Current Sequence</span>
          <span className="text-xl font-semibold text-ink-primary tabular-nums">
            {sequence.length}
          </span>
        </div>
        <div className="flex justify-between items-center border-b border-line pb-2">
          <span className="tech-label">Best Sequence</span>
          <span className="text-xl font-semibold text-accent tabular-nums">
            {bestRound}
          </span>
        </div>
        <p className="text-xs text-ink-secondary">
          {status === "idle" && "Watch the hardware bus sequence and repeat it."}
          {status === "showing" && "Observing bus pulse sequence…"}
          {status === "input" &&
            `Your turn (${playerIdx}/${sequence.length} steps matched)`}
          {status === "lost" &&
            `Sequence mismatch at round ${sequence.length}! Try again.`}
        </p>
        <button
          type="button"
          onClick={startNewGame}
          className="w-full py-2 rounded-full bg-accent text-ink-inverse text-xs font-semibold hover:bg-accent-hover transition-colors"
        >
          {status === "idle" ? "Start Sequence" : "Restart"}
        </button>
      </div>
    </div>
  );
};

