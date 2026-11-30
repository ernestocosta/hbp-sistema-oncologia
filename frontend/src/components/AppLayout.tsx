import { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard, Users, CalendarDays, FileBarChart2, History, UserCog,
  LogOut, Menu, X, ShieldCheck, Database, Droplets, AlertTriangle,
  FlaskConical, Activity, Pill, Beaker, Stethoscope, Microscope,
  ChevronDown, Search, Bell, Settings, Shield, Loader2, MessageCircle,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import logoControlDesk from '@/assets/logo-controldesk.png';

// ─── Navegação (Proposta A: barra superior com menus agrupados) ─────────────
type NavKey =
  | 'dashboard' | 'pacientes' | 'agenda' | 'farmacia' | 'relatorios'
  | 'extravasamento' | 'reacao' | 'derramamento'
  | 'monpac' | 'monoral' | 'epro' | 'outras' | 'pesquisa'
  | 'cadastros' | 'solicitacoes' | 'auditoria' | 'usuarios';

type NavItem = { to: string; label: string; desc: string; icon: LucideIcon };

const ITEMS: Record<NavKey, NavItem> = {
  dashboard: { to: '/dashboard', label: 'Dashboard', desc: 'Indicadores gerais', icon: LayoutDashboard },
  pacientes: { to: '/pacientes', label: 'Pacientes', desc: 'Cadastro e acompanhamento', icon: Users },
  agenda: { to: '/agenda', label: 'Agenda', desc: 'Sessões e agendamentos', icon: CalendarDays },
  farmacia: { to: '/farmacia', label: 'Farmácia', desc: 'Preparo e dispensação', icon: Beaker },
  relatorios: { to: '/relatorios', label: 'Relatórios', desc: 'Exportação e consolidados', icon: FileBarChart2 },
  extravasamento: { to: '/extravasamento', label: 'Extravasamento', desc: 'Registro e acompanhamento de extravasamentos', icon: Droplets },
  reacao: { to: '/reacao-infusional', label: 'Reação Infusional', desc: 'Reações durante a infusão', icon: AlertTriangle },
  derramamento: { to: '/derramamento', label: 'Derramamento', desc: 'Derramamento de quimioterápicos', icon: FlaskConical },
  monpac: { to: '/monitoramento-paciente', label: 'Monitoramento Paciente', desc: 'Acompanhamento pós-infusão', icon: Activity },
  monoral: { to: '/monitoramento-oral', label: 'Monitoramento Oral', desc: 'Quimioterapia oral em domicílio', icon: Pill },
  epro: { to: '/monitoramento-epro', label: 'Monitoramento ePRO', desc: 'Questionário pós-quimio pelo WhatsApp', icon: MessageCircle },
  outras: { to: '/outras-especialidades', label: 'Outras Especialidades Médica', desc: 'Pacientes não oncológicos (dermato, reumato…)', icon: Stethoscope },
  pesquisa: { to: '/pesquisa-clinica', label: 'Pesquisa Clínica', desc: 'Pacientes em estudos clínicos', icon: Microscope },
  cadastros: { to: '/cadastros', label: 'Cadastros', desc: 'Protocolos, medicamentos, médicos', icon: Database },
  solicitacoes: { to: '/solicitacoes', label: 'Solicitações', desc: 'Pedidos de acesso pendentes', icon: ShieldCheck },
  auditoria: { to: '/auditoria', label: 'Auditoria', desc: 'Histórico de alterações', icon: History },
  usuarios: { to: '/usuarios', label: 'Usuários', desc: 'Acessos e perfis', icon: UserCog },
};

const TOP: NavKey[] = ['dashboard', 'pacientes', 'agenda', 'farmacia'];
const GROUPS: { id: string; label: string; icon: LucideIcon; items: NavKey[] }[] = [
  { id: 'ev', label: 'Eventos adversos', icon: Shield, items: ['extravasamento', 'reacao', 'derramamento'] },
  { id: 'mo', label: 'Monitoramento', icon: Activity, items: ['monpac', 'monoral', 'epro'] },
  { id: 'es', label: 'Especialidades', icon: Stethoscope, items: ['outras', 'pesquisa'] },
];
const END: NavKey[] = ['relatorios'];
const ADMIN: NavKey[] = ['cadastros', 'solicitacoes', 'auditoria', 'usuarios'];

const C = {
  green: '#4E7D32',
  item: 'flex h-[38px] items-center gap-[7px] whitespace-nowrap rounded-[10px] px-2.5 text-[13.5px] font-medium text-[#3B4654] transition-colors hover:bg-[#F1F5F2]',
  itemOn: 'bg-[#4E7D32] text-white hover:bg-[#4E7D32]',
  iconBtn: 'relative flex h-[38px] w-[38px] items-center justify-center rounded-[10px] text-[#3B4654] transition-colors hover:bg-[#F1F5F2]',
  dd: 'absolute top-[calc(100%+6px)] z-50 min-w-[260px] rounded-[14px] border border-[#E5E9EF] bg-white p-2 shadow-[0_12px_32px_rgba(16,24,40,0.14)]',
  ddItem: 'flex w-full items-start gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] font-medium text-[#1F2933] transition-colors hover:bg-[#F1F5F2]',
  ddIcon: 'flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-[#EEF4EA] text-[#4E7D32]',
  ddTitle: 'mx-2.5 mb-1 mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#8A96A3]',
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}

function DropdownLink({ k, badge }: { k: NavKey; badge?: number }) {
  const it = ITEMS[k];
  const Icon = it.icon;
  return (
    <NavLink to={it.to} role="menuitem" className={({ isActive }) => cn(C.ddItem, isActive && 'bg-[#F1F5F2]')}>
      <span className={C.ddIcon}><Icon className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        {it.label}
        <span className="mt-0.5 block text-[11.5px] font-normal text-[#6B7785]">{it.desc}</span>
      </span>
      {badge ? (
        <span className="mt-1 rounded-full bg-[#C2414B] px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span>
      ) : null}
    </NavLink>
  );
}

// ─── Busca rápida (Ctrl K): telas + pacientes ──────────────────────────────
type PatientHit = { id: string; name: string; medicalRecord: string | null };
type PaletteRow = { kind: 'patient'; p: PatientHit } | { kind: 'screen'; k: NavKey };

function CommandPalette({ keys, onClose }: { keys: NavKey[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data: patients, isFetching } = useQuery({
    queryKey: ['palette-patients', debounced],
    enabled: debounced.length >= 2,
    queryFn: async () => {
      const res = await api<PatientHit[] | { data?: PatientHit[] }>('/patients?search=' + encodeURIComponent(debounced));
      const list = Array.isArray(res) ? res : (res?.data ?? []);
      return list.slice(0, 5);
    },
  });

  const rows: PaletteRow[] = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const screens = keys
      .filter((k) => !qq || ITEMS[k].label.toLowerCase().includes(qq) || ITEMS[k].desc.toLowerCase().includes(qq))
      .slice(0, qq ? 8 : 6);
    const pats = debounced.length >= 2 ? patients ?? [] : [];
    return [
      ...pats.map((p) => ({ kind: 'patient' as const, p })),
      ...screens.map((k) => ({ kind: 'screen' as const, k })),
    ];
  }, [q, debounced, patients, keys]);

  useEffect(() => { if (sel >= rows.length) setSel(0); }, [rows.length, sel]);

  function pick(i: number) {
    const r = rows[i];
    if (!r) return;
    onClose();
    if (r.kind === 'screen') navigate(ITEMS[r.k].to);
    else navigate('/pacientes/' + r.p.id);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => (s + 1) % Math.max(1, rows.length)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => (s - 1 + rows.length) % Math.max(1, rows.length)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  }

  const patientRows = rows.filter((r) => r.kind === 'patient');
  const screenRows = rows.filter((r) => r.kind === 'screen');

  function Row({ r, i }: { r: PaletteRow; i: number }) {
    const Icon = r.kind === 'screen' ? ITEMS[r.k].icon : Users;
    const title = r.kind === 'screen' ? ITEMS[r.k].label : r.p.name;
    const sub = r.kind === 'screen' ? ITEMS[r.k].desc : 'Prontuário ' + (r.p.medicalRecord ?? '—');
    return (
      <button type="button" onMouseEnter={() => setSel(i)} onClick={() => pick(i)}
        className={cn('flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left', i === sel && 'bg-[#F1F5F2]')}>
        <span className={C.ddIcon}><Icon className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-sm font-medium text-[#1F2933]">{title}</b>
          <small className="block truncate text-xs text-[#6B7785]">{sub}</small>
        </span>
        {i === sel && <kbd className="rounded border border-[#DDE3EA] bg-white px-1.5 text-[10.5px] text-[#6B7785]">Enter</kbd>}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-start justify-center bg-[rgba(16,24,40,0.45)] px-4 pb-4 pt-[90px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Busca rápida" className="w-full max-w-[640px] overflow-hidden rounded-[18px] bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]">
        <div className="flex items-center gap-2.5 border-b border-[#E5E9EF] px-4 py-3.5 text-[#6B7785]">
          {isFetching ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Search className="h-[18px] w-[18px]" />}
          <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={onKeyDown}
            placeholder="Buscar paciente, prontuário ou tela…" autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#1F2933] outline-none" />
          <kbd className="rounded border border-[#DDE3EA] bg-white px-1.5 text-[10.5px]">Esc</kbd>
        </div>
        <div className="max-h-[min(380px,60vh)] overflow-auto p-2">
          {patientRows.length > 0 && <h6 className={C.ddTitle}>Pacientes</h6>}
          {rows.map((r, i) => r.kind === 'patient' ? <Row key={'p' + r.p.id} r={r} i={i} /> : null)}
          {screenRows.length > 0 && <h6 className={C.ddTitle}>Telas</h6>}
          {rows.map((r, i) => r.kind === 'screen' ? <Row key={'s' + r.k} r={r} i={i} /> : null)}
          {!rows.length && (
            <div className="p-6 text-center text-sm text-[#6B7785]">
              {debounced.length >= 2 && isFetching ? 'Buscando…' : 'Nada encontrado'}
            </div>
          )}
        </div>
        <div className="flex gap-4 border-t border-[#E5E9EF] px-4 py-2.5 text-[11.5px] text-[#8A96A3]">
          <span>↑↓ navegar</span><span>Enter abrir</span><span>Esc fechar</span>
        </div>
      </div>
    </div>
  );
}

// ─── Layout ─────────────────────────────────────────────────────────────────
export function AppLayout() {
  const { user, loading, signOut, hasRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  const isAdmin = hasRole('admin');
  // Monitoramento ePRO: só coordenação (admin) e enfermagem (editor); visualizador não vê.
  const podeEpro = isAdmin || hasRole('editor');
  const visivel = (k: NavKey) => k !== 'epro' || podeEpro;

  const { data: pendingCount } = useQuery({
    queryKey: ['access-requests-count'],
    queryFn: async () => {
      const list = await api<{ id: string }[]>('/access-requests?status=pending');
      return list.length;
    },
    enabled: isAdmin,
    refetchInterval: 30000,
  });
  const pending = isAdmin ? pendingCount ?? 0 : 0;

  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!loading && user?.pending && location.pathname !== '/aguardando-acesso') {
      navigate('/aguardando-acesso', { replace: true });
    }
  }, [user, loading, navigate, location.pathname]);

  useEffect(() => { setMobileOpen(false); setOpen(null); setPaletteOpen(false); }, [location.pathname]);

  // Fecha menus ao clicar fora; Ctrl/⌘ K abre a busca; Esc fecha tudo.
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpen(null);
    }
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(null);
        setPaletteOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const visibleKeys = useMemo<NavKey[]>(
    () =>
      [...TOP, ...GROUPS.flatMap((g) => g.items), ...END, ...(isAdmin ? ADMIN : [])].filter(
        (k) => k !== 'epro' || podeEpro,
      ),
    [isAdmin, podeEpro],
  );

  if (loading || !user) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F5F7FA]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#4E7D32] border-t-transparent" />
          <p className="text-sm text-slate-500">Carregando...</p>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    setOpen(null);
    await signOut();
    navigate('/login', { replace: true });
  };

  const toggle = (id: string) => setOpen((cur) => (cur === id ? null : id));
  const isActivePath = (to: string) => location.pathname === to || location.pathname.startsWith(to + '/');
  const roleLabel = user.roles.length ? user.roles.join(' · ') : 'Sem perfil';

  const topLink = (k: NavKey) => {
    const it = ITEMS[k];
    const Icon = it.icon;
    return (
      <NavLink key={k} to={it.to} className={({ isActive }) => cn(C.item, isActive && C.itemOn)}>
        <Icon className="hidden h-4 w-4 min-[1480px]:block" />
        {it.label}
      </NavLink>
    );
  };

  const logoutButton = (
    <button type="button" onClick={handleLogout} className={C.ddItem}>
      <span className={cn(C.ddIcon, 'bg-[#F1F4F7] text-[#3B4654]')}><LogOut className="h-4 w-4" /></span>
      <span className="pt-1.5">Sair</span>
    </button>
  );

  return (
    <div className="flex h-full flex-col bg-[#F5F7FA]">
      <header ref={headerRef} className="sticky top-0 z-40 shrink-0 border-b border-[#E5E9EF] bg-white">
        <div className="flex h-16 items-center gap-4 px-4 lg:px-6">
          <button type="button" className={cn(C.iconBtn, 'xl:hidden')} onClick={() => setMobileOpen(true)} aria-label="Abrir menu">
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/dashboard" className="flex shrink-0 items-center gap-2.5" aria-label="Oncologia — início">
            <span className="flex h-[34px] items-center justify-center rounded-[9px] px-1.5" style={{ backgroundColor: C.green }}>
              <img src="/logo-beneficente.png" alt="Beneficente Portuguesa" className="h-6 w-auto object-contain" />
            </span>
            <span className="leading-tight">
              <span className="hidden text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#6B7785] sm:block">Sistema Hospitalar</span>
              <span className="block text-[17px] font-bold leading-none text-[#4E7D32]">Oncologia</span>
            </span>
          </Link>

          <span className="hidden h-[30px] w-px shrink-0 bg-[#E5E9EF] xl:block" />

          <nav aria-label="Principal" className="hidden min-w-0 flex-1 items-center gap-0.5 xl:flex">
            {TOP.map(topLink)}
            {GROUPS.map((g) => {
              const GIcon = g.icon;
              const itens = g.items.filter(visivel);
              const active = itens.some((k) => isActivePath(ITEMS[k].to));
              const isOpen = open === g.id;
              return (
                <div key={g.id} className="relative">
                  <button type="button" aria-haspopup="true" aria-expanded={isOpen} onClick={() => toggle(g.id)}
                    className={cn(C.item, isOpen && !active && 'bg-[#F1F5F2]', active && C.itemOn)}>
                    <GIcon className="hidden h-4 w-4 min-[1480px]:block" />
                    {g.label}
                    <ChevronDown className={cn('h-3.5 w-3.5 opacity-60 transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div role="menu" className={cn(C.dd, 'left-0')}>
                      {itens.map((k) => <DropdownLink key={k} k={k} />)}
                    </div>
                  )}
                </div>
              );
            })}
            {END.map(topLink)}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button type="button" className={C.iconBtn} title="Buscar (Ctrl K)" aria-label="Buscar"
              onClick={() => { setOpen(null); setPaletteOpen(true); }}>
              <Search className="h-[18px] w-[18px]" />
            </button>

            <div className="relative">
              <button type="button" className={cn(C.iconBtn, open === 'bell' && 'bg-[#F1F5F2]')} aria-label="Notificações"
                aria-expanded={open === 'bell'} onClick={() => toggle('bell')}>
                <Bell className="h-[18px] w-[18px]" />
                {pending > 0 && (
                  <span className="absolute right-[5px] top-[5px] flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-white bg-[#C2414B] px-1 text-[10px] font-bold text-white">
                    {pending}
                  </span>
                )}
              </button>
              {open === 'bell' && (
                <div className={cn(C.dd, 'right-0 w-[320px]')}>
                  <h6 className={C.ddTitle}>Notificações</h6>
                  {pending > 0 ? (
                    <Link to="/solicitacoes" className="flex gap-2.5 rounded-[10px] p-2.5 text-[13px] leading-snug hover:bg-[#F1F5F2]">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#C2414B]" />
                      <span>
                        {pending === 1 ? '1 solicitação de acesso aguardando aprovação' : pending + ' solicitações de acesso aguardando aprovação'}
                        <small className="mt-0.5 block text-[11.5px] text-[#8A96A3]">Solicitações</small>
                      </span>
                    </Link>
                  ) : (
                    <p className="px-2.5 py-3 text-[13px] text-[#6B7785]">Nenhuma notificação no momento.</p>
                  )}
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="relative hidden sm:block">
                <button type="button" className={cn(C.iconBtn, open === 'adm' && 'bg-[#F1F5F2]')} aria-label="Administração"
                  aria-expanded={open === 'adm'} onClick={() => toggle('adm')}>
                  <Settings className="h-[18px] w-[18px]" />
                </button>
                {open === 'adm' && (
                  <div role="menu" className={cn(C.dd, 'right-0')}>
                    <h6 className={C.ddTitle}>Administração</h6>
                    {ADMIN.map((k) => <DropdownLink key={k} k={k} badge={k === 'solicitacoes' ? pending : undefined} />)}
                    <div className="mx-1 my-1.5 h-px bg-[#E5E9EF]" />
                    {logoutButton}
                  </div>
                )}
              </div>
            )}

            <div className="relative">
              <button type="button" aria-label="Perfil" aria-expanded={open === 'user'} onClick={() => toggle('user')}
                className={cn('flex h-[38px] items-center rounded-[10px] px-1 transition-colors hover:bg-[#F1F5F2]', open === 'user' && 'bg-[#F1F5F2]')}>
                <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#026673] text-[13px] font-semibold text-white">
                  {initials(user.fullName)}
                </span>
              </button>
              {open === 'user' && (
                <div className={cn(C.dd, 'right-0')}>
                  <div className="px-2.5 pb-2 pt-1.5">
                    <p className="truncate text-sm font-semibold text-[#1F2933]">{user.fullName}</p>
                    <p className="truncate text-xs text-[#6B7785]">{user.email}</p>
                    <p className="mt-1 text-[10.5px] uppercase tracking-[0.07em] text-[#8A96A3]">{roleLabel}</p>
                  </div>
                  <div className="mx-1 mb-1.5 h-px bg-[#E5E9EF]" />
                  {logoutButton}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Menu lateral no celular / telas menores */}
      {mobileOpen && (
        <>
          <div className="fixed inset-0 z-[150] bg-[rgba(16,24,40,0.4)] xl:hidden" onClick={() => setMobileOpen(false)} />
          <aside className="fixed inset-y-0 left-0 z-[160] flex w-[min(300px,86vw)] flex-col overflow-y-auto bg-white px-3.5 py-4 xl:hidden">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-2.5">
                <span className="flex h-[34px] items-center justify-center rounded-[9px] px-1.5" style={{ backgroundColor: C.green }}>
                  <img src="/logo-beneficente.png" alt="" className="h-6 w-auto object-contain" />
                </span>
                <span className="text-[17px] font-bold text-[#4E7D32]">Oncologia</span>
              </span>
              <button type="button" className={C.iconBtn} onClick={() => setMobileOpen(false)} aria-label="Fechar menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {[
              { title: 'Principal', keys: [...TOP, ...END] },
              ...GROUPS.map((g) => ({ title: g.label, keys: g.items.filter(visivel) })),
              ...(isAdmin ? [{ title: 'Administração', keys: ADMIN }] : []),
            ].map((sec) => (
              <div key={sec.title}>
                <h6 className="mx-2 mb-1 mt-3.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#8A96A3]">{sec.title}</h6>
                {sec.keys.map((k) => {
                  const it = ITEMS[k];
                  const Icon = it.icon;
                  return (
                    <NavLink key={k} to={it.to}
                      className={({ isActive }) => cn(
                        'flex items-center gap-2.5 rounded-[9px] px-2 py-2.5 text-sm text-[#1F2933]',
                        isActive ? 'bg-[#4E7D32] text-white' : 'hover:bg-[#F1F5F2]',
                      )}>
                      <Icon className="h-[18px] w-[18px]" />
                      <span className="flex-1">{it.label}</span>
                      {k === 'solicitacoes' && pending > 0 && (
                        <span className="rounded-full bg-[#C2414B] px-1.5 py-0.5 text-[10px] font-bold text-white">{pending}</span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            ))}
            <div className="mt-auto border-t border-[#E5E9EF] pt-3">
              <p className="truncate px-2 text-sm font-semibold">{user.fullName}</p>
              <p className="px-2 text-[10.5px] uppercase tracking-[0.07em] text-[#8A96A3]">{roleLabel}</p>
              <button type="button" onClick={handleLogout}
                className="mt-2 flex w-full items-center gap-2.5 rounded-[9px] px-2 py-2.5 text-sm hover:bg-[#F1F5F2]">
                <LogOut className="h-[18px] w-[18px]" /> Sair
              </button>
            </div>
          </aside>
        </>
      )}

      {paletteOpen && <CommandPalette keys={visibleKeys} onClose={() => setPaletteOpen(false)} />}

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex-1">
          <Outlet />
        </div>
        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[#E5E9EF] bg-white px-4 py-3 text-xs text-[#6B7785] sm:justify-between lg:px-6">
          <span>© {new Date().getFullYear()} Hospital Beneficente Portuguesa — Sistema de Oncologia</span>
          <span className="flex items-center gap-2.5">
            <span>Desenvolvido por</span>
            <img src={logoControlDesk} alt="Control Desk — Tecnologia e Inovação" className="h-8 w-auto" />
          </span>
        </footer>
      </main>
    </div>
  );
}
