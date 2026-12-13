import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { answersSchema, contactSchema, CURRENT_VERSION, emptyAnswers, experienceSchema, experiences, formatSchema, formats, motivationSchema, motives, safeProjectUrl, steps, topics, topicsSchema, type Answers, type Language, type Reply, type Step, type Submission } from '../../../api/src/modules/onboarding/contract';
import { forgetManagementSecret, managementSecret } from '../shared/private-link';
import { INVITATION_KEY, storageAvailable, writeStorage } from '../shared/safe-storage';
import { clearDraft, metric, newSubmission, onboardingRequest, persistDraft, readDraft, regularSession, RequestError, safeReturnTo, setRegularSession, skipQuestion, stepFrom, type Draft } from './onboarding-state';
import { copy, labels, optionLabel } from './onboarding-copy';
import { Icon, type IconName } from '../shared/icon';
import { showPrivacyDraft } from './Legal';

const topicIcons: Record<string, IconName> = {
  ai: 'spark', robotics: 'robot', web: 'code', games: 'gamepad', electronics: 'chip', security: 'shield', other: 'idea',
};

function AnswerSummary({ answers: a, language, edit }: { answers: Answers; language: Language; edit?: (step: Step) => void }) {
  const t = copy[language];
  return <dl className="onboarding-summary">{(['topics', 'motivation', 'experience', 'format'] as const).map(question => <div key={question}><dt>{labels[language][question]}{edit && <button type="button" className="onboarding-quiet" onClick={() => edit(question)} aria-label={`${t.edit}: ${labels[language][question]}`}>{t.edit}</button>}</dt><dd>{a[question].skip ? t.skipped : question === 'experience' ? <>{optionLabel(language, a.experience.level ?? '')}{a.experience.wish && <p>{a.experience.wish}</p>}{a.experience.example && <p>{a.experience.example}</p>}{a.experience.url && (safeProjectUrl(a.experience.url) ? <a href={safeProjectUrl(a.experience.url)!} target="_blank" rel="noopener noreferrer">{a.experience.url}</a> : <p>{a.experience.url}</p>)}</> : <>{a[question].choices.map(value => optionLabel(language, value, question)).join(' · ')}{question === 'topics' && a.topics.other && <p>{a.topics.other}</p>}{question === 'motivation' && a.motivation.text && <p>{a.motivation.text}</p>}</>}</dd></div>)}<div><dt>{labels[language].contact}{edit && <button type="button" className="onboarding-quiet" aria-label={t.edit + ": " + labels[language].contact} onClick={() => edit('contact')}>{t.edit}</button>}</dt><dd>{a.contact.name && <p>{a.contact.name}</p>}{a.contact.permission && a.contact.value ? <>{a.contact.channel === 'email' ? 'Email' : 'Discord'}: {a.contact.value}<p>{t.permission}</p></> : t.noContact}</dd></div></dl>;
}

export default function Onboarding({ language }: { language: Language }) {
  const { version } = useParams();
  const management = version !== undefined;
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const t = copy[language];
  const tab = management ? null : regularSession();
  const [secret, setSecret] = useState<string | undefined>(() => management ? managementSecret(version!) : tab?.secret);
  const [ownerContext, setOwnerContext] = useState<string | null>(tab?.context ?? null);
  const [draft, setDraft] = useState<Draft | null>(() => tab ? readDraft(false, tab.context) : null);
  const draftRef = useRef(draft);
  const [screen, setScreen] = useState<'welcome' | 'flow' | 'saved' | 'denied' | 'deleted'>(() => draft ? 'flow' : management ? 'denied' : 'welcome');
  const [reply, setReply] = useState<Reply | null>(null);
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const ownerEpoch = useRef(0);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [conflict, setConflict] = useState(false);
  const [localBackup, setLocalBackup] = useState<Answers | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(Boolean(draft?.pending));
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteUnknown, setDeleteUnknown] = useState(false);
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [persistent, setPersistent] = useState(() => storageAvailable('session'));
  const heading = useRef<HTMLHeadingElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  const step = draft?.pending ? 'review' : stepFrom(query.get('step') ?? draft?.step ?? null);
  const a = draft?.pending?.answers ?? draft?.answers ?? emptyAnswers(language);
  const returnTo = safeReturnTo(draft?.returnTo ?? location.state?.returnTo);

  function commit(next: Draft) { draftRef.current = next; setDraft(next); if (!persistDraft(management, next)) setPersistent(false); }
  function change(update: (current: Answers) => Answers) { if (!draftRef.current || draftRef.current.pending) return; commit({ ...draftRef.current, answers: update(draftRef.current.answers) }); setFieldError(null); }
  const editing = step !== 'review' && location.state?.editing === true;
  function go(next: Step, fromReview = false) {
    if (!draftRef.current || draftRef.current.pending) return;
    commit({ ...draftRef.current, step: next }); setQuery({ step: next }, { state: { editing: fromReview } }); setFieldError(null); setError('');
  }
  function initialize(context: string, key: string | undefined, saved: Reply | null) {
    setSecret(key); setOwnerContext(context); if (!management && key) setRegularSession({ context, secret: key });
    const restored = readDraft(management, context);
    const d: Draft = restored ?? { version: CURRENT_VERSION, context, createdAt: Date.now(), step: 'topics', answers: saved?.answers ?? emptyAnswers(language), revision: saved?.revision ?? 0, returnTo };
    setReply(saved);
    if (restored) { commit(d); setScreen('flow'); setUnconfirmed(Boolean(restored.pending)); setQuery({ step: restored.pending ? 'review' : restored.step }, { replace: true }); }
    else if (saved) setScreen('saved');
    else { setScreen('flow'); setQuery({ step: d.step }, { replace: true }); startRun(d); }
  }
  function startRun(d: Draft) {
    const runId = crypto.randomUUID(), runStartedAt = Date.now();
    commit({ ...d, runId, runStartedAt });
    void metric(runId, [{ type: 'show', step: d.pending ? 'review' : d.step }], runStartedAt).then(ok => { if (!ok) void metric(runId, [{ type: 'show', step: d.pending ? 'review' : d.step }], runStartedAt); });
  }
  useEffect(() => {
    if (!management || version !== CURRENT_VERSION) return;
    let alive = true;
    let generation = 0;
    function readManagement() {
      const key = managementSecret(version!);
      const current = ++generation;
      ownerEpoch.current++; flight.current = false;
      // A new link owns its own UI, draft and pending operations. Older requests may still commit.
      draftRef.current = null; setDraft(null); setOwnerContext(null); setLocalBackup(null); setConflict(false); setUnconfirmed(false); setDeleteUnknown(false); setError(''); setFieldError(null); setRetryAt(0);
      setLink(''); setCopied(false); setConfirmDelete(false); setReply(null); setSecret(key); setScreen('denied');
      // A version-only URL cannot prove that a cookie belongs to the original link.
      if (!key) { setScreen('denied'); setBusy(false); return; }
      setBusy(true);
      onboardingRequest<{ response: Reply | null; context: string }>('response', key).then(result => { if (alive && current === generation) initialize(result.context, key, result.response); }).catch(() => { if (alive && current === generation) { setScreen('denied'); setError(t.deniedHint); } }).finally(() => { if (alive && current === generation) setBusy(false); });
    }
    readManagement();
    window.addEventListener('gso-private-link', readManagement);
    return () => { alive = false; window.removeEventListener('gso-private-link', readManagement); };
    // This read belongs to the route's ownership context; language changes retain it.
  }, [management, version]);
  useEffect(() => () => { ownerEpoch.current++; }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [step, screen]);
  useEffect(() => { if (confirmDelete) cancelDelete.current?.focus(); else if (wasConfirming.current) deleteButton.current?.focus(); wasConfirming.current = confirmDelete; }, [confirmDelete]);
  useEffect(() => {
    if (!draftRef.current || screen !== 'flow') return;
    const d = draftRef.current;
    if (!d.pending && d.step !== step) commit({ ...d, step });
    if (d.runId && d.runStartedAt && d.runStartedAt + 7 * 86_400_000 <= Date.now()) { startRun({ ...d, runId: undefined, runStartedAt: undefined }); return; }
    if (d.runId) void metric(d.runId, [{ type: 'show', step }]);
  }, [step, screen]);
  useEffect(() => { if (!retryAt) return; const timer = window.setInterval(() => setNow(Date.now()), 500); return () => clearInterval(timer); }, [retryAt]);
  function revealField(field: HTMLElement | null) {
    if (!field || !controls.current || controls.current.contains(field)) return;
    if (field.getBoundingClientRect().bottom > controls.current.getBoundingClientRect().top) {
      field.scrollIntoView({ block: 'center' });
    }
  }
  useEffect(() => {
    if (!fieldError) return;
    const field = document.querySelector<HTMLElement>(`[data-field="${fieldError.field}"]`);
    field?.focus();
    revealField(field);
  }, [fieldError]);

  async function startAgain() {
    if (flight.current || version && version !== CURRENT_VERSION) return;
    flight.current = true; setBusy(true); setError('');
    const epoch = ownerEpoch.current;
    try {
      const result = await onboardingRequest<{ context: string; secret: string; response: Reply | null }>('session', undefined, 'POST', {});
      if (epoch !== ownerEpoch.current) return;
      try { await onboardingRequest('response'); } catch (e) { if (e instanceof RequestError && e.status === 401) setPersistent(false); }
      if (epoch !== ownerEpoch.current) return;
      const unsent = screen === 'denied' ? draftRef.current?.answers : null;
      if (management) { navigate('/onboarding', { replace: true, state: { returnTo } }); setRegularSession({ context: result.context, secret: result.secret }); }
      else { initialize(result.context, result.secret, result.response); if (unsent) { const d = draftRef.current!; commit({ ...d, answers: unsent, pending: undefined, revision: result.response?.revision ?? 0 }); setScreen('flow'); go('review'); } }
    } catch (e) { if (epoch === ownerEpoch.current) { setError(e instanceof RequestError && e.status === 429 ? t.rate : t.error); if (e instanceof RequestError) setRetryAt(e.retryAt); } }
    finally { if (epoch === ownerEpoch.current) { flight.current = false; setBusy(false); } }
  }
  function failField(field: string, code: string) {
    const message = code === 'OTHER_REQUIRED' ? t.otherError : code === 'HTTPS_REQUIRED' ? t.urlError : code.includes('CONTACT') || code === 'PERMISSION_REQUIRED' ? t.contactError : code === 'CHOOSE_OR_SKIP' ? t.invalid : t.fieldError;
    setFieldError({ field, message });
  }
  function advance(skip = false, omitContact = false) {
    if (!draftRef.current || draftRef.current.pending) return;
    let value = draftRef.current.answers;
    if (skip) value = skipQuestion(value, step);
    else if (step !== 'review') {
      if (step === 'contact') { if (omitContact) value = { ...value, contact: { ...value.contact, value: '', permission: false } }; }
      else value = { ...value, [step]: { ...value[step], skip: false } };
      const schema = { topics: topicsSchema, motivation: motivationSchema, experience: experienceSchema, format: formatSchema, contact: contactSchema }[step];
      const parsed = schema.safeParse(value[step]);
      if (!parsed.success) { const issue = parsed.error.issues[0]!; failField(String(issue.path[0] ?? 'choices'), issue.message); return; }
    }
    commit({ ...draftRef.current, answers: value });
    if (draftRef.current.runId && !['contact', 'review'].includes(step)) void metric(draftRef.current.runId, [{ type: skip ? 'skip' : 'continue', step }]);
    go(editing ? 'review' : steps[Math.min(steps.indexOf(step) + 1, steps.length - 1)]!);
  }
  async function reread(keepLocal = false) {
    setBusy(true); setError('');
    const epoch = ownerEpoch.current;
    try {
      const result = await onboardingRequest<{ response: Reply | null; context: string }>('response', secret);
      if (epoch !== ownerEpoch.current) return;
      if (!result.response) { setScreen('denied'); return; }
      const current = draftRef.current;
      if (keepLocal && current) { setLocalBackup(current.answers); commit({ ...current, pending: undefined, revision: result.response.revision }); }
      else { clearDraft(management, result.context); draftRef.current = null; setDraft(null); }
      setOwnerContext(result.context); setReply(result.response); setConflict(false); setDeleteUnknown(false); setScreen('saved');
    } catch (e) { if (epoch === ownerEpoch.current) { if (e instanceof RequestError && e.status === 401) setScreen('denied'); setError(t.error); } }
    finally { if (epoch === ownerEpoch.current) setBusy(false); }
  }
  async function send(envelope?: Submission) {
    if (flight.current || Date.now() < retryAt || !draftRef.current) return;
    const d = draftRef.current;
    const parsed = answersSchema.safeParse({ ...d.answers, language });
    if (!envelope && !parsed.success) { setError(parsed.error.issues.some(i => i.message === 'ONE_ANSWER_REQUIRED') ? t.allSkipped : t.reviewInvalid); return; }
    const pending = envelope ?? newSubmission(parsed.success ? parsed.data : d.answers, d.revision, d.runId);
    commit({ ...d, step: 'review', pending }); setQuery({ step: 'review' }, { replace: true });
    flight.current = true; setBusy(true); setError(''); setUnconfirmed(false);
    const epoch = ownerEpoch.current;
    try {
      const confirmed = await onboardingRequest<{ id: string; revision: number }>('response', secret, 'POST', pending);
      if (epoch !== ownerEpoch.current) return;
      writeStorage('local', INVITATION_KEY, 'completed');
      // A replay can confirm an older revision. Always read the current reply before editing it.
      const latest = await onboardingRequest<{ response: Reply | null }>('response', secret);
      if (epoch !== ownerEpoch.current) return;
      if (!latest.response) { setScreen('denied'); return; }
      if (latest.response.id !== confirmed.id || latest.response.revision < confirmed.revision) throw new Error('INVALID_CONFIRMATION');
      clearDraft(management, d.context); draftRef.current = null; setDraft(null);
      setReply(latest.response); setScreen('saved'); setUnconfirmed(false);
    } catch (e) {
      if (epoch !== ownerEpoch.current) return;
      if (e instanceof RequestError && [400, 401, 403, 409, 429].includes(e.status)) {
        commit({ ...draftRef.current!, pending: undefined });
        if (e.status === 401) { setScreen('denied'); setError(t.deniedHint); }
        else if (e.status === 409) { setConflict(true); setError(t.conflict); }
        else if (e.status === 429) { setRetryAt(e.retryAt); setError(t.rate); }
        else {
          setError(t.error);
          const issue = e.issues[0];
          const question = issue?.path.find(p => steps.includes(p as Step)) as Step | undefined;
          if (question) { go(question); failField(issue!.path.at(-1) ?? 'choices', issue!.code); }
        }
      } else { setUnconfirmed(true); setError(t.uncertain); }
    } finally { if (epoch === ownerEpoch.current) { flight.current = false; setBusy(false); } }
  }
  function editSaved() {
    if (!reply) return;
    const context = draftRef.current?.context ?? ownerContext;
    // Obtain the context if this saved view followed a completed draft.
    if (!context) { const epoch = ownerEpoch.current; void onboardingRequest<{ context: string }>('response', secret).then(r => { if (epoch === ownerEpoch.current) beginEdit(r.context); }).catch(e => { if (epoch === ownerEpoch.current) { if (e instanceof RequestError && e.status === 401) setScreen('denied'); setError(t.error); } }); return; }
    beginEdit(context);
  }
  function beginEdit(context: string) {
    if (!reply) return;
    const d: Draft = { version: CURRENT_VERSION, context, createdAt: Date.now(), step: 'topics', answers: localBackup ?? reply.answers, revision: reply.revision, returnTo };
    setLocalBackup(null); setLink(''); setCopied(false); commit(d); setScreen('flow'); setQuery({ step: 'topics' }); startRun(d);
  }
  async function remove() {
    if (flight.current || !reply) return;
    flight.current = true; setBusy(true); setError('');
    const epoch = ownerEpoch.current;
    try {
      await onboardingRequest('response', secret, 'DELETE', { expectedRevision: reply.revision });
      if (epoch !== ownerEpoch.current) return;
      if (ownerContext) clearDraft(management, ownerContext);
      if (management) forgetManagementSecret(CURRENT_VERSION); else setRegularSession(null);
      setReply(null); setLink(''); setDraft(null); draftRef.current = null; setConfirmDelete(false); setScreen('deleted');
    } catch (e) { if (epoch === ownerEpoch.current) { if (e instanceof RequestError && e.status === 409) { setConfirmDelete(false); setConflict(true); setError(t.conflict); } else { setDeleteUnknown(true); setError(t.deleteUnknown); } } }
    finally { if (epoch === ownerEpoch.current) { flight.current = false; setBusy(false); } }
  }
  async function copyLink() {
    setError(''); setLink(''); setCopied(false);
    const epoch = ownerEpoch.current;
    try {
      const result = await onboardingRequest<{ path: string }>('manage-link', secret, 'POST', {});
      if (epoch !== ownerEpoch.current) return;
      const url = window.location.origin + result.path;
      try { await navigator.clipboard.writeText(url); if (epoch === ownerEpoch.current) setCopied(true); } catch { if (epoch === ownerEpoch.current) setLink(url); }
    } catch (e) { if (epoch === ownerEpoch.current) { if (e instanceof RequestError && e.status === 401) setScreen('denied'); setError(t.error); } }
  }
  const locked = Boolean(draft?.pending) || busy;
  const allSkipped = a.topics.skip && a.motivation.skip && a.experience.skip && a.format.skip;
  const fieldProps = (field: string) => ({ 'data-field': field, 'aria-invalid': fieldError?.field === field || undefined, 'aria-describedby': fieldError?.field === field ? 'onboarding-field-error' : undefined });
  function toggle(question: 'topics' | 'motivation' | 'format', value: string, max: number) {
    change(current => {
      const selected = current[question].choices as string[];
      let choices = selected.includes(value) ? selected.filter(v => v !== value) : selected.length < max ? [...selected, value] : selected;
      if (question === 'format' && value === 'browsing') choices = selected.includes(value) ? [] : ['browsing'];
      else if (question === 'format' && !selected.includes(value)) choices = [...selected.filter(v => v !== 'browsing'), value].slice(0, max);
      return { ...current, [question]: { ...current[question], skip: false, choices, ...(question === 'topics' && !choices.includes('other') ? { other: '' } : {}) } } as Answers;
    });
  }
  const questionIndex = steps.indexOf(step);
  const isQuestion = screen === 'flow' && questionIndex < 4;
  const maxChoices = step === 'topics' ? 3 : 2;
  const title = screen === 'welcome' ? t.welcome : screen === 'saved' ? t.saved : screen === 'deleted' ? t.deleted : screen === 'denied' ? t.denied : step === 'motivation' && a.topics.skip ? t.motivationEmpty : t[step];
  return <section className="onboarding-page" data-step={screen === 'flow' ? step : screen}
    onFocus={event => { if (event.target.matches('button:focus-visible, input, select, textarea')) revealField(event.target); }}>
    <div className="onboarding-topline">
      <span className="onboarding-eyebrow">
        {isQuestion ? <>{t.question} {questionIndex + 1} / 4</> : screen === 'flow' ? labels[language][step] : t.survey}
        {isQuestion && <span className="onboarding-progress" aria-hidden="true">
          {steps.slice(0, 4).map((s, i) => <span key={s} className={i <= questionIndex ? 'reached' : undefined} />)}
        </span>}
      </span>
      <Link className="onboarding-quiet" to={returnTo}>{t.close} <Icon name="close" size={16} /></Link>
    </div>
    {screen === 'welcome' && <div className="onboarding-posters" aria-hidden="true">
      {['games', 'code', 'robotics'].map(topic => <img key={topic} src={`/covers/idea-${topic}.webp`} width="92" height="92" alt="" />)}
    </div>}
    {screen === 'saved' && <div className="saved-mark" aria-hidden="true">
      <Icon name="check" size={27} />
    </div>}
    <h1 ref={heading} tabIndex={-1}>{title}</h1>
    {screen === 'welcome' && <>
      <p className="onboarding-estimate">{t.timeEstimate}</p>
      <p className="onboarding-lead">{t.intro}{showPrivacyDraft && <> <Link to="/datenschutz">{language === 'de' ? 'Datenschutz' : 'Privacy'}</Link></>}</p>
      <button type="button" className="onboarding-primary" disabled={busy || now < retryAt} onClick={() => void startAgain()}>
        {busy ? t.loading : t.start} <Icon name="arrow-right" />
      </button>
    </>}
    {screen === 'denied' && <><p>{t.deniedHint}</p>{management && <p>{t.linkMemory}</p>}<button type="button" className="onboarding-primary" disabled={busy || version !== undefined && version !== CURRENT_VERSION} onClick={() => void startAgain()}>{t.restart}</button></>}
    {screen === 'flow' && <>
      {step === 'topics' || step === 'motivation' || step === 'format' ? <fieldset aria-describedby="question-help">
        <legend className="sr-only">{title}</legend>
        <p id="question-help" aria-live="polite">
          {a[step].choices.length >= maxChoices ? t.limit : step === 'topics' ? t.choose3 : step === 'motivation' ? t.choose2 : t.formatsHelp}
          <span>{a[step].choices.length} / {maxChoices}</span>
        </p>
        {step === 'motivation' && !a.topics.skip && <p className="onboarding-chosen">
          {a.topics.choices.map(v => v === 'other' ? a.topics.other : optionLabel(language, v)).join(' · ')}
        </p>}
        <div className="onboarding-choices">
          {(step === 'topics' ? topics : step === 'motivation' ? motives : formats).map((value, i) => {
            const selected = (a[step].choices as string[]).includes(value);
            const atLimit = !selected && a[step].choices.length >= maxChoices && value !== 'browsing';
            return <button key={value} type="button" className="onboarding-choice" aria-pressed={selected}
              disabled={locked || atLimit} {...(i === 0 ? fieldProps('choices') : {})}
              aria-expanded={value === 'other' ? selected : undefined} aria-controls={value === 'other' ? 'other-topic' : undefined}
              onClick={() => {
                toggle(step, value, maxChoices);
                if (value === 'other' && !selected) {
                  requestAnimationFrame(() => document.getElementById('other-topic')?.focus());
                }
              }}>
              {step === 'topics' && <Icon name={topicIcons[value] ?? 'idea'} size={20} className="onboarding-choice-icon" />}
              <span className="onboarding-choice-label">{optionLabel(language, value, step)}</span>
              <span className="onboarding-check" aria-hidden="true">{selected && <Icon name="check" size={14} />}</span>
            </button>;
          })}
        </div>
        {step === 'topics' && a.topics.choices.includes('other') && <label htmlFor="other-topic">{t.other}<input id="other-topic" maxLength={80} value={a.topics.other} {...fieldProps('other')} onChange={e => change(c => ({ ...c, topics: { ...c.topics, other: e.target.value } }))} /></label>}
        {step === 'motivation' && <label>{t.ownWords}<textarea maxLength={300} rows={3} value={a.motivation.text} {...fieldProps('text')} onChange={e => change(c => ({ ...c, motivation: { ...c.motivation, skip: false, text: e.target.value } }))} /></label>}
      </fieldset> : step === 'experience' ? <fieldset aria-describedby="question-help"><legend className="sr-only">{title}</legend><p id="question-help">{t.experienceHelp}</p><div className="onboarding-radio-choices">{experiences.map((value, i) => <label className="onboarding-radio" key={value}><input type="radio" name="experience" value={value} checked={a.experience.level === value} {...(i === 0 ? fieldProps('level') : {})} onChange={() => change(c => ({ ...c, experience: { skip: false, level: value, wish: value === 'newcomer' ? c.experience.wish : '', example: value !== 'newcomer' ? c.experience.example : '', url: value !== 'newcomer' ? c.experience.url : '' } }))} />{optionLabel(language, value)}</label>)}</div>
        {a.experience.level === 'newcomer' ? <label>{t.wish}<textarea rows={3} maxLength={300} value={a.experience.wish} {...fieldProps('wish')} onChange={e => change(c => ({ ...c, experience: { ...c.experience, wish: e.target.value } }))} /></label> : a.experience.level && <><label>{t.example}<textarea rows={4} maxLength={500} value={a.experience.example} {...fieldProps('example')} onChange={e => change(c => ({ ...c, experience: { ...c.experience, example: e.target.value } }))} /></label><label>{t.url}<input type="url" maxLength={500} value={a.experience.url} {...fieldProps('url')} onChange={e => change(c => ({ ...c, experience: { ...c.experience, url: e.target.value } }))} /></label></>}
      </fieldset> : step === 'contact' ? <div className="onboarding-contact">
        <p>{t.contactHint}</p>
        <label>{t.name}<input autoComplete="given-name" maxLength={80} value={a.contact.name} {...fieldProps('name')} onChange={e => change(c => ({ ...c, contact: { ...c.contact, name: e.target.value } }))} /></label>
        <label>{t.channel}<select value={a.contact.channel} onChange={e => change(c => ({ ...c, contact: { ...c.contact, channel: e.target.value as 'email' | 'discord', value: '', permission: false } }))}><option value="email">Email</option><option value="discord">Discord</option></select></label>
        <label>{t.value}<input type={a.contact.channel === 'email' ? 'email' : 'text'} autoComplete={a.contact.channel === 'email' ? 'email' : 'off'} maxLength={a.contact.channel === 'email' ? 254 : 100} value={a.contact.value} {...fieldProps('value')} onChange={e => change(c => ({ ...c, contact: { ...c.contact, value: e.target.value } }))} /></label>
        <label className="onboarding-permission"><input type="checkbox" checked={a.contact.permission} {...fieldProps('permission')} onChange={e => change(c => ({ ...c, contact: { ...c.contact, permission: e.target.checked } }))} />{t.permission}</label>
        {a.contact.value.trim() && !a.contact.permission && <div className="onboarding-note"><p>{t.consentHint}</p><button type="button" className="onboarding-secondary" onClick={() => advance(false, true)}>{t.withoutContact}</button></div>}
      </div> : <>
        {!answersSchema.safeParse(a).success && !locked ? <div className="onboarding-note">
          <p>{allSkipped ? t.allSkipped : t.reviewInvalid}</p>
          {allSkipped && <button type="button" className="onboarding-secondary" onClick={() => go('topics', true)}>
            {t.returnTopics}
          </button>}
        </div> : <p>{t.reviewHint}</p>}
        {draft?.pending && <p>{t.pendingHint}</p>}
        <AnswerSummary answers={a} language={language} edit={!locked && !conflict ? question => go(question, true) : undefined} />
      </>}
      <div className="onboarding-controls" ref={controls}>
        {fieldError && <p id="onboarding-field-error" className="onboarding-error" role="alert">{fieldError.message}</p>}
        {error && <p className="onboarding-error" role="alert">{error}</p>}
        {conflict && <button type="button" className="onboarding-secondary" disabled={busy} onClick={() => void reread(true)}>{t.reread}</button>}
        <div className="onboarding-actions">
          {questionIndex > 0 && !editing && <button type="button" className="onboarding-quiet onboarding-back" aria-label={t.back}
            disabled={locked || conflict} onClick={() => go(steps[questionIndex - 1]!)}>
            <Icon name="arrow-left" /><span>{t.back}</span>
          </button>}
          {step !== 'review' && <button type="button" className="onboarding-quiet" disabled={locked} onClick={() => advance(true)}>{t.skip}</button>}
          {step === 'review' ? <button type="button" className="onboarding-primary"
            disabled={busy || now < retryAt || conflict || !draft?.pending && !answersSchema.safeParse(a).success}
            onClick={() => void send(draft?.pending)}>
            {busy ? t.sending : draft?.pending ? t.retry : t.save}
          </button> : <button type="button" className="onboarding-primary" onClick={() => advance()} disabled={locked}>
            {editing ? t.toReview : t.next} <Icon name="arrow-right" />
          </button>}
        </div>
      </div>
      <p className="onboarding-persistence">{persistent ? t.storage : t.memory}{management && <> {t.linkMemory}</>}</p>
    </>}
    {screen === 'saved' && reply && <>
      <p className="saved-hint">{t.savedHint}</p>
      <div className="saved-links">
        <Link to="/events"><Icon name="calendar" />{t.seeEvents}</Link>
        <Link to="/ideas"><Icon name="idea" />{t.seeIdeas}</Link>
      </div>
      <details className="saved-details" open={management || Boolean(localBackup)}>
        <summary>
          <Icon name="list" />{t.manageAnswers}<Icon name="chevron-down" />
        </summary>
        <AnswerSummary answers={reply.answers} language={language} />
        {confirmDelete ? <div className="onboarding-delete" role="group" aria-label={t.delete}>
          <p>{t.deleteHint}</p>
          <div className="onboarding-actions">
            <button ref={cancelDelete} type="button" className="onboarding-secondary" disabled={busy}
              onClick={() => setConfirmDelete(false)}>{t.cancel}</button>
            <button type="button" className="onboarding-danger" disabled={busy}
              onClick={() => void remove()}>{busy ? t.loading : t.deleteFinal}</button>
          </div>
        </div> : <div className="onboarding-actions">
          <button type="button" className="onboarding-secondary" disabled={busy} onClick={editSaved}>
            <Icon name="pencil" size={16} />{localBackup ? t.local : t.editSaved}
          </button>
          <button ref={deleteButton} type="button" className="onboarding-quiet onboarding-danger-text" disabled={busy}
            onClick={() => setConfirmDelete(true)}>{t.delete}</button>
        </div>}
      </details>
      <details className="saved-details">
        <summary>
          <Icon name="link" />{t.saveLink}<Icon name="chevron-down" />
        </summary>
        <p id="private-link-hint">{t.linkHint}</p>
        <button type="button" className="onboarding-secondary" disabled={busy}
          aria-describedby="private-link-hint" onClick={() => void copyLink()}>{t.privateLink}</button>
        {copied && <p role="status">{t.copied}</p>}
        {link && <label>{t.copyFallback}<input readOnly value={link} onFocus={e => e.target.select()} /></label>}
      </details>
      {management && <p className="onboarding-persistence">{t.linkMemory}</p>}
      {(conflict || deleteUnknown) && <button type="button" className="onboarding-secondary"
        disabled={busy} onClick={() => void reread()}>{t.reread}</button>}
    </>}
    {screen !== 'flow' && error && <p className="onboarding-error" role="alert">{error}</p>}{busy && screen !== 'flow' && <p role="status">{t.loading}</p>}{screen === 'flow' && busy && step === 'review' && <span className="sr-only" role="status">{t.sending}</span>}{unconfirmed && !error && <p role="status">{t.uncertain}</p>}
  </section>;
}
