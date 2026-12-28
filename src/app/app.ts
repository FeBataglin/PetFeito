import {
  Component,
  ChangeDetectorRef,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Invitation, InvitationResult } from './invitation';
import { ThemeEditor } from './theme-editor';
import { RecordPicker } from './record-picker';
import { PetCard } from './pet-card';
import { ListView, PageLoader } from './list-view';
import { PetRating } from './pet-rating';
import { ReportCard } from './report-card';
import { ReportEditor, newReport } from './report-editor';
import { GoogleButton } from './google-button';
import { DateField } from './date-field';
import { FormsModule } from '@angular/forms';
import {
  LucideLightbulb,
  LucideMenu,
  LucideEllipsis,
  LucideCalendarClock,
  LucideCalendarCheck,
  LucideCalendarX,
  LucideCircleCheck,
  LucideUpload,
  LucideEye,
  LucideEyeOff,
  LucidePawPrint,
  LucideCalendarDays,
  LucideUsers,
  LucideUserRoundCog,
  LucideScissors,
  LucideSettings,
  LucideMegaphone,
  LucideBookHeart,
  LucideStar,
  LucideLogOut,
  LucidePlus,
  LucideChevronLeft,
  LucideChevronRight,
  LucideX,
  LucideCircleUserRound,
} from '@lucide/angular';
import {
  age,
  Booking,
  compress,
  Contact,
  localDay,
  monthLabel,
  MonthlyPet,
  Review,
  ReviewSuggestion,
  Visit,
  Message,
  Panel,
  Pet,
  Report,
  Service,
  Shop,
  Slot,
  TeamMember,
  User,
} from './model';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function pageBackground(base: string, menu: string) {
  // Preserva os fundos já claros quando são diferentes do menu.
  if (luminance(base) >= 0.85 && base.toLowerCase() !== menu.toLowerCase()) return base;

  const tint = [1, 3, 5].map((i) => {
    const channel = parseInt(base.slice(i, i + 2), 16);
    return Math.round(channel * 0.12 + 255 * 0.88).toString(16);
  });
  const background = '#' + tint.join('');
  return background === menu.toLowerCase() ? '#f5f7f6' : background;
}

function readable(background: string, preferred?: string, minimum = 4.5) {
  const light = luminance(background) + 0.05;
  if (preferred) {
    const text = luminance(preferred) + 0.05;
    if (Math.max(light, text) / Math.min(light, text) >= minimum) return preferred;
  }
  return light / 0.05 > 1.05 / light ? '#000' : '#fff';
}

type Page =
  | 'Agenda'
  | 'Pets'
  | 'Tutores'
  | 'Serviços'
  | 'Boletins'
  | 'Avaliações'
  | 'Comunicados'
  | 'Equipe'
  | 'Configurações'
  | 'Minha conta';
type Editor =
  | 'pet'
  | 'servico'
  | 'agendar'
  | 'reagendar'
  | 'avaliar'
  | 'boletim'
  | 'cancelar'
  | 'confirmar'
  | 'excluir'
  | null;

@Component({
  selector: 'app-root',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    DateField,
    GoogleButton,
    InvitationResult,
    LucideLightbulb,
    LucideMenu,
    LucideEllipsis,
    LucideCalendarClock,
    LucideCalendarCheck,
    LucideCalendarX,
    LucideCircleCheck,
    LucideUpload,
    LucideEye,
    LucideEyeOff,
    LucidePawPrint,
    LucideCalendarDays,
    LucideUsers,
    LucideUserRoundCog,
    LucideScissors,
    LucideSettings,
    LucideMegaphone,
    LucideBookHeart,
    LucideStar,
    LucideLogOut,
    LucidePlus,
    LucideChevronLeft,
    LucideChevronRight,
    ListView,
    PetCard,
    ThemeEditor,
    RecordPicker,
    ReportCard,
    PetRating,
    ReportEditor,
    LucideX,
    LucideCircleUserRound,
  ],
  templateUrl: './app.html',
  styleUrls: ['./app.css', './settings.css', './booking.css', './monthly.css', './suggestions.css'],
})
export class App {
  private cd = inject(ChangeDetectorRef);
  readonly slug = location.pathname.split('/')[1] || 'petfeito';
  readonly tutorPortal =
    location.pathname !== '/' &&
    location.pathname.split('/')[2] !== 'admin' &&
    !location.hash.startsWith('#convite=');
  readonly tutorUrl = '/' + encodeURIComponent(this.slug);
  readonly adminUrl = this.tutorUrl + '/admin';
  existingAccount = false;
  googleOnly = false;
  googleNeedsPassword = false;
  team: TeamMember[] = [];
  teamInvite?: Invitation;
  teammate = { nome: '', email: '', whatsapp: '' };
  invite = this.tutorPortal ? '' : new URLSearchParams(location.hash.slice(1)).get('convite') || '';
  readonly days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  reportPhotos(id: string, count: number) {
    return Array.from({ length: count }, (_, i) => this.photo(id, i + 1));
  }
  readonly labels: Record<string, string> = {
    concluido: 'Concluído',
    confirmado: 'Confirmado',
    cancelado: 'Cancelado',
    agendado: 'Agendado',
    confirmacao: 'Confirmação',
    lembrete: 'Lembrete',
    vespera: 'Lembrete da véspera',
    '3h': 'Lembrete de 3 horas',
    manual: 'Enviada manualmente',
    aviso: 'Aviso',
    promocao: 'Promoção',
    boletim: 'Boletim',
    pendente: 'Na fila',
    processando: 'Em processamento',
    aceita: 'Aceita pelo WhatsApp',
    falha: 'Falha',
    ignorada: 'Ignorada',
  };
  shop?: Shop;
  user?: User;
  settings!: Shop;
  account!: User;
  data?: Panel;
  private readonly linkedReport =
    /^#boletins\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.exec(location.hash)?.[1];
  page: Page = location.hash === '#boletins' || this.linkedReport ? 'Boletins' : 'Agenda';
  editor: Editor = null;
  busy = false;
  error = '';
  notice = '';
  private toastTimer?: number;
  resumeBooking = false;

  dismissToast() {
    window.clearTimeout(this.toastTimer);
    this.notice = this.error = '';
  }

  private notify(message: string) {
    this.dismissToast();
    this.notice = message;
    this.toastTimer = window.setTimeout(() => {
      this.notice = '';
      this.cd.markForCheck();
    }, 4000);
  }
  register = !!this.invite || (this.tutorPortal && location.hash === '#cadastro');
  auth = { nome: '', email: '', senha: '', whatsapp: '', avisos: false, promocoes: false };
  day = localDay();
  bookingDay = this.day;
  readonly local = ['localhost', '127.0.0.1'].includes(location.hostname);
  readonly activeService = (service: Service) => service.ativo;
  pet!: Pet;
  service!: Service;
  booking = { tutor_id: '', pet_id: '', servico_id: '', inicio: '' };
  removal?: { tipo: 'tutor' | 'pet'; id: string; nome: string; detalhe: string; pets: string[] };
  review?: Pick<Booking, 'pet' | 'tutor' | 'servico' | 'inicio' | 'fim'>;
  slots: Slot[] = [];
  selected?: Booking;
  moving?: Booking;
  report = newReport();
  monthlyPet?: MonthlyPet;
  readonly monthLabel = monthLabel;
  month = this.today.slice(0, 7);
  readonly reportTabs = ['Para criar', 'Publicados', 'Histórico'] as const;
  reportTab: (typeof this.reportTabs)[number] = this.tutorPortal ? 'Histórico' : 'Para criar';
  reviewTopic?: ReviewSuggestion;
  reviewMonth = '';
  reviewService = '';
  reviewVisit?: Visit;
  reviewPrompt = false;
  feedback = { atendimento: 0, servico: 0, comentario: '' };
  readonly levels = [5, 4, 3, 2, 1];
  campaign = { tipo: 'aviso', todos: false, ids: [] as string[], texto: '' };
  age = age;
  private readonly clock = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
  private readonly dateFormat = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeZone: 'America/Sao_Paulo',
  });

  private readonly emailKey = `petfeito:email:${this.slug}:${this.tutorPortal ? 'tutor' : 'principal'}`;
  rememberEmail = false;
  staySignedIn = false;

  private restoreLogin() {
    try {
      this.auth.email = localStorage.getItem(this.emailKey) || '';
    } catch {
      this.auth.email = '';
    }
    this.rememberEmail = !!this.auth.email;
  }

  setRememberEmail(remember: boolean) {
    this.rememberEmail = remember;
    try {
      if (remember) localStorage.setItem(this.emailKey, this.auth.email.trim());
      else localStorage.removeItem(this.emailKey);
    } catch {
      this.rememberEmail = false;
    }
  }

  private readonly narrow = window.matchMedia('(max-width: 820px)');
  readonly mobile = signal(this.narrow.matches);
  private readonly drawer = viewChild<ElementRef<HTMLDialogElement>>('drawer');
  private readonly menuKey =
    'petfeito.menu.' + this.slug + (this.tutorPortal ? '.tutor' : '.admin');
  compact = false;

  toggleMenu() {
    this.compact = !this.compact;
    try {
      localStorage.setItem(this.menuKey, String(this.compact));
    } catch {
      // A escolha ainda vale nesta sessão quando o navegador bloqueia o armazenamento.
    }
  }

  constructor() {
    const resize = () => this.mobile.set(this.narrow.matches);
    this.narrow.addEventListener('change', resize);
    inject(DestroyRef).onDestroy(() => {
      this.narrow.removeEventListener('change', resize);
      window.clearTimeout(this.startTimer);
    });
    try {
      this.compact = localStorage.getItem(this.menuKey) === 'true';
    } catch {
      this.compact = false;
    }
    if (!this.register) this.restoreLogin();
    this.run(() => this.initialize());
  }

  get today() {
    return localDay();
  }
  get admin() {
    return this.user?.perfil === 'admin';
  }
  get pages(): Page[] {
    if (!this.admin)
      return ['Agenda', 'Pets', 'Boletins', 'Avaliações', 'Comunicados', 'Minha conta'];
    const menu: Page[] = [
      'Agenda',
      'Pets',
      'Tutores',
      'Serviços',
      'Boletins',
      'Avaliações',
      'Comunicados',
    ];
    if (this.user?.responsavel) menu.push('Equipe');
    return [...menu, 'Configurações'];
  }
  get whatsappAvailable() {
    return this.data?.whatsapp?.imediato || this.data?.whatsapp?.agendador;
  }
  get eligible() {
    return (
      this.data?.tutores.filter((t) => (this.campaign.tipo === 'aviso' ? t.avisos : t.promocoes)) ||
      []
    );
  }
  changeMonth(delta: number) {
    const month = new Date(this.month + '-01T12:00:00Z');
    month.setUTCMonth(month.getUTCMonth() + delta);
    this.month = month.toISOString().slice(0, 7);
    this.resetReportPage();
  }
  resetReportPage() {
    this.pendingReports()?.page.set(1);
    this.reports()?.page.set(1);
  }
  focusReviews(list: ListView<Review>, topic?: ReviewSuggestion) {
    this.reviewTopic = topic;
    list.page.set(1);
    window.scrollTo(0, 0);
  }
  startReview(item: Visit, prompt = false) {
    this.close();
    this.reviewVisit = item;
    this.reviewPrompt = prompt;
    this.feedback = { atendimento: 0, servico: 0, comentario: '' };
    this.editor = 'avaliar';
  }
  ignoreReviewPrompt() {
    const visit = this.reviewVisit;
    if (!this.reviewPrompt || !visit || this.admin) return;
    this.run(async () => {
      await this.request('ignorar-convite-avaliacao', { agendamento_id: visit.id });
      if (this.data?.conviteAvaliacao?.id === visit.id) this.data.conviteAvaliacao = undefined;
      this.close();
      this.notify('Você ainda pode avaliar essa visita em Avaliações.');
    });
  }
  submitReview() {
    if (!this.reviewVisit || this.admin || !this.feedback.atendimento || !this.feedback.servico)
      return;
    this.save(
      'avaliar',
      { agendamento_id: this.reviewVisit.id, ...this.feedback },
      'Obrigado! A loja recebeu sua avaliação.',
    );
  }
  time(value: string) {
    return this.clock.format(new Date(value));
  }
  format(value: string) {
    return this.dateFormat.format(new Date(value));
  }
  private startTimer?: number;

  // Atualiza os botões na próxima entrada da agenda sem consultar o servidor.
  private scheduleActions() {
    window.clearTimeout(this.startTimer);
    const now = Date.now();
    const next = Math.min(
      ...(this.data?.agenda ?? [])
        .filter((a) => a.estado === 'confirmado' || a.estado === 'agendado')
        .map((a) => Date.parse(a.inicio))
        .filter((start) => start > now),
    );
    if (!Number.isFinite(next)) return;
    this.startTimer = window.setTimeout(
      () => {
        this.cd.markForCheck();
        this.scheduleActions();
      },
      Math.min(next - now, 2147483647),
    );
  }

  openActions(dialog: HTMLDialogElement, trigger: HTMLButtonElement) {
    dialog.showModal();
    if (this.mobile()) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 8;
    const below = rect.bottom + gap;
    const above = rect.top - dialog.offsetHeight - gap;
    const top = below + dialog.offsetHeight <= innerHeight - gap ? below : above;
    dialog.style.setProperty('--action-height', dialog.offsetHeight + 'px');
    dialog.style.setProperty('--action-right', Math.max(gap, innerWidth - rect.right) + 'px');
    dialog.style.setProperty('--action-top', Math.max(gap, top) + 'px');
  }
  started(item: Booking) {
    return Date.parse(item.inicio) <= Date.now();
  }
  photo(id?: string, index = 0, version = '') {
    return `/api/foto?loja=${encodeURIComponent(this.slug)}&portal=${this.tutorPortal ? 'tutor' : 'principal'}&id=${id}&numero=${index}&v=${version}`;
  }
  private pageLoader<T>(tipo: string): PageLoader<T> {
    return (page, size, busca, signal) => {
      const params = new URLSearchParams({
        tipo,
        pagina: String(page),
        tamanho: String(size),
        busca,
      });
      if (
        tipo === 'mensais' ||
        (tipo === 'boletins' && this.admin && this.reportTab !== 'Histórico')
      )
        params.set('mes', this.month);
      if (tipo === 'avaliacoes' && this.admin) {
        if (this.reviewTopic) params.set('tema', this.reviewTopic.id);
        if (this.reviewMonth) params.set('mes', this.reviewMonth);
        if (this.reviewService) params.set('servico', this.reviewService);
      }
      if (tipo === 'boletins' && this.linkedReport && this.tutorPortal)
        params.set('primeiro', this.linkedReport);
      return this.request<{ items: T[]; total: number }>('lista?' + params, undefined, signal);
    };
  }
  readonly petsPage = this.pageLoader<Pet>('pets');
  readonly monthlyPage = this.pageLoader<MonthlyPet>('mensais');
  readonly reviewsPage = this.pageLoader<Review>('avaliacoes');
  readonly reportsPage = this.pageLoader<Report>('boletins');
  readonly messagesPage = this.pageLoader<Message>('mensagens');
  readonly bookingFields = (a: Booking) => [
    a.pet,
    a.tutor,
    a.servico,
    this.labels[a.estado],
    this.time(a.inicio),
  ];
  readonly petName = (name: string) => [name];
  readonly contactFields = (t: Contact) => [t.nome, t.email, t.whatsapp];
  readonly memberFields = (m: TeamMember) => [m.nome, m.email, m.whatsapp, m.situacao];
  readonly serviceFields = (s: Service) => [
    s.nome,
    s.minutos + ' min',
    s.ativo ? 'Ativo' : 'Inativo',
  ];
  private readonly messages = viewChild<ListView<Message>>('messageList');
  private readonly reports = viewChild<ListView<Report>>('reportList');
  private readonly recipients = viewChild<ListView<Contact>>('recipients');
  private readonly agendaList = viewChild<ListView<Booking>>('agenda');
  private readonly pendingReports = viewChild<ListView<MonthlyPet>>('pendingReports');

  changeAudience() {
    this.campaign.ids = [];
    this.campaign.todos = false;
    this.recipients()?.search('');
  }

  private async request<T>(route: string, payload?: unknown, signal?: AbortSignal): Promise<T> {
    const url = new URL('/api/' + route, location.origin);
    url.searchParams.set('loja', this.slug);
    if (this.tutorPortal) url.searchParams.set('portal', 'tutor');
    const response = await fetch(url, {
      signal,
      method: payload ? 'POST' : 'GET',
      cache: 'no-store',
      headers: payload ? { 'Content-Type': 'application/json' } : {},
      body: payload ? JSON.stringify(payload) : undefined,
    });
    if (response.status === 401 && this.user) {
      this.user = undefined;
      this.cd.markForCheck();
      this.register = false;
      this.invite = '';
      this.googleOnly = this.existingAccount = false;
      this.resetPasswords();
      this.auth.nome = this.auth.whatsapp = '';
      this.auth.avisos = this.auth.promocoes = false;
      this.restoreLogin();
      this.data = undefined;
      this.team = [];
      this.teamInvite = undefined;
      this.teammate = { nome: '', email: '', whatsapp: '' };
      this.page = 'Agenda';
      this.editor = null;
    }
    if (!response.headers.get('Content-Type')?.includes('application/json'))
      throw new Error('API indisponível. Inicie o projeto com npm start.');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Não foi possível concluir a operação.');
    return result;
  }

  async run(operation: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.dismissToast();
    this.cd.markForCheck();
    try {
      await operation();
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Erro ao processar a solicitação.';
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }

  resetSettings() {
    this.settings = structuredClone(this.shop!);
    this.applyTheme(this.settings);
  }

  private async initialize() {
    const opening = !this.user;
    const { loja, usuario, googleClientId } = await this.request<{
      loja: Shop;
      usuario: User;
      googleClientId: string | null;
    }>('loja');
    // O cliente OAuth local está autorizado para localhost.
    if (googleClientId && !usuario && location.hostname === '127.0.0.1') {
      const loginUrl = new URL(location.href);
      loginUrl.hostname = 'localhost';
      location.replace(loginUrl.href);
      return;
    }
    if (this.invite) {
      const details = await this.request<{
        nome: string;
        email: string;
        whatsapp: string;
        existente: boolean;
        tem_senha: boolean;
      }>('convite', { convite: this.invite });
      this.auth.nome = details.nome;
      this.auth.email = details.email;
      this.auth.whatsapp = details.whatsapp;
      this.existingAccount = details.existente;
      this.googleOnly = details.existente && !details.tem_senha;
      if (location.pathname !== this.adminUrl)
        history.replaceState(null, '', this.adminUrl + location.hash);
    }
    this.googleClientId = googleClientId;
    this.shop = loja;
    this.settings = structuredClone(loja);
    this.user = this.invite ? undefined : usuario;
    if (this.admin && !loja.configurada) this.page = 'Configurações';
    this.account = { ...usuario };
    document.title = loja.nome;
    this.applyTheme(loja);
    if (this.user) {
      await this.refresh();
      if (opening && !this.admin && this.data?.conviteAvaliacao)
        this.startReview(this.data.conviteAvaliacao, true);
    }
  }

  applyTheme(loja: Shop) {
    const root = document.documentElement.style;
    const [primary, secondary, highlight, base = '#f5f7f6', text] = loja.cores;
    const ink = text ?? '#1c3230';
    const menu = loja.cores[loja.fundo_menu - 1] ?? '#ffffff';
    const background = pageBackground(base, menu);
    const panel = loja.cores[loja.fundo_paineis - 1] ?? '#ffffff';
    root.setProperty('--button-text', readable(primary));
    const menuText = readable(menu, ink, 3);
    root.setProperty('--menu', menu);
    root.setProperty('--menu-text', menuText);
    root.setProperty('--menu-muted', text ? menuText : readable(menu, '#536864'));
    root.setProperty('--active-text', readable(secondary, text ?? '#183b35'));
    root.setProperty('--panel', panel);
    root.setProperty('--panel-text', readable(panel, ink));
    root.setProperty('--panel-muted', readable(panel, '#536864'));
    root.setProperty('--panel-scheme', readable(panel) === '#fff' ? 'dark' : 'light');
    root.setProperty('--danger', readable(panel, '#a43726'));
    root.setProperty('--primary', primary);
    root.setProperty('--secondary', secondary);
    root.setProperty('--accent', highlight);
    root.setProperty('--background', background);
    root.setProperty('--ink', readable(background, ink));
  }

  private async refresh() {
    this.data = await this.request<Panel>('painel?dia=' + this.day);
    this.scheduleActions();
  }
  reload() {
    this.run(() => this.initialize());
  }
  confirmation = '';
  showPassword = false;
  showConfirmation = false;
  mismatch = false;

  private resetPasswords() {
    this.auth.senha = '';
    this.confirmation = '';
    this.showPassword = this.showConfirmation = this.mismatch = false;
  }

  switchAuthMode() {
    this.resetPasswords();
    this.error = '';
    this.register = !this.register;
    if (this.register) {
      this.auth.email = '';
      this.rememberEmail = false;
    } else this.restoreLogin();
    if (this.tutorPortal)
      history.replaceState(null, '', this.tutorUrl + (this.register ? '#cadastro' : ''));
  }

  googleClientId: string | null = null;
  googleStep: 'link' | 'signup' | null = null;
  private googleToken = '';

  cancelGoogle() {
    if (this.invite) {
      location.reload();
      return;
    }
    this.googleNeedsPassword = false;
    this.googleToken = '';
    this.googleStep = null;
    this.register = false;
    this.error = '';
    this.resetPasswords();
    this.restoreLogin();
  }

  googleLogin(token?: string) {
    this.run(async () => {
      if (token) {
        this.resetPasswords();
        this.googleToken = token;
      }
      const result = await this.request<{
        step?: 'link' | 'signup';
        email: string;
        nome?: string;
        senhaNecessaria?: boolean;
      }>('google', {
        credential: this.googleToken,
        permanecerConectado: this.staySignedIn,
        ...(this.invite
          ? {
              convite: this.invite,
              email: this.auth.email,
              nome: this.auth.nome,
              whatsapp: this.auth.whatsapp,
            }
          : {}),
        ...(this.googleStep === 'link' || this.googleNeedsPassword
          ? { senha: this.auth.senha }
          : {}),
        ...(this.googleStep === 'signup'
          ? {
              nome: this.auth.nome,
              whatsapp: this.auth.whatsapp,
              avisos: this.auth.avisos,
              promocoes: this.auth.promocoes,
            }
          : {}),
      });
      if (result.step) {
        this.googleStep = result.step;
        this.googleNeedsPassword = !!result.senhaNecessaria;
        this.register = result.step === 'signup' || !!this.invite;
        this.auth.email = result.email;
        if (!this.invite) this.auth.nome = result.nome || '';
        return;
      }
      this.invite = '';
      this.googleOnly = this.existingAccount = false;
      this.cancelGoogle();
      history.replaceState(null, '', location.pathname);
      await this.initialize();
    });
  }

  login() {
    if (this.googleStep) return this.googleLogin();
    if (this.googleOnly) return;
    if (this.register && !this.existingAccount && this.auth.senha !== this.confirmation) {
      this.error = '';
      this.mismatch = true;
      return;
    }
    this.run(async () => {
      await this.request(this.register ? 'cadastro' : 'entrar', {
        ...this.auth,
        convite: this.invite,
        permanecerConectado: this.staySignedIn,
      });
      this.setRememberEmail(this.rememberEmail);
      this.resetPasswords();
      this.register = false;
      this.invite = '';
      this.googleOnly = this.existingAccount = false;
      history.replaceState(null, '', location.pathname);
      await this.initialize();
    });
  }
  logout() {
    this.run(async () => {
      await this.request('sair', {});
      location.replace(location.pathname);
    });
  }
  go(page: Page) {
    if (this.busy) return;
    this.drawer()?.nativeElement.close();
    this.page = page;
    this.close();
    this.resetSettings();
    this.account = { ...this.user! };
    window.scrollTo(0, 0);
    this.teamInvite = undefined;
    this.run(async () => {
      if (page === 'Equipe') this.team = await this.request<TeamMember[]>('equipe');
      else await this.refresh();
    });
  }

  inviteMember(member?: TeamMember) {
    if (member && !window.confirm('Substituir o convite anterior de ' + member.nome + '?')) return;
    this.run(async () => {
      this.teamInvite = undefined;
      const { nome, email, whatsapp } = member || this.teammate;
      this.teamInvite = await this.request<Invitation>('equipe', {
        op: 'convidar',
        responsavel: nome,
        email,
        whatsapp,
      });
      if (!member) this.teammate = { nome: '', email: '', whatsapp: '' };
      this.team = await this.request<TeamMember[]>('equipe');
    });
  }

  removeMember(member: TeamMember) {
    const question = member.id
      ? 'Encerrar as sessões e desativar o acesso de '
      : 'Revogar o convite de ';
    if (!window.confirm(question + member.nome + '?')) return;
    this.run(async () => {
      this.team = await this.request<TeamMember[]>(
        'equipe',
        member.id ? { op: 'desativar', id: member.id } : { op: 'revogar', email: member.email },
      );
      this.teamInvite = undefined;
      this.notify(member.id ? 'Acesso desativado.' : 'Convite revogado.');
    });
  }
  onBackdropClick(event: MouseEvent) {
    if (event.target === event.currentTarget && !this.busy) this.close();
  }
  close() {
    this.editor = null;
    this.selected = undefined;
    this.moving = undefined;
    this.reviewVisit = undefined;
    this.reviewPrompt = false;
    this.monthlyPet = undefined;
    this.review = undefined;
    this.removal = undefined;
    this.resumeBooking = false;
    this.dismissToast();
  }
  selectDay(value: string) {
    if (!value || this.busy) return;
    this.run(async () => {
      const data = await this.request<Panel>('painel?dia=' + value);
      this.day = value;
      this.data = data;
      this.scheduleActions();
    });
  }
  shift(offset: number) {
    const date = new Date(this.day + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + offset);
    this.selectDay(localDay(date));
  }
  editPet(pet?: Pet, tutor?: Contact) {
    const fromBooking = this.editor === 'agendar';
    this.close();
    this.resumeBooking = fromBooking;
    this.pet = pet
      ? { ...pet }
      : {
          nome: '',
          especie: '',
          tutor_id: tutor?.id || (this.admin ? '' : this.user!.id),
          castrado: null,
        };
    this.editor = 'pet';
  }
  editService(service?: Service) {
    this.close();
    this.service = service ? { ...service } : { nome: '', minutos: 60, ativo: true };
    this.editor = 'servico';
  }
  startBooking(pet?: Pet) {
    this.close();
    this.slots = [];
    this.bookingDay = this.day < this.today ? this.today : this.day;
    this.booking = {
      tutor_id: pet?.tutor_id || (this.admin ? '' : this.user!.id),
      pet_id: pet?.id || '',
      servico_id: '',
      inicio: '',
    };
    this.editor = 'agendar';
  }
  get bookingPets() {
    return this.data?.pets.filter((p) => p.tutor_id === this.booking.tutor_id) || [];
  }
  get bookingTutor() {
    return this.data?.tutores.find((t) => t.id === this.booking.tutor_id);
  }
  chooseTutor(id: string) {
    this.booking = { tutor_id: id, pet_id: '', servico_id: '', inicio: '' };
    this.slots = [];
  }
  startReschedule(item: Booking) {
    if (!this.admin || this.busy) return;
    this.close();
    this.moving = item;
    this.bookingDay = this.day < this.today ? this.today : this.day;
    this.editor = 'reagendar';
    this.loadSlots();
  }
  reviewSlot(slot: Slot) {
    if (this.busy) return;
    if (this.moving) {
      this.review = { ...this.moving, ...slot };
      this.editor = 'confirmar';
      return;
    }
    const pet = this.bookingPets.find((p) => p.id === this.booking.pet_id);
    const service = this.data?.servicos.find((s) => s.id === this.booking.servico_id && s.ativo);
    if (!pet || !service) return;
    this.booking.inicio = slot.inicio;
    this.review = {
      pet: pet.nome,
      tutor: pet.tutor || this.bookingTutor?.nome || '',
      servico: service.nome,
      ...slot,
    };
    this.editor = 'confirmar';
  }
  reviewExisting(item: Booking) {
    this.selected = item;
    this.review = item;
    this.editor = 'confirmar';
  }
  backToBooking() {
    if (this.selected) {
      this.close();
      return;
    }
    this.review = undefined;
    this.dismissToast();
    if (this.moving) {
      this.editor = 'reagendar';
      this.loadSlots();
      return;
    }
    this.editor = 'agendar';
  }
  bookingDate(value: string) {
    return localDay(new Date(value)).split('-').reverse().join('/');
  }
  askRemoval(record: Contact | Pet) {
    if (!this.admin || !record.id) return;
    this.removal =
      'email' in record
        ? {
            tipo: 'tutor',
            id: record.id,
            nome: record.nome,
            detalhe: record.email,
            pets: this.data!.pets.filter((p) => p.tutor_id === record.id).map((p) => p.nome),
          }
        : { tipo: 'pet', id: record.id, nome: record.nome, detalhe: record.tutor || '', pets: [] };
    this.editor = 'excluir';
  }
  removeRecord() {
    if (!this.admin || !this.removal) return;
    const { tipo, id } = this.removal;
    this.save(
      'excluir',
      { tipo, id },
      tipo === 'tutor' ? 'Tutor excluído desta loja.' : 'Pet excluído desta loja.',
    );
  }
  loadSlots() {
    this.slots = [];
    this.booking.inicio = '';
    if (!this.bookingDay || (!this.moving && !this.booking.servico_id)) return;
    const params = new URLSearchParams({ dia: this.bookingDay });
    if (this.moving) params.set('agendamento', this.moving.id);
    else params.set('servico', this.booking.servico_id);
    this.run(async () => {
      this.slots = await this.request<Slot[]>('horarios?' + params);
    });
  }
  openReport(item: MonthlyPet) {
    this.close();
    this.monthlyPet = item;
    this.report = newReport(this.data!.criterios);
    this.editor = 'boletim';
  }
  saveModel() {
    const { servico_id, notas } = this.report;
    this.run(async () => {
      await this.request('modelo-boletim', { servico_id, criterios: notas.map((n) => n.nome) });
      await this.refresh();
      this.notify('Modelo salvo para os próximos boletins.');
    });
  }
  save(action: string, payload: unknown, success: string) {
    this.run(async () => {
      const result = await this.request<{ quantidade?: number; id?: string }>(action, payload);
      const resume = action === 'pet' && this.resumeBooking;
      this.close();
      if (action === 'comunicar') {
        success = this.whatsappAvailable
          ? `Comunicado publicado para ${result.quantidade} destinatário(s). Acompanhe o WhatsApp em Últimas mensagens.`
          : 'Comunicado publicado. Use Abrir no WhatsApp para enviar a cada tutor.';
        this.campaign = { tipo: 'aviso', todos: false, ids: [], texto: '' };
      }
      if (action === 'agendar' && this.page === 'Agenda') this.day = this.bookingDay;
      if (action === 'reagendar') {
        this.day = this.bookingDay;
        this.agendaList()?.search('');
      }
      if (action === 'excluir') this.campaign.ids = [];
      const firstSetup = action === 'configurar' && !this.shop?.configurada;
      if (action === 'configurar' || action === 'perfil') await this.initialize();
      else await this.refresh();
      if (action === 'comunicar') {
        this.messages()?.search('');
        this.recipients()?.search('');
      }
      if (action === 'boletim') {
        this.reportTab = 'Publicados';
        this.reports()?.search('');
      }
      if (firstSetup) this.page = 'Serviços';
      if (resume && result.id) {
        this.booking.tutor_id = this.pet.tutor_id;
        this.booking.pet_id = result.id;
        this.editor = 'agendar';
      }
      this.notify(success);
      if (action === 'comunicar')
        requestAnimationFrame(() =>
          document.getElementById('latest-messages')?.scrollIntoView({ block: 'start' }),
        );
    });
  }
  book() {
    if (this.editor !== 'confirmar' || !this.review) return;
    if (this.moving) {
      const { id, inicio: anterior, pet } = this.moving;
      const { inicio } = this.review;
      this.save(
        'reagendar',
        { id, anterior, dia: this.bookingDay, inicio, confirmar: true },
        pet + ' · Reagendado para ' + this.bookingDate(inicio) + ' às ' + this.time(inicio) + '.',
      );
      return;
    }
    if (this.selected) {
      this.state(this.selected, 'confirmado');
      return;
    }
    this.save(
      'agendar',
      { ...this.booking, dia: this.bookingDay, confirmar: true },
      'Agendamento confirmado.',
    );
  }
  state(item: Booking, estado: string) {
    this.save(
      'estado',
      { id: item.id, estado, inicio: item.inicio },
      estado === 'confirmado'
        ? 'Agendamento confirmado.'
        : estado === 'cancelado'
          ? 'Agendamento cancelado.'
          : 'Atendimento concluído.',
    );
  }
  whatsappLink(phone: string, message?: Message) {
    const store = this.shop!.nome;
    let text = 'Teste de confirmação do PetFeito · ' + store + '. Nenhum horário foi reservado.';
    if (message) {
      const greeting = 'Olá, ' + message.destinatario + '! ';
      if (message.tipo === 'confirmacao') {
        text =
          greeting + 'Seu agendamento na ' + store + ' está confirmado. ' + message.texto + '.';
      } else {
        text = greeting + 'Mensagem de ' + store + '\n\n' + message.texto;
        if (message.tipo === 'boletim' && !this.local)
          text += '\n' + location.origin + this.tutorUrl + '#boletins';
      }
    }
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text);
  }
  sendWhatsapp(message: Message) {
    this.run(async () => {
      const result = await this.request<{ estado: string; erro?: string }>('whatsapp', {
        op: 'enviar',
        id: message.id,
      });
      await this.refresh();
      if (result.erro) throw new Error(result.erro);
      this.notify(this.labels[result.estado] || 'Envio solicitado.');
    });
  }
  testWhatsapp() {
    this.run(async () => {
      await this.request('whatsapp', { op: 'teste' });
      this.notify('Teste aceito pelo WhatsApp. Confira o número da sua conta.');
    });
  }
  markManual(message: Message) {
    if (
      !window.confirm(
        'Você já enviou esta mensagem para ' +
          message.destinatario +
          ' pelo WhatsApp? Ela será retirada da fila automática.',
      )
    )
      return;
    this.save('whatsapp', { op: 'manual', id: message.id }, 'Envio manual registrado.');
  }
  refreshMessages() {
    this.run(() => this.refresh());
  }
  publish(salvarModelo: boolean) {
    this.save(
      'boletim',
      {
        ...this.report,
        salvarModelo,
        pet_id: this.monthlyPet!.pet_id,
        mes: this.month,
        criterios: this.report.notas.map((n) => n.nome),
        notas: this.report.notas.map((n) => n.nota),
      },
      'Boletim publicado e disponível na conta do tutor.',
    );
  }
  toggle<T>(values: T[], value: T) {
    const i = values.indexOf(value);
    if (i === -1) values.push(value);
    else values.splice(i, 1);
  }
  files(event: Event, target: 'pet' | 'report' | 'logo') {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;
    this.run(async () => {
      if (target === 'report' && files.length + this.report.fotos.length > 3)
        throw new Error('Escolha até três fotos.');
      for (const file of files) {
        const photo = await compress(file, target === 'logo');
        if (target === 'report') this.report.fotos.push(photo);
        if (target === 'pet') this.pet.novaFoto = photo;
        if (target === 'logo') this.settings.logo = photo;
      }
    });
  }
}
