import { useState, useEffect, useRef, type ReactNode } from "react";
import { io } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  Zap,
  LayoutGrid,
  Users,
  Trophy,
  BookOpen,
  Settings,
  HelpCircle,
  ArrowUpRight,
  ChevronRight,
  Plus,
  Maximize,
  Minimize,
  Wifi,
  Check,
  ArrowRight,
  Code2,
  Globe2,
  Binary,
  Cpu,
  ShieldCheck,
  BrainCircuit,
  X,
  Copy,
  Link,
  Clock,
  Send,
  CheckCircle2,
  Lock,
  Play,
  RotateCcw,
  Download,
  Search,
  LogOut,
  Loader2,
  Flag,
  CheckCheck,
  AlertCircle,
  Minus,
  Radio,
  Monitor,
  Medal,
  Sparkles,
} from "lucide-react";
import type { Category, Game, Session } from "./types";
const socket = io({ autoConnect: false });
const icons: Record<string, typeof Code2> = {
  code: Code2,
  globe: Globe2,
  binary: Binary,
  cpu: Cpu,
  shield: ShieldCheck,
  brain: BrainCircuit,
};
const colors = [
  "#b5a0ff",
  "#70bde9",
  "#f4c278",
  "#7cd4bd",
  "#ee9bac",
  "#b59ef4",
];
const teamColors = [
  "#b29aff",
  "#70cdb4",
  "#eeb677",
  "#7daef5",
  "#ed96b5",
  "#a8cb70",
  "#d895ed",
  "#7acbdb",
];
const number = (n: number) => n.toLocaleString("ru-RU");
function rpc(event: string, payload: unknown = {}): Promise<any> {
  return new Promise((resolve, reject) =>
    socket
      .timeout(8000)
      .emit(event, payload, (error: Error | null, result: any) => {
        if (error)
          return reject(Error("Сервер не отвечает. Проверьте подключение."));
        if (!result.ok) return reject(Error(result.error));
        resolve(result);
      }),
  );
}
function loadSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem("svoya-session") || "null");
  } catch {
    return null;
  }
}
function Modal({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab" && ref.current) {
        const els = Array.from(
          ref.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input,textarea,select,[tabindex="0"]',
          ),
        );
        const first = els[0],
          last = els.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    ref.current?.querySelector<HTMLElement>("input,button")?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = old;
      prev?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={`modal ${wide ? "modal-wide" : ""}`}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-heading">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            className="icon-button"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function App() {
  const [catalog, setCatalog] = useState<Category[]>([]),
    [game, setGame] = useState<Game | null>(null),
    [session, setSession] = useState<Session | null>(loadSession),
    [connected, setConnected] = useState(false),
    [restoring, setRestoring] = useState(!!loadSession());
  const [page, setPage] = useState("board"),
    [modal, setModal] = useState(""),
    [preview, setPreview] = useState<{
      category: Category;
      index: number;
    } | null>(null),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [teamView, setTeamView] = useState(true),
    [full, setFull] = useState(false);
  const [title, setTitle] = useState("Большая IT-викторина"),
    [teams, setTeams] = useState(["Код будущего", "Нейроны", "Киберпанки"]),
    [timer, setTimer] = useState(60),
    [penalty, setPenalty] = useState(false);
  const initialCode = new URLSearchParams(location.search).get("join") || "";
  const [joinCode, setJoinCode] = useState(initialCode),
    [joinInfo, setJoinInfo] = useState<{
      title: string;
      teams: { id: string; name: string }[];
    } | null>(null),
    [name, setName] = useState(""),
    [teamId, setTeamId] = useState(""),
    [answer, setAnswer] = useState(""),
    [now, setNow] = useState(Date.now()),
    [shareBase, setShareBase] = useState(location.origin),
    [localUrls, setLocalUrls] = useState<string[]>([]),
    [confirm, setConfirm] = useState<{
      title: string;
      body: string;
      run: () => void;
    } | null>(null);
  const serverOffset = useRef(0);
  const questionDialog = useRef<HTMLDivElement>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const notify = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4500);
  };
  const remember = (s: Session) => {
    const next = {
      code: s.code,
      token: s.token,
      role: s.role,
      playerId: s.playerId,
    };
    setSession(next);
    localStorage.setItem("svoya-session", JSON.stringify(next));
    setModal("");
    setPage("board");
  };
  async function perform(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function action(a: string, payload: unknown = {}) {
    await perform(() => rpc("action", { action: a, payload }));
  }
  useEffect(() => {
    fetch("/api/catalog")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setCatalog)
      .catch(() => notify("Не удалось загрузить вопросы. Обновите страницу."));
    fetch("/api/network")
      .then((r) => r.json())
      .then((d) => {
        const urls = d.addresses.map((a: string) => `http://${a}:${d.port}`);
        setLocalUrls(urls);
        if (["localhost", "127.0.0.1"].includes(location.hostname) && urls[0])
          setShareBase(urls[0]);
      })
      .catch(() => {});
    const onConnect = async () => {
      setConnected(true);
      const s = sessionRef.current;
      if (s) {
        setRestoring(true);
        try {
          await rpc("resume", s);
        } catch (e) {
          notify((e as Error).message);
          setSession(null);
          setGame(null);
          localStorage.removeItem("svoya-session");
        } finally {
          setRestoring(false);
        }
      }
    };
    const onDisconnect = () => setConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    const onState = (state: Game) => {
      serverOffset.current = state.serverNow - Date.now();
      setNow(state.serverNow);
      setGame(state);
    };
    socket.on("state", onState);
    socket.connect();
    if (initialCode && !sessionRef.current) setModal("join");
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("state", onState);
      socket.disconnect();
    };
  }, []);
  useEffect(() => {
    const id = setInterval(
      () => setNow(Date.now() + serverOffset.current),
      500,
    );
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    setAnswer("");
  }, [game?.active?.questionId]);
  useEffect(() => {
    const f = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const host = session?.role === "host";
  const player = game?.players.find((p) => p.id === session?.playerId);
  const active = game?.active;
  useEffect(() => {
    if (!game?.active) return;
    const previous = document.activeElement as HTMLElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    questionDialog.current?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !questionDialog.current) return;
      const controls = Array.from(
        questionDialog.current.querySelectorAll<HTMLElement>(
          "button:not(:disabled),textarea,input",
        ),
      );
      if (!controls.length) {
        event.preventDefault();
        return;
      }
      const first = controls[0],
        last = controls.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === questionDialog.current)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          document.activeElement === questionDialog.current)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [game?.active?.questionId]);
  const mySubmission = active?.submissions[session?.playerId || ""];
  const played = game?.used.length || 0,
    online = game?.players.filter((p) => p.online).length || 0;
  const rankedTeams = [...(game?.teams || [])].sort(
      (a, b) => b.score - a.score,
    ),
    rankedPlayers = [...(game?.players || [])].sort(
      (a, b) => b.score - a.score,
    );
  const joinUrl = `${shareBase}/?join=${game?.code || ""}`;
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Скопировано в буфер обмена");
    } catch {
      // Clipboard API requires HTTPS. LAN connections often use plain HTTP.
      const field = document.createElement("textarea");
      field.value = text;
      field.style.cssText = "position:fixed;left:-9999px;top:0";
      document.body.append(field);
      const previous = document.activeElement as HTMLElement;
      field.select();
      try {
        if (!document.execCommand("copy")) throw Error();
        notify("Скопировано в буфер обмена");
      } catch {
        notify("Не удалось скопировать автоматически. Выделите текст вручную.");
      } finally {
        field.remove();
        previous?.focus();
      }
    }
  }
  const exit = () => {
    rpc("leave").catch(() => {});
    localStorage.removeItem("svoya-session");
    setSession(null);
    setGame(null);
    setPage("board");
    setConfirm(null);
    history.replaceState(null, "", location.pathname);
  };
  function requestExit() {
    setConfirm({
      title: "Покинуть комнату?",
      body: host
        ? "Игра сохранится на сервере, но ключ ведущего будет удалён из этого браузера. Сначала сохраните его в настройках."
        : "Ваш результат останется в игре, но для возвращения понадобится ключ участника из настроек.",
      run: exit,
    });
  }
  async function exportResults() {
    await perform(async () => {
      const r = await fetch(`/api/results/${game?.code}`, {
        headers: { Authorization: `Bearer ${session?.token}` },
      });
      if (!r.ok) throw Error("Не удалось выгрузить результаты");
      const data = await r.json();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      a.download = `svoya-igra-${game?.code}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      notify("Результаты сохранены");
    });
  }
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notify("Полноэкранный режим недоступен в этом окне.");
    }
  }
  const questionCategory = active
    ? catalog.find((c) => c.questions.some((q) => q.id === active.questionId))
    : null;
  const renderRank = (compact = false) => {
    const items = teamView ? rankedTeams : rankedPlayers;
    return (
      <div className={`ranking ${compact ? "compact" : ""}`}>
        {!items.length ? (
          <div className="empty-rank">
            <div className="empty-icon">
              <Users size={26} />
            </div>
            <h3>Здесь ваша команда</h3>
            <p>
              Создайте комнату и пригласите
              <br />
              тех, кто готов к вызову.
            </p>
            <span className="dotted-avatars">
              <i>?</i>
              <i>?</i>
              <i>?</i>
            </span>
          </div>
        ) : (
          items.map((item, i) => {
            const tindex = game!.teams.findIndex(
              (t) => t.id === ("teamId" in item ? item.teamId : item.id),
            );
            return (
              <div className="rank-row" key={item.id}>
                <span className={`rank-place place-${i}`}>
                  {i === 0 && game?.phase === "finished" ? (
                    <Medal size={17} />
                  ) : (
                    String(i + 1).padStart(2, "0")
                  )}
                </span>
                <div
                  className="team-avatar"
                  style={
                    { "--team": teamColors[tindex % 8] } as React.CSSProperties
                  }
                >
                  {item.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="rank-person">
                  <strong>{item.name}</strong>
                  <small>
                    {"teamId" in item
                      ? game?.teams.find((t) => t.id === item.teamId)?.name
                      : `${game?.players.filter((p) => p.teamId === item.id).length} участн.`}
                  </small>
                </div>
                <b>
                  {number(item.score)}
                  <small>баллов</small>
                </b>
              </div>
            );
          })
        )}
      </div>
    );
  };
  const renderBoard = () => (
    <>
      <div className="section-heading">
        <div>
          <div className="heading-with-count">
            <h2>Игровое поле</h2>
            <span className="subtle-badge">01 / 01</span>
          </div>
          <p>
            6 категорий <i /> 30 вопросов <i /> Один шанс на каждый ответ
          </p>
        </div>
        <span className="round-label">
          <span className="live-dot" />
          {game?.phase === "lobby"
            ? "Сбор участников"
            : game?.phase === "finished"
              ? "Игра завершена"
              : game
                ? "Основной раунд"
                : "Основной раунд"}
        </span>
      </div>
      <div className="board-scroll">
        <div className="board">
          {catalog.map((category, ci) => {
            const Icon = icons[category.id] || Code2;
            return (
              <div
                className="category"
                key={category.id}
                style={{ "--accent": colors[ci] } as React.CSSProperties}
              >
                <div className="category-head">
                  <div className="category-icon">
                    <Icon size={23} strokeWidth={1.65} />
                  </div>
                  <h3>{category.title}</h3>
                  <span className="category-dash" />
                </div>
                {category.questions.map((q, i) => {
                  const used = game?.used.includes(q.id);
                  const current = active?.questionId === q.id;
                  const unavailable =
                    !!game && (!host || game.phase !== "board" || !!used);
                  return (
                    <button
                      className={`question-cell ${used ? "used" : ""} ${current ? "current" : ""}`}
                      key={q.id}
                      disabled={unavailable}
                      onClick={() =>
                        game
                          ? action("open", { questionId: q.id })
                          : setPreview({ category, index: i })
                      }
                      aria-label={`${category.title}, ${q.value} баллов${used ? ", сыгран" : ""}`}
                      title={
                        used
                          ? "Вопрос уже сыгран"
                          : game?.phase === "lobby"
                            ? "Дождитесь начала игры"
                            : !host && game
                              ? "Вопрос выбирает ведущий"
                              : `${q.value} баллов`
                      }
                    >
                      <span>{used ? <Check size={24} /> : q.value}</span>
                      {used ? (
                        <small>сыгран</small>
                      ) : (
                        <ArrowUpRight size={15} className="cell-arrow" />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="board-legend">
        <div>
          <span>
            <i className="legend-square available" />
            Доступен
          </span>
          <span>
            <i className="legend-square complete" />
            Сыгран
          </span>
        </div>
        <span>
          <Lock size={12} /> Повторный ответ невозможен
        </span>
      </div>
      {game?.phase === "lobby" ? (
        <div className="lobby-banner">
          <div className="banner-icon">
            <Radio size={25} />
          </div>
          <div>
            <h3>
              {host
                ? "Комната открыта. Собираем команду!"
                : "Вы в игре. Скоро начинаем!"}
            </h3>
            <p>
              {host
                ? "Поделитесь кодом комнаты. Участники подключаются в браузере."
                : "Ведущий запустит раунд, когда все будут готовы."}
            </p>
          </div>
          {host && (
            <button
              className="primary"
              disabled={!game.players.length || busy}
              onClick={() => action("start")}
            >
              <Play size={16} fill="currentColor" />
              Начать игру
            </button>
          )}
        </div>
      ) : !game ? (
        <div className="bottom-cards">
          <div className="tip-card">
            <div className="tip-icon violet">
              <Sparkles size={21} />
            </div>
            <div>
              <h3>Не просто знать. Понимать.</h3>
              <p>От первой строки кода до искусственного интеллекта.</p>
            </div>
          </div>
          <div className="tip-card compact-tip">
            <div className="tip-icon mint">
              <Wifi size={21} />
            </div>
            <div>
              <h3>Вместе, даже без интернета</h3>
              <p>Подключайтесь в одной локальной сети.</p>
            </div>
            <ArrowUpRight size={19} />
          </div>
        </div>
      ) : (
        <div className="game-controls">
          <span>
            <CheckCheck size={16} />
            {played} из 30 вопросов сыграно
          </span>
          {host && (
            <div>
              <button
                className="text-button"
                disabled={!game.historyCount || busy || !!active}
                onClick={() =>
                  setConfirm({
                    title: "Отменить последний вопрос?",
                    body: "Его баллы будут отменены, а ячейка снова станет доступной.",
                    run: () => {
                      action("undo");
                      setConfirm(null);
                    },
                  })
                }
              >
                <RotateCcw size={15} />
                Отменить вопрос
              </button>
              <button
                className="text-button"
                disabled={!!active || game.phase === "finished"}
                onClick={() =>
                  setConfirm({
                    title: "Завершить игру?",
                    body: "Ответы больше не принимаются. Покажем командные и личные результаты.",
                    run: () => {
                      action("finish");
                      setConfirm(null);
                      setPage("results");
                    },
                  })
                }
              >
                <Flag size={15} />
                Завершить
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          aria-label="Своя игра — главное поле"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setPage("board");
          }}
        >
          <span className="brand-mark">
            <Zap size={23} fill="currentColor" />
          </span>
          <span>
            своя
            <span className="brand-second">
              игра<span className="brand-dot">.</span>
            </span>
          </span>
        </a>
        <span className="sidebar-label">ТЕРРИТОРИЯ ЗНАНИЙ</span>
        <nav className="main-nav">
          <span className="nav-caption">ПРОСТРАНСТВО ИГРЫ</span>
          {[
            { id: "board", icon: LayoutGrid, label: "Игровое поле" },
            {
              id: "players",
              icon: Users,
              label: "Участники",
              count: game?.players.length || 0,
            },
            { id: "results", icon: Trophy, label: "Результаты" },
            { id: "library", icon: BookOpen, label: "Банк вопросов" },
          ].map(({ id, icon: Icon, label, count }) => (
            <button
              key={id}
              aria-label={label}
              title={label}
              className={`nav-item ${page === id ? "selected" : ""}`}
              onClick={() => setPage(id)}
            >
              <Icon size={19} />
              <span>{label}</span>
              {count !== undefined && <b>{count}</b>}
              {page === id && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-challenge">
          <div className="mini-spark">
            <Zap size={16} />
            <span>Знания — ваша сила</span>
          </div>
          <p>
            Сложные вопросы.
            <br />
            Красивые решения.
          </p>
          <span className="challenge-decoration">✳</span>
        </div>
        <div className="sidebar-bottom">
          <button
            className="nav-item"
            aria-label="Настройки"
            title="Настройки"
            onClick={() => setModal("settings")}
          >
            <Settings size={18} />
            <span>Настройки</span>
          </button>
          <button
            className="nav-item"
            aria-label="Как играть"
            title="Как играть"
            onClick={() => setModal("help")}
          >
            <HelpCircle size={18} />
            <span>Как играть</span>
            <ArrowUpRight size={14} />
          </button>
          <div className="sidebar-divider" />
          <div className="connection-status">
            <span className={`live-dot ${connected ? "" : "offline"}`} />
            <div>
              <strong>{connected ? "Локальная сеть" : "Нет соединения"}</strong>
              <small>
                {connected ? "Всё под контролем" : "Переподключаемся…"}
              </small>
            </div>
            <Wifi size={15} />
          </div>
          <span className="app-version">
            СВОЯ ИГРА <span>v0.1 · IT EDITION</span>
          </span>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumbs">
            Пространство <ChevronRight size={14} />
            <span>
              {
                (
                  {
                    board: "Игровое поле",
                    players: "Участники",
                    results: "Результаты",
                    library: "Банк вопросов",
                  } as Record<string, string>
                )[page]
              }
            </span>
          </div>
          <div className="topbar-right">
            <span className="local-mode">
              <Wifi size={14} />
              Локальный режим
            </span>
            <span className="topbar-separator" />
            <button
              className="icon-button"
              title="Полноэкранный режим"
              aria-label="Полноэкранный режим"
              onClick={toggleFull}
            >
              {full ? <Minimize size={18} /> : <Maximize size={18} />}
            </button>
            <div
              className="profile-avatar"
              title={host ? "Ведущий" : player?.name || "Гость"}
            >
              {player ? player.name.slice(0, 1) : <Monitor size={18} />}
            </div>
          </div>
        </header>
        <main>
          <section className="page-intro">
            <div>
              <div className="eyebrow">
                <span />
                ИНТЕЛЛЕКТУАЛЬНЫЙ ВЫЗОВ
              </div>
              <h1>
                {game ? game.title : "Знания решают"}
                <span className="title-dot">.</span>
              </h1>
              <p>
                {game
                  ? `${host ? "Пульт ведущего" : player ? `${player.name} · ${game.teams.find((t) => t.id === player.teamId)?.name}` : "Командная игра"} · ${game.phase === "finished" ? "Игра завершена" : "Каждый ответ приближает к победе"}`
                  : "Шесть IT-направлений. Ваша команда. Игра, в которой думают."}
              </p>
            </div>
            <div className="intro-actions">
              {!game ? (
                <>
                  <button
                    className="secondary"
                    onClick={() => setModal("join")}
                  >
                    <Link size={16} />
                    Войти по коду
                  </button>
                  <button
                    className="primary"
                    onClick={() => setModal("create")}
                    disabled={!connected || restoring}
                  >
                    <Plus size={18} />
                    Создать игру
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="secondary"
                    onClick={() => setModal("share")}
                  >
                    <Users size={16} />
                    {host ? "Пригласить" : "Комната"}
                    <span className="button-code">{game.code}</span>
                  </button>
                  <button
                    className="icon-button exit-button"
                    title="Покинуть комнату"
                    aria-label="Покинуть комнату"
                    onClick={requestExit}
                  >
                    <LogOut size={18} />
                  </button>
                </>
              )}
            </div>
          </section>
          {restoring && (
            <div className="notice">
              <Loader2 className="spin" size={17} />
              Восстанавливаем сохранённую игру…
            </div>
          )}
          {!connected && (
            <div className="notice warning">
              <AlertCircle size={17} />
              Связь с сервером потеряна. Ответы временно не отправляются. Игра
              восстановится автоматически.
            </div>
          )}
          {page === "board" && (
            <>
              <section className="hero-banner">
                <div className="hero-copy">
                  <span className="hero-tag">
                    <span className="live-dot" />
                    {game?.phase === "finished"
                      ? "ФИНИШНАЯ ПРЯМАЯ ПРОЙДЕНА"
                      : game?.phase === "lobby"
                        ? "ЖДЁМ УЧАСТНИКОВ"
                        : game
                          ? "ИГРА ИДЁТ"
                          : "ВАША СЛЕДУЮЩАЯ ПОБЕДА НАЧИНАЕТСЯ ЗДЕСЬ"}
                  </span>
                  <h2>
                    {game?.phase === "lobby" ? (
                      <>
                        Хорошая игра начинается
                        <br />с хорошей компании.
                      </>
                    ) : game?.phase === "finished" ? (
                      <>
                        Сыграно с умом.
                        <br />
                        Победа за знаниями.
                      </>
                    ) : (
                      <>
                        Думайте смело.
                        <br />
                        Играйте вместе.
                      </>
                    )}
                  </h2>
                  <p>
                    {game ? (
                      <>
                        Комната <strong>{game.code}</strong>{" "}
                        <span className="hero-copy-dot">·</span> {online} в сети{" "}
                        <span className="hero-copy-dot">·</span> {played} / 30
                        вопросов
                      </>
                    ) : (
                      <>
                        Выбирайте вопрос, находите ответ,
                        <br className="mobile-break" /> забирайте баллы.
                      </>
                    )}
                  </p>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="orbit orbit-one" />
                  <div className="orbit orbit-two" />
                  <div className="orbit orbit-three" />
                  <div className="art-dot dot-one" />
                  <div className="art-dot dot-two" />
                  <span className="art-symbol symbol-code">&lt;/&gt;</span>
                  <span className="art-symbol symbol-bracket">{"{ }"}</span>
                  <span className="art-symbol symbol-plus">+</span>
                  <div className="art-spark">✳</div>
                  <div className="art-label">THINK. PLAY. WIN.</div>
                </div>
                <div className="hero-side-note">
                  IT EDITION <span>2026</span>
                </div>
              </section>
              <div className="game-layout">
                <section className="board-area">{renderBoard()}</section>
                <aside className="right-column">
                  <section className="score-panel">
                    <div className="panel-heading">
                      <div>
                        <Trophy size={18} />
                        <h2>Таблица лидеров</h2>
                      </div>
                      <span className="live-label">
                        <span className="live-dot" />
                        LIVE
                      </span>
                    </div>
                    <div className="segmented">
                      <button
                        className={teamView ? "active" : ""}
                        onClick={() => setTeamView(true)}
                      >
                        Команды
                      </button>
                      <button
                        className={!teamView ? "active" : ""}
                        onClick={() => setTeamView(false)}
                      >
                        Участники
                      </button>
                    </div>
                    {renderRank(true)}
                    <div className="score-panel-footer">
                      <span className="live-dot" />
                      Счёт обновляется автоматически
                    </div>
                  </section>
                  <section className="how-card">
                    <div className="how-heading">
                      <span className="outlined-icon">
                        <Play size={15} />
                      </span>
                      <h3>
                        {game
                          ? "Правила этой игры"
                          : "От идеи до игры — минута"}
                      </h3>
                    </div>
                    {game ? (
                      <div className="rules-summary">
                        <p>
                          <Clock size={16} />
                          <span>На ответ</span>
                          <strong>
                            {game.timer ? `${game.timer} сек.` : "Без таймера"}
                          </strong>
                        </p>
                        <p>
                          <Minus size={16} />
                          <span>Ошибка</span>
                          <strong>
                            {game.penalty ? "Минус баллы" : "Без штрафа"}
                          </strong>
                        </p>
                        <p>
                          <Users size={16} />
                          <span>Зачёт</span>
                          <strong>Личный + командный</strong>
                        </p>
                        <button
                          className="text-button"
                          onClick={() => setModal("help")}
                        >
                          Все правила <ArrowUpRight size={14} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <ol className="steps">
                          <li>
                            <span>01</span>
                            <div>
                              <strong>Создайте комнату</strong>
                              <p>Назовите игру и команды</p>
                            </div>
                          </li>
                          <li>
                            <span>02</span>
                            <div>
                              <strong>Пригласите участников</strong>
                              <p>По коду или QR-коду</p>
                            </div>
                          </li>
                          <li>
                            <span>03</span>
                            <div>
                              <strong>Пусть победят знания</strong>
                              <p>Ответы — с личных устройств</p>
                            </div>
                          </li>
                        </ol>
                        <button
                          className="text-button"
                          onClick={() => setModal("help")}
                        >
                          Подробнее о правилах <ArrowUpRight size={14} />
                        </button>
                      </>
                    )}
                  </section>
                </aside>
              </div>
            </>
          )}
          {page === "players" && (
            <section className="content-panel">
              <div className="section-heading">
                <div>
                  <h2>
                    Участники{" "}
                    <span className="subtle-badge">
                      {game?.players.length || 0}
                    </span>
                  </h2>
                  <p>
                    Вместе интереснее. Каждый участник приносит баллы команде.
                  </p>
                </div>
                {game && (
                  <button
                    className="secondary"
                    onClick={() => setModal("share")}
                  >
                    <Plus size={16} />
                    Пригласить
                  </button>
                )}
              </div>
              {!game ? (
                <Empty
                  icon={<Users size={35} />}
                  title="Соберём команду?"
                  text="Создайте игру или присоединитесь к комнате ведущего."
                  action={
                    <button
                      className="primary"
                      onClick={() => setModal("create")}
                    >
                      <Plus size={17} />
                      Создать игру
                    </button>
                  }
                />
              ) : game.players.length === 0 ? (
                <Empty
                  icon={<Radio size={35} />}
                  title="Комната ждёт участников"
                  text={`Передайте участникам код ${game.code} или ссылку для подключения.`}
                  action={
                    <button
                      className="primary"
                      onClick={() => setModal("share")}
                    >
                      Пригласить участников
                    </button>
                  }
                />
              ) : (
                <div className="teams-grid">
                  {game.teams.map((t, i) => (
                    <div
                      className="team-card"
                      key={t.id}
                      style={{ "--team": teamColors[i] } as React.CSSProperties}
                    >
                      <div className="team-card-head">
                        <div className="team-avatar">{t.name.slice(0, 1)}</div>
                        <h3>{t.name}</h3>
                        <b>
                          {number(t.score)}
                          <small> баллов</small>
                        </b>
                      </div>
                      {game.players
                        .filter((p) => p.teamId === t.id)
                        .map((p) => (
                          <div className="participant-row" key={p.id}>
                            <span
                              className={`live-dot ${p.online ? "" : "offline"}`}
                            />
                            <span>
                              {p.name}
                              {p.id === player?.id && <small> (вы)</small>}
                            </span>
                            <strong>{number(p.score)}</strong>
                          </div>
                        ))}
                      {!game.players.some((p) => p.teamId === t.id) && (
                        <p className="muted">Пока нет участников</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {page === "results" && (
            <section className="content-panel results-panel">
              <div className="section-heading">
                <div>
                  <h2>
                    {game?.phase === "finished" ? "Итоги игры" : "Результаты"}
                  </h2>
                  <p>
                    {game
                      ? "Командный дух и личные достижения — всё считается."
                      : "Большие победы начинаются с первого вопроса."}
                  </p>
                </div>
                {game && (
                  <button className="secondary" onClick={exportResults}>
                    <Download size={16} />
                    Сохранить JSON
                  </button>
                )}
              </div>
              {!game ? (
                <Empty
                  icon={<Trophy size={38} />}
                  title="Здесь будут ваши победы"
                  text="Начните игру, чтобы следить за личным и командным счётом."
                  action={
                    <button
                      className="primary"
                      onClick={() => setModal("create")}
                    >
                      Создать игру <ArrowRight size={16} />
                    </button>
                  }
                />
              ) : (
                <>
                  {game.phase === "finished" && (
                    <div className="winner-banner">
                      <div className="winner-trophy">
                        <Trophy size={46} />
                      </div>
                      <span className="eyebrow">
                        {rankedTeams.length > 1 &&
                        rankedTeams[0].score === rankedTeams[1].score
                          ? "ПОБЕДУ РАЗДЕЛЯЮТ"
                          : "КОМАНДА-ПОБЕДИТЕЛЬ"}
                      </span>
                      <h2>
                        {rankedTeams
                          .filter((t) => t.score === rankedTeams[0]?.score)
                          .map((t) => t.name)
                          .join(" и ")}
                      </h2>
                      <p>
                        {number(rankedTeams[0]?.score || 0)} баллов · {played}{" "}
                        сыгранных вопросов
                      </p>
                    </div>
                  )}
                  <div className="results-summary">
                    <div>
                      <strong>{played}</strong>
                      <span>вопросов сыграно</span>
                    </div>
                    <div>
                      <strong>{game.players.length}</strong>
                      <span>участников</span>
                    </div>
                    <div>
                      <strong>{game.teams.length}</strong>
                      <span>команд</span>
                    </div>
                    <div>
                      <strong>
                        {game.phase === "finished" ? "Финиш" : "В игре"}
                      </strong>
                      <span>статус партии</span>
                    </div>
                  </div>
                  <div className="segmented results-segmented">
                    <button
                      className={teamView ? "active" : ""}
                      onClick={() => setTeamView(true)}
                    >
                      Командный зачёт
                    </button>
                    <button
                      className={!teamView ? "active" : ""}
                      onClick={() => setTeamView(false)}
                    >
                      Личный зачёт
                    </button>
                  </div>
                  {renderRank()}
                  {game.phase !== "finished" && (
                    <p className="results-note">
                      <Radio size={15} />
                      Промежуточные результаты. Игра ещё продолжается.
                    </p>
                  )}
                </>
              )}
            </section>
          )}
          {page === "library" && (
            <section className="content-panel library-panel">
              <div className="section-heading">
                <div>
                  <h2>
                    Банк вопросов <span className="subtle-badge">30</span>
                  </h2>
                  <p>
                    Шесть направлений, пять уровней сложности. Найдите свой
                    вызов.
                  </p>
                </div>
                <label className="search-box">
                  <Search size={17} />
                  <input
                    placeholder="Поиск по вопросам…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              {catalog.map((c, ci) => {
                const list = c.questions.filter((q) =>
                  `${q.text} ${q.direction} ${c.title}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                );
                const Icon = icons[c.id];
                return !list.length ? null : (
                  <div className="library-category" key={c.id}>
                    <div
                      className="library-category-title"
                      style={{ color: colors[ci] }}
                    >
                      <Icon size={19} />
                      <h3>{c.title}</h3>
                      <span>{list.length}</span>
                    </div>
                    {list.map((q) => (
                      <button
                        className="library-question"
                        key={q.id}
                        onClick={() =>
                          setPreview({
                            category: c,
                            index: c.questions.findIndex((x) => x.id === q.id),
                          })
                        }
                      >
                        <span>{q.value}</span>
                        <div>
                          <small>
                            {q.direction}
                            {q.manual
                              ? " · Развёрнутый ответ"
                              : " · Короткий ответ"}
                          </small>
                          <p>{q.text}</p>
                        </div>
                        <ChevronRight size={17} />
                      </button>
                    ))}
                  </div>
                );
              })}
              {catalog.length > 0 &&
                !catalog.some((c) =>
                  c.questions.some((q) =>
                    `${q.text} ${q.direction} ${c.title}`
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  ),
                ) && (
                  <Empty
                    icon={<Search size={32} />}
                    title="Ничего не найдено"
                    text="Попробуйте другой запрос, например «Python» или «память»."
                  />
                )}
              <p className="library-note">
                <BookOpen size={15} />
                Стартовый набор · В этой версии используется встроенный банк
                вопросов.
              </p>
            </section>
          )}
          <footer className="main-footer">
            <span>Учиться — значит играть на опережение.</span>
            <span>
              <ShieldCheck size={13} />
              Данные хранятся на компьютере ведущего
            </span>
          </footer>
        </main>
      </div>
      {modal === "create" && (
        <Modal
          title="Новая игра"
          subtitle="Всё начинается с вашей команды."
          onClose={() => setModal("")}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              perform(async () =>
                remember(await rpc("create", { title, teams, timer, penalty })),
              );
            }}
          >
            <label className="field">
              Название игры
              <input
                value={title}
                maxLength={80}
                required
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <div className="field">
              <div className="field-label-row">
                <span>Команды</span>
                <small>От 1 до 8</small>
              </div>
              <div className="team-inputs">
                {teams.map((t, i) => (
                  <div key={i}>
                    <span
                      className="team-input-dot"
                      style={{ background: teamColors[i] }}
                    />
                    <input
                      value={t}
                      required
                      maxLength={32}
                      aria-label={`Название команды ${i + 1}`}
                      placeholder={`Команда ${i + 1}`}
                      onChange={(e) =>
                        setTeams(
                          teams.map((v, j) => (i === j ? e.target.value : v)),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Удалить команду"
                      disabled={teams.length === 1}
                      onClick={() => setTeams(teams.filter((_, j) => i !== j))}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="text-button add-team"
                type="button"
                disabled={teams.length >= 8}
                onClick={() => setTeams([...teams, ""])}
              >
                <Plus size={15} />
                Добавить команду
              </button>
            </div>
            <div className="form-two-columns">
              <label className="field">
                Время на ответ
                <select
                  value={timer}
                  onChange={(e) => setTimer(Number(e.target.value))}
                >
                  <option value={0}>Без таймера</option>
                  {[30, 60, 90, 120].map((n) => (
                    <option value={n} key={n}>
                      {n} секунд
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                За неверный ответ
                <select
                  value={String(penalty)}
                  onChange={(e) => setPenalty(e.target.value === "true")}
                >
                  <option value="false">Без штрафа</option>
                  <option value="true">Вычесть стоимость</option>
                </select>
              </label>
            </div>
            <div className="form-note">
              <Wifi size={17} />
              <span>
                Участники подключатся по ссылке или QR-коду.
                <br />В локальной сети интернет не нужен.
              </span>
            </div>
            <button
              className="primary full-width"
              disabled={busy || !connected}
            >
              {busy ? (
                <Loader2 className="spin" size={18} />
              ) : (
                <Plus size={18} />
              )}
              Создать комнату
            </button>
          </form>
        </Modal>
      )}
      {modal === "join" && (
        <Modal
          title="Присоединиться к игре"
          subtitle="Ваша команда уже ждёт."
          onClose={() => setModal("")}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              perform(async () => {
                if (!joinInfo) {
                  const result = await rpc("lookup", { code: joinCode });
                  if (result.phase === "finished")
                    throw Error("Эта игра уже завершена.");
                  setJoinInfo(result);
                  setTeamId(result.teams[0]?.id || "");
                } else
                  remember(await rpc("join", { code: joinCode, name, teamId }));
              });
            }}
          >
            <label className="field">
              Код комнаты
              <input
                className="code-input"
                inputMode="numeric"
                pattern="[0-9]{6}"
                placeholder="000000"
                maxLength={6}
                required
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.replace(/\D/g, ""));
                  setJoinInfo(null);
                }}
              />
            </label>
            {joinInfo && (
              <>
                <div className="join-game-title">
                  <Radio size={18} />
                  {joinInfo.title}
                </div>
                <label className="field">
                  Ваше имя
                  <input
                    value={name}
                    required
                    maxLength={32}
                    placeholder="Например, Алексей"
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label className="field">
                  Ваша команда
                  <select
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value)}
                  >
                    {joinInfo.teams.map((t) => (
                      <option value={t.id} key={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <button
              className="primary full-width"
              disabled={busy || !connected}
            >
              {busy ? (
                <Loader2 size={17} className="spin" />
              ) : (
                <ArrowRight size={17} />
              )}{" "}
              {joinInfo ? "Войти в игру" : "Найти комнату"}
            </button>
            <p className="form-footnote">
              Устройство должно быть в одной сети с ведущим
              <br />
              или иметь доступ к адресу игрового сервера.
            </p>
          </form>
        </Modal>
      )}
      {modal === "share" && game && (
        <Modal
          title="Хорошая компания — по ссылке"
          subtitle="Пригласите участников в вашу комнату."
          onClose={() => setModal("")}
        >
          <div className="share-qr">
            <QRCodeSVG
              value={joinUrl}
              size={158}
              bgColor="#ffffff"
              fgColor="#191323"
              marginSize={3}
            />
          </div>
          <div className="room-code-label">КОД КОМНАТЫ</div>
          <button
            className="room-code"
            title="Скопировать код"
            onClick={() => copy(game.code)}
          >
            {game.code}
            <Copy size={18} />
          </button>
          <div className="copy-field">
            <input
              aria-label="Ссылка для подключения"
              readOnly
              value={joinUrl}
            />
            <button
              className="icon-button"
              aria-label="Скопировать ссылку"
              onClick={() => copy(joinUrl)}
            >
              <Copy size={18} />
            </button>
          </div>
          <div className="form-note">
            <Wifi size={18} />
            <span>
              Откройте ссылку на устройствах участников. Для работы без
              интернета подключите все устройства к одной сети.
            </span>
          </div>
          {localUrls.length > 0 && (
            <details className="network-details">
              <summary>Адреса компьютера в локальной сети</summary>
              {localUrls.map((u) => (
                <button
                  className="network-url"
                  key={u}
                  onClick={() => setShareBase(u)}
                >
                  {u}{" "}
                  {shareBase === u ? (
                    <Check size={14} />
                  ) : (
                    <span>Использовать</span>
                  )}
                </button>
              ))}
              <p>
                Разрешите входящие подключения к порту сервера в брандмауэре.
                Адрес для QR-кода выбирается выше.
              </p>
            </details>
          )}
        </Modal>
      )}
      {modal === "settings" && (
        <Modal
          title="Настройки пространства"
          subtitle="Ваше подключение и правила партии."
          onClose={() => setModal("")}
        >
          <div className="settings-info">
            <p>
              <Wifi size={18} />
              <span>Подключение</span>
              <b>{connected ? "Активно" : "Нет связи"}</b>
            </p>
            <p>
              <BookOpen size={18} />
              <span>Банк вопросов</span>
              <b>IT Edition · 30 вопросов</b>
            </p>
            <p>
              <Clock size={18} />
              <span>Таймер</span>
              <b>
                {game
                  ? game.timer
                    ? `${game.timer} сек.`
                    : "Без ограничений"
                  : "При создании игры"}
              </b>
            </p>
            <p>
              <ShieldCheck size={18} />
              <span>Сохранение</span>
              <b>Автоматически</b>
            </p>
          </div>
          {session && (
            <div className="session-key">
              <h3>Ключ восстановления</h3>
              <p>
                Сохраните его, чтобы вернуться в эту комнату с другого браузера.
                Никому не передавайте ключ ведущего.
              </p>
              <button
                className="secondary full-width"
                onClick={() => copy(JSON.stringify(session))}
              >
                <Copy size={15} />
                Скопировать ключ
              </button>
              <details className="key-details">
                <summary>Показать ключ для ручного копирования</summary>
                <textarea
                  aria-label="Секретный ключ сессии"
                  readOnly
                  value={JSON.stringify(session)}
                  rows={4}
                />
              </details>
            </div>
          )}
          <Restore
            onRestore={(s) =>
              perform(async () => {
                const result = await rpc("resume", s);
                remember(result);
                notify("Сессия восстановлена");
              })
            }
          />
          <div className="form-note">
            <Settings size={18} />
            <span>
              Название, команды, штрафы и таймер задаются перед началом партии.
              В текущей игре они не меняются.
            </span>
          </div>
        </Modal>
      )}
      {modal === "help" && (
        <Modal
          title="Игра, в которой думают"
          subtitle="Коротко о главном."
          onClose={() => setModal("")}
        >
          <div className="help-steps">
            {[
              [
                "Создайте пространство",
                "Ведущий создаёт комнату, задаёт команды, время на ответ и правило штрафов.",
              ],
              [
                "Подключите участников",
                "Участники открывают ссылку или QR-код, вводят имя и выбирают команду. У каждого — своё устройство.",
              ],
              [
                "Выберите вопрос",
                "После начала игры ведущий выбирает ячейку. Все участники отвечают одновременно. Отправить ответ можно только один раз.",
              ],
              [
                "Проверьте ответы",
                "По таймеру или кнопке ведущего приём закрывается. Совпавшие короткие ответы засчитываются автоматически. Остальные проверяет ведущий.",
              ],
              [
                "Заберите баллы",
                "Стоимость начисляется каждому правильно ответившему и его команде. Командный счёт — сумма личных. После проверки ячейка блокируется.",
              ],
            ].map(([t, d], i) => (
              <div key={t}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="form-note">
            <Monitor size={19} />
            <span>
              Для проектора откройте комнату ведущего во весь экран. Не
              показывайте участникам пульт во время проверки: на нём видны
              ответы.
            </span>
          </div>
          <button className="primary full-width" onClick={() => setModal("")}>
            Всё понятно <Check size={16} />
          </button>
        </Modal>
      )}
      {preview && (
        <Modal
          title={preview.category.title}
          subtitle={`${preview.category.questions[preview.index].direction} · Знакомство с банком`}
          onClose={() => setPreview(null)}
          wide
        >
          <div className="preview-value">
            {preview.category.questions[preview.index].value}
            <span>баллов</span>
          </div>
          <h3 className="question-text">
            {preview.category.questions[preview.index].text}
          </h3>
          <div className="form-note">
            <BookOpen size={18} />
            <span>
              Это предварительный просмотр. Чтобы отправлять ответы и набирать
              баллы, присоединитесь к игре.
            </span>
          </div>
          <button
            className="primary"
            onClick={() => {
              setPreview(null);
              if (!game) setModal("create");
            }}
          >
            {game ? "Понятно" : "Создать игру"}
            <ArrowRight size={16} />
          </button>
        </Modal>
      )}
      {active && game && (
        <div className="modal-backdrop question-backdrop">
          <div
            className="modal modal-wide live-question"
            ref={questionDialog}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Текущий вопрос"
          >
            <div className="question-top">
              <span className="question-category">
                <span
                  style={{
                    color:
                      colors[
                        catalog.findIndex((c) => c.id === questionCategory?.id)
                      ],
                  }}
                >
                  {questionCategory &&
                    (() => {
                      const I = icons[questionCategory.id];
                      return <I size={20} />;
                    })()}
                </span>
                {questionCategory?.title}
              </span>
              <span className="question-points">
                {active.question.value}
                <small>баллов</small>
              </span>
            </div>
            <div className="question-meta">
              <span>{active.question.direction}</span>
              <span>
                {active.question.manual
                  ? "Развёрнутый ответ"
                  : "Короткий ответ"}
              </span>
              {game.phase === "question" && (
                <span
                  className={`timer ${active.deadline && active.deadline - now < 10000 ? "timer-low" : ""}`}
                >
                  <Clock size={15} />
                  {active.deadline
                    ? `${Math.max(0, Math.ceil((active.deadline - now) / 1000))} сек.`
                    : "Без таймера"}
                </span>
              )}
            </div>
            <h2 className="question-text">{active.question.text}</h2>
            {host ? (
              <>
                {game.phase === "question" ? (
                  <>
                    <div className="answer-progress">
                      <div>
                        <Users size={19} />
                        <span>Получено ответов</span>
                        <strong>
                          {active.submissionCount}{" "}
                          <small>/ {game.players.length}</small>
                        </strong>
                      </div>
                      <div className="progress-track">
                        <span
                          style={{
                            width: `${(active.submissionCount / Math.max(1, game.players.length)) * 100}%`,
                          }}
                        />
                      </div>
                      <p>Участники пишут ответы на своих устройствах.</p>
                    </div>
                    <button
                      className="primary full-width"
                      disabled={busy}
                      onClick={() => action("review")}
                    >
                      <CheckCheck size={18} />
                      Закрыть приём и проверить
                    </button>
                  </>
                ) : (
                  <>
                    <div className="correct-answer">
                      <span>
                        <CheckCircle2 size={16} />
                        ЭТАЛОННЫЙ ОТВЕТ
                      </span>
                      <p>{active.question.answer}</p>
                    </div>
                    <div className="review-heading">
                      <h3>
                        Ответы участников <span>{active.submissionCount}</span>
                      </h3>
                      <small>Совпадения засчитаны автоматически</small>
                    </div>
                    <div className="submissions">
                      {!active.submissionCount ? (
                        <p className="muted">
                          Никто не отправил ответ. Можно завершить вопрос.
                        </p>
                      ) : (
                        Object.entries(active.submissions).map(([id, s]) => (
                          <div
                            className={`submission ${s.grade || ""}`}
                            key={id}
                          >
                            <div className="submission-who">
                              <strong>
                                {game.players.find((p) => p.id === id)?.name}
                              </strong>
                              <small>
                                {
                                  game.teams.find(
                                    (t) =>
                                      t.id ===
                                      game.players.find((p) => p.id === id)
                                        ?.teamId,
                                  )?.name
                                }
                              </small>
                            </div>
                            <p>{s.text}</p>
                            <div className="grade-buttons">
                              <button
                                className={
                                  s.grade === "correct" ? "grade-correct" : ""
                                }
                                disabled={busy}
                                onClick={() =>
                                  action("grade", {
                                    playerId: id,
                                    grade: "correct",
                                  })
                                }
                              >
                                <Check size={16} />
                                Верно
                              </button>
                              <button
                                className={
                                  s.grade === "wrong" ? "grade-wrong" : ""
                                }
                                disabled={busy}
                                onClick={() =>
                                  action("grade", {
                                    playerId: id,
                                    grade: "wrong",
                                  })
                                }
                              >
                                <X size={16} />
                                Неверно
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <button
                      className="primary full-width"
                      disabled={
                        busy ||
                        Object.values(active.submissions).some((s) => !s.grade)
                      }
                      onClick={() => action("finishQuestion")}
                    >
                      Завершить вопрос <ArrowRight size={17} />
                    </button>
                    <p className="form-footnote">
                      После завершения ячейка станет недоступной.
                    </p>
                  </>
                )}
              </>
            ) : (
              <>
                {game.phase === "question" ? (
                  mySubmission ? (
                    <div className="answer-sent">
                      <CheckCircle2 size={39} />
                      <h3>Ответ отправлен</h3>
                      <p>Изменить его уже нельзя. Ждём проверки ведущего.</p>
                      <blockquote>{mySubmission.text}</blockquote>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        perform(() => rpc("answer", { text: answer }));
                      }}
                    >
                      <label className="field">
                        Ваш ответ
                        <textarea
                          autoFocus
                          rows={4}
                          maxLength={3000}
                          required
                          value={answer}
                          onChange={(e) => setAnswer(e.target.value)}
                          placeholder="Запишите свой ответ здесь…"
                        />
                      </label>
                      <div className="answer-form-bottom">
                        <span>
                          <Lock size={13} />
                          Одна попытка. Ответ нельзя изменить.
                        </span>
                        <button
                          className="primary"
                          disabled={
                            busy ||
                            !connected ||
                            !answer.trim() ||
                            (!!active.deadline && now >= active.deadline)
                          }
                        >
                          <Send size={16} />
                          Отправить
                        </button>
                      </div>
                    </form>
                  )
                ) : (
                  <>
                    <div className="correct-answer">
                      <span>
                        <CheckCircle2 size={16} />
                        ПРАВИЛЬНЫЙ ОТВЕТ
                      </span>
                      <p>{active.question.answer}</p>
                    </div>
                    <div className="player-result">
                      {mySubmission?.grade === "correct" ? (
                        <>
                          <CheckCircle2 size={35} className="green" />
                          <h3>Отлично! +{active.question.value} баллов</h3>
                          <p>И вам, и вашей команде.</p>
                        </>
                      ) : mySubmission?.grade === "wrong" ? (
                        <>
                          <X size={35} className="pink" />
                          <h3>В этот раз не получилось</h3>
                          <p>
                            {game.penalty
                              ? `−${active.question.value} баллов. `
                              : "Без потери баллов. "}
                            Следующий вопрос — новый шанс.
                          </p>
                        </>
                      ) : mySubmission ? (
                        <>
                          <Loader2 className="spin" size={31} />
                          <h3>Ведущий проверяет ответ</h3>
                          <p>Результат появится автоматически.</p>
                        </>
                      ) : (
                        <>
                          <Clock size={32} />
                          <h3>Время на ответ закончилось</h3>
                          <p>Подготовьтесь к следующему вопросу.</p>
                        </>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {game?.phase === "finished" && page !== "results" && (
        <button
          className="floating-result primary"
          onClick={() => setPage("results")}
        >
          <Trophy size={19} />
          Игра завершена — посмотреть итоги <ArrowRight size={17} />
        </button>
      )}
      {confirm && (
        <Modal title={confirm.title} onClose={() => setConfirm(null)}>
          <p className="confirm-text">{confirm.body}</p>
          <div className="confirm-actions">
            <button className="secondary" onClick={() => setConfirm(null)}>
              Отмена
            </button>
            <button className="primary" onClick={confirm.run}>
              Подтвердить
            </button>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <AlertCircle size={18} />
          {toast}
          <button aria-label="Закрыть уведомление" onClick={() => setToast("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
function Restore({ onRestore }: { onRestore: (s: Session) => void }) {
  const [show, setShow] = useState(false),
    [key, setKey] = useState(""),
    [error, setError] = useState("");
  return (
    <div className="restore">
      <button className="text-button" onClick={() => setShow(!show)}>
        <RotateCcw size={14} />
        Восстановить по ключу
      </button>
      {show && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const s = JSON.parse(key);
              if (typeof s.code !== "string" || typeof s.token !== "string")
                throw Error();
              setError("");
              onRestore(s);
            } catch {
              setError("Вставьте полный ключ в формате JSON.");
            }
          }}
        >
          <textarea
            aria-label="Ключ восстановления"
            rows={3}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Вставьте сохранённый ключ…"
          />
          {error && <p className="pink">{error}</p>}
          <button className="secondary full-width" disabled={!key.trim()}>
            Восстановить
          </button>
        </form>
      )}
    </div>
  );
}
export default App;
