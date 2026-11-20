import { lazy, Suspense, useRef, useState, type FormEvent } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { eventCover, ideaCover, postCover } from '../activity-covers';
import { CoverPicker } from './CoverPicker';
import { Icon } from '../shared/icon';
import { DateField, TimeField } from '../shared/date-time';
import { useResource } from '../shared/use-resource';
import { eventDate, eventDetailSchema, eventsSchema, ideaDate, ideaDetailSchema, ideasSchema, postDetailSchema, postsSchema, readingTime, type Event, type Idea, type Post } from './data';

const AdminInterests = lazy(() => import('./AdminInterests'));

type Language = 'de' | 'en';
const sessionSchema = z.object({ configured: z.boolean(), authenticated: z.boolean() });
const saveSchema = z.object({ id: z.number().int() });
const text = {
  de: { admin: 'Verwalten', login: 'Admin-Zugang', loginHint: 'Melde dich mit dem Admin-Passwort an, um Events, Ideen und Beiträge zu verwalten.', password: 'Passwort', signIn: 'Anmelden', signOut: 'Abmelden',
    setup: 'Admin-Zugang einrichten', setupHint: 'Setze ADMIN_PASSWORD (mindestens 16 Zeichen) und ADMIN_SESSION_SECRET (mindestens 32 Zeichen) für die API. Starte die API danach neu.',
    wrongPassword: 'Das Passwort stimmt nicht.', rate: 'Zu viele Versuche. Bitte in 15 Minuten erneut probieren.', error: 'Etwas ist schiefgelaufen. Bitte erneut versuchen.',
    events: 'Events', ideas: 'Ideen', newEvent: 'Event erstellen', edit: 'Bearbeiten', overview: 'Übersicht',
    noEvents: 'Noch keine Events veröffentlicht.', noIdeas: 'Noch keine Ideen veröffentlicht.', title: 'Titel', description: 'Beschreibung',
    date: 'Datum', endDate: 'Enddatum', start: 'Beginn', end: 'Ende', location: 'Raum',
    category: 'Format', optional: 'Optional', save: 'Veröffentlichen', update: 'Änderungen speichern', saving: 'Wird gespeichert …',
    preview: 'Vorschau', cancel: 'Abbrechen', dateHint: 'Ein Termin ist optional. Wenn du ihn einträgst, gib auch Beginn und Ende an.',
    invalid: 'Bitte prüfe Titel, Beschreibung und Termin. Das Ende muss nach dem Beginn liegen.', session: 'Deine Sitzung ist abgelaufen. Melde dich erneut an.',
    intro: 'Alles an einem Ort veröffentlichen und aktualisieren.', back: 'Zur Website', loading: 'Lädt …', loadError: 'Inhalte konnten nicht geladen werden.', retry: 'Erneut versuchen',
    blog: 'Blog', newPost: 'Beitrag erstellen', noPosts: 'Noch keine Beiträge veröffentlicht.', postText: 'Text',
    postHint: 'Leere Zeilen trennen Absätze. Eine Zeile, die mit „## “ beginnt, wird eine Zwischenüberschrift.',
    dateOpen: 'Termin folgt', paragraph: 'Absatz', subheading: 'Zwischenüberschrift', formatting: 'Textformatierung',
    previewPlaceholder: 'Der Text erscheint hier, sobald du schreibst …',
  },
  en: { admin: 'Manage', login: 'Admin access', loginHint: 'Sign in with the admin password to manage events, ideas and posts.', password: 'Password', signIn: 'Sign in', signOut: 'Sign out',
    setup: 'Set up admin access', setupHint: 'Set ADMIN_PASSWORD (at least 16 characters) and ADMIN_SESSION_SECRET (at least 32 characters) for the API, then restart it.',
    wrongPassword: 'That password is incorrect.', rate: 'Too many attempts. Try again in 15 minutes.', error: 'Something went wrong. Please try again.',
    events: 'Events', ideas: 'Ideas', newEvent: 'Create event', edit: 'Edit', overview: 'Overview',
    noEvents: 'No events published yet.', noIdeas: 'No ideas published yet.', title: 'Title', description: 'Description',
    date: 'Date', endDate: 'End date', start: 'Start', end: 'End', location: 'Room',
    category: 'Format', optional: 'Optional', save: 'Publish', update: 'Save changes', saving: 'Saving …',
    preview: 'Preview', cancel: 'Cancel', dateHint: 'The date is optional. If you set one, add both a start and end time.',
    invalid: 'Check the title, description and schedule. The end must follow the start.', session: 'Your session expired. Sign in again.',
    intro: 'Publish and update everything in one place.', back: 'Back to website', loading: 'Loading …', loadError: 'Could not load the content.', retry: 'Try again',
    blog: 'Blog', newPost: 'New post', noPosts: 'No posts published yet.', postText: 'Text',
    postHint: 'Blank lines separate paragraphs. A line starting with "## " becomes a subheading.',
    dateOpen: 'Date to be announced', paragraph: 'Paragraph', subheading: 'Subheading', formatting: 'Text formatting',
    previewPlaceholder: 'The text will appear here as you write …',
  },
} as const;

function AdminLogin({ language, refresh, configured }: { language: Language; refresh: () => void; configured: boolean }) {
  const t = text[language];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'wrongPassword' | 'rate' | 'error' | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    const form = event.currentTarget;
    try {
      const password = String(new FormData(form).get('password') ?? '');
      const response = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }), signal: AbortSignal.timeout(15000) });
      if (!response.ok) { setError(response.status === 429 ? 'rate' : response.status === 401 ? 'wrongPassword' : 'error'); return; }
      form.reset(); refresh();
    } catch { setError('error'); } finally { setBusy(false); }
  }
  return <div className="admin-login"><Link to="/" className="admin-back"><Icon name="arrow-left" size={17} />{t.back}</Link><span className="admin-lock"><Icon name="settings" size={25} /></span><h1>{configured ? t.login : t.setup}</h1><p>{configured ? t.loginHint : t.setupHint}</p>{configured && <form onSubmit={submit}><label>{t.password}<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>{error && <p role="alert" className="admin-error">{t[error]}</p>}<button className="admin-primary" disabled={busy}>{busy ? t.loading : t.signIn}</button></form>}</div>;
}

function AdminLoadState({ language, loading, retry }: { language: Language; loading: boolean; retry: () => void }) {
  const t = text[language];
  return <div className="admin-load-state">{loading ? <p role="status">{t.loading}</p> : <><p role="alert">{t.loadError}</p><button type="button" className="admin-secondary" onClick={retry}>{t.retry}</button></>}</div>;
}

function AdminHome({ language }: { language: Language }) {
  const t = text[language];
  const de = language === 'de';
  const events = useResource('/api/events', eventsSchema);
  const ideas = useResource('/api/ideas', ideasSchema);
  const posts = useResource('/api/blog', postsSchema);
  const [tab, setTab] = useState<'events' | 'ideas' | 'posts'>('events');
  const [error, setError] = useState('');
  async function remove(kind: 'events' | 'ideas' | 'posts', id: number) {
    const confirmText = kind === 'events' ? de ? 'Event wirklich entfernen?' : 'Remove this event?'
      : kind === 'ideas' ? de ? 'Idee wirklich entfernen?' : 'Remove this idea?'
        : de ? 'Beitrag wirklich entfernen?' : 'Remove this post?';
    if (!window.confirm(confirmText)) return;
    setError('');
    try {
      const response = await fetch(`/api/admin/${kind}/${id}`, { method: 'DELETE', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('Delete failed');
      if (kind === 'events') events.retry(); else if (kind === 'ideas') ideas.retry(); else posts.retry();
    } catch { setError(de ? 'Konnte nicht entfernt werden. Bitte erneut versuchen.' : 'Could not remove it. Please try again.'); }
  }
  const removeLabel = de ? 'Entfernen' : 'Remove';
  return <>
    <div className="admin-heading"><div><h1>{t.admin}</h1><p>{t.intro}</p></div><div className="admin-create-actions"><Link className="admin-primary" to="/admin/events/new"><Icon name="plus" size={18} />{t.newEvent}</Link><Link className="admin-secondary" to="/admin/blog/new"><Icon name="pencil" size={18} />{t.newPost}</Link></div></div>
    <div className="admin-tabs" role="group" aria-label={t.admin}>
      <button type="button" aria-pressed={tab === 'events'} onClick={() => setTab('events')}><Icon name="event" size={16} />{t.events}{events.data !== null && <span className="admin-tab-count" aria-hidden="true">{events.data.events.length}</span>}</button>
      <button type="button" aria-pressed={tab === 'ideas'} onClick={() => setTab('ideas')}><Icon name="idea" size={16} />{t.ideas}{ideas.data !== null && <span className="admin-tab-count" aria-hidden="true">{ideas.data.ideas.length}</span>}</button>
      <button type="button" aria-pressed={tab === 'posts'} onClick={() => setTab('posts')}><Icon name="pencil" size={16} />{t.blog}{posts.data !== null && <span className="admin-tab-count" aria-hidden="true">{posts.data.posts.length}</span>}</button>
    </div>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {tab === 'events' && (events.data ? events.data.events.length ? <ul className="admin-rows">{events.data.events.map(event => <li key={event.id}><img src={eventCover(event).src} alt="" width="52" height="52" /><div className="admin-row-copy"><span>{event.title}</span><span className="admin-row-meta">{event.plannedDate ? `${eventDate(event.plannedDate, language, { day: '2-digit', month: '2-digit', year: 'numeric' })}${event.startTime ? ` · ${event.startTime.slice(0, 5)} Uhr` : ''}` : t.dateOpen}</span></div><div className="admin-row-actions"><Link className="admin-row-edit" to={`/admin/events/${event.id}/edit`}>{t.edit}<Icon name="arrow-right" size={15} /></Link><button type="button" className="admin-remove" onClick={() => void remove('events', event.id)}>{removeLabel}</button></div></li>)}</ul> : <div className="admin-empty"><Icon name="calendar" size={26} /><p>{t.noEvents}</p></div> : <AdminLoadState language={language} loading={events.loading} retry={events.retry} />)}
    {tab === 'ideas' && (ideas.data ? ideas.data.ideas.length ? <ul className="admin-rows">{ideas.data.ideas.map(idea => <li key={idea.id}><img src={ideaCover(idea).src} alt="" width="52" height="52" /><div className="admin-row-copy"><span>{idea.title}</span><span className="admin-row-meta">{ideaDate(idea.createdAt, language)}</span></div><div className="admin-row-actions"><Link className="admin-row-edit" to={`/admin/ideas/${idea.id}/edit`}>{t.edit}<Icon name="arrow-right" size={15} /></Link><button type="button" className="admin-remove" onClick={() => void remove('ideas', idea.id)}>{removeLabel}</button></div></li>)}</ul> : <div className="admin-empty"><Icon name="idea" size={26} /><p>{t.noIdeas}</p></div> : <AdminLoadState language={language} loading={ideas.loading} retry={ideas.retry} />)}
    {tab === 'posts' && (posts.data ? posts.data.posts.length ? <ul className="admin-rows">{posts.data.posts.map(post => <li key={post.id}><img src={postCover(post).src} alt="" width="52" height="52" /><div className="admin-row-copy"><span>{post.title}</span><span className="admin-row-meta">{ideaDate(post.createdAt, language)} · {readingTime(post.description, language)}</span></div><div className="admin-row-actions"><Link className="admin-row-edit" to={`/admin/blog/${post.id}/edit`}>{t.edit}<Icon name="arrow-right" size={15} /></Link><button type="button" className="admin-remove" onClick={() => void remove('posts', post.id)}>{removeLabel}</button></div></li>)}</ul> : <div className="admin-empty"><Icon name="pencil" size={26} /><p>{t.noPosts}</p></div> : <AdminLoadState language={language} loading={posts.loading} retry={posts.retry} />)}
    <Link className="admin-extra" to="/admin/interests"><Icon name="compass" size={16} />{de ? 'Wünsche fürs Lab' : 'Wishes for the Lab'}</Link>
  </>;
}

function AdminForm({ language, kind, item }: { language: Language; kind: 'event' | 'idea' | 'post'; item?: Event | Idea | Post }) {
  const t = text[language];
  const navigate = useNavigate();
  const edit = Boolean(item);
  const [title, setTitle] = useState(item?.title ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const event = kind === 'event' && item && 'placeType' in item ? item : undefined;
  const post = kind === 'post' && item ? item as Post : undefined;
  const [selectedCover, setSelectedCover] = useState<string | null>(kind === 'post' ? post?.coverUrl ?? null : event?.coverUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'invalid' | 'session' | 'error' | null>(null);
  const cover = kind === 'event' ? eventCover({ title, coverUrl: selectedCover }) : kind === 'post' ? postCover({ title, coverUrl: selectedCover }) : ideaCover(item && 'voteCount' in item ? item : { title });
  const textRef = useRef<HTMLTextAreaElement>(null);
  function insertText(marker: string) {
    const field = textRef.current;
    if (!field) return;
    const start = field.selectionStart ?? description.length;
    const end = field.selectionEnd ?? start;
    const before = description.slice(0, start);
    const after = description.slice(end);
    const prefix = marker === '## ' && before !== '' && !before.endsWith('\n') ? '\n\n' : '';
    const insert = `${prefix}${marker}`;
    setDescription(`${before}${insert}${after}`);
    const caret = before.length + insert.length;
    requestAnimationFrame(() => { field.focus(); field.setSelectionRange(caret, caret); });
  }
  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault(); setError(null);
    const values = new FormData(submission.currentTarget);
    const body = kind === 'idea' ? { title: String(values.get('title') ?? '').trim(), description: String(values.get('description') ?? '').trim() } : kind === 'post' ? {
      title: String(values.get('title') ?? '').trim(), description: String(values.get('description') ?? '').trim(), coverUrl: selectedCover ?? cover.src,
    } : {
      title: String(values.get('title') ?? '').trim(), description: String(values.get('description') ?? '').trim(),
      plannedDate: values.get('plannedDate') || null, endDate: values.get('endDate') || null,
      startTime: values.get('startTime') || null, endTime: values.get('endTime') || null,
      placeType: 'SCHOOL', generalLocation: String(values.get('generalLocation') ?? '').trim().toUpperCase(), coverUrl: selectedCover ?? cover.src,
      category: values.get('category') || 'OTHER',
    };
    if (!body.title || !body.description || (kind === 'event' && !body.generalLocation) || (kind === 'event' && 'plannedDate' in body && ((body.plannedDate || body.startTime || body.endTime) && !(body.plannedDate && body.startTime && body.endTime) || Boolean(body.startTime && body.endTime && !body.endDate && body.endTime <= body.startTime)))) { setError('invalid'); return; }
    setBusy(true);
    try {
      const collection = kind === 'event' ? 'events' : kind === 'post' ? 'posts' : 'ideas';
      const response = await fetch(`/api/admin/${collection}${edit ? `/${item!.id}` : ''}`, {
        method: edit ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) { setError(response.status === 401 ? 'session' : response.status === 400 ? 'invalid' : 'error'); return; }
      const saved = saveSchema.parse(await response.json());
      navigate(`/${kind === 'event' ? 'events' : kind === 'post' ? 'blog' : 'ideas'}/${saved.id}`);
    } catch { setError('error'); } finally { setBusy(false); }
  }
  return <div className="admin-editor"><Link to="/admin" className="admin-back"><Icon name="arrow-left" size={17} />{t.overview}</Link><div className="admin-editor-grid"><aside>{kind === 'post' ? <div className="idea-form-preview" aria-hidden="true"><img src={cover.src} alt="" width="480" height="480" decoding="async" /><div><span>{readingTime(description, language)}</span><strong>{title || t.title}</strong><p>{description || t.previewPlaceholder}</p></div></div> : <img src={cover.src} alt="" width="480" height="480" decoding="async" />}<p>{t.preview}</p></aside><form onSubmit={submit} aria-busy={busy}><h1>{edit ? t.edit : kind === 'post' ? t.newPost : t.newEvent}</h1><label className="admin-title"><span className="sr-only">{t.title}</span><input name="title" value={title} onChange={change => setTitle(change.target.value)} maxLength={120} required placeholder={t.title} /><span className="admin-title-count" aria-hidden="true">{title.length}/120</span></label>{kind === 'event' && <><div className="admin-schedule"><div className="admin-schedule-row"><Icon name="calendar" size={19} /><DateField name="plannedDate" label={t.date} language={language} defaultValue={event?.plannedDate ?? ''} /><DateField name="endDate" label={`${t.endDate} · ${t.optional}`} language={language} defaultValue={event?.endDate ?? ''} /></div><div className="admin-schedule-row"><Icon name="clock" size={19} /><TimeField name="startTime" label={t.start} language={language} defaultValue={event?.startTime?.slice(0, 5) ?? ''} /><TimeField name="endTime" label={t.end} language={language} defaultValue={event?.endTime?.slice(0, 5) ?? ''} /></div></div><p className="admin-hint">{t.dateHint}</p><div className="admin-location"><Icon name="pin" size={19} /><label>{t.location}<input name="generalLocation" maxLength={30} defaultValue={event?.generalLocation === 'GSO' ? '' : event?.generalLocation ?? ''} placeholder="C001" required /></label></div></>}{kind !== 'idea' && <CoverPicker language={language} value={selectedCover} onChange={setSelectedCover} />}{kind === 'event' && <label className="admin-category">{t.category}<select name="category" defaultValue={event?.category ?? 'OTHER'}><option value="OTHER">Event</option><option value="WORKSHOP">Workshop</option><option value="TALK">Talk</option><option value="BUILD_NIGHT">Build Night</option><option value="STUDY_SESSION">Study Session</option><option value="HACKATHON">Hackathon</option><option value="SOCIAL">Social</option></select></label>}<div className="admin-field"><div className="admin-field-head"><label htmlFor="admin-description">{kind === 'post' ? t.postText : t.description}</label><span className="admin-field-note" aria-hidden="true">{kind === 'post' ? readingTime(description, language) : `${description.length}/${kind === 'event' ? 12000 : 5000}`}</span></div>{kind === 'post' && <div className="admin-text-tools" role="group" aria-label={t.formatting}><button type="button" onClick={() => insertText('\n\n')}>¶ {t.paragraph}</button><button type="button" onClick={() => insertText('## ')}>## {t.subheading}</button></div>}<textarea id="admin-description" name="description" required maxLength={kind === 'event' ? 12000 : kind === 'post' ? 20000 : 5000} rows={kind === 'post' ? 16 : 8} value={description} onChange={change => setDescription(change.target.value)} ref={textRef} />{kind === 'post' && <p className="admin-hint">{t.postHint}</p>}</div>{error && <p role="alert" className="admin-error">{t[error]}</p>}<div className="admin-form-actions"><button className="admin-primary" disabled={busy}>{busy ? t.saving : edit ? t.update : t.save}</button><Link to="/admin">{t.cancel}</Link></div></form></div></div>;
}

function AdminEdit({ language, kind }: { language: Language; kind: 'event' | 'idea' | 'post' }) {
  const { id } = useParams();
  const event = useResource(kind === 'event' ? `/api/events/${encodeURIComponent(id ?? '')}` : null, eventDetailSchema);
  const idea = useResource(kind === 'idea' ? `/api/ideas/${encodeURIComponent(id ?? '')}` : null, ideaDetailSchema);
  const post = useResource(kind === 'post' ? `/api/blog/${encodeURIComponent(id ?? '')}` : null, postDetailSchema);
  const item = kind === 'event' ? event.data?.event : kind === 'idea' ? idea.data?.idea : post.data?.post;
  if (!item) {
    const current = kind === 'event' ? event : kind === 'idea' ? idea : post;
    return <div className="admin-loading"><p role={current.loading ? 'status' : 'alert'}>{current.loading ? text[language].loading : text[language].error}</p>{!current.loading && <button className="admin-secondary" type="button" onClick={current.retry}>{language === 'de' ? 'Erneut versuchen' : 'Try again'}</button>}</div>;
  }
  return <AdminForm key={`${kind}-${item.id}`} kind={kind} language={language} item={item} />;
}

export default function Admin({ language }: { language: Language }) {
  const session = useResource('/api/admin/session', sessionSchema);
  const [signingOut, setSigningOut] = useState(false);
  const navigate = useNavigate();
  const t = text[language];
  async function logout() {
    setSigningOut(true);
    try { await fetch('/api/admin/logout', { method: 'POST', signal: AbortSignal.timeout(15000) }); }
    finally { session.retry(); navigate('/admin'); setSigningOut(false); }
  }
  if (signingOut) return <div className="admin-loading"><p role="status">{t.loading}</p></div>;
  if (!session.data) return <div className="admin-loading"><AdminLoadState language={language} loading={session.loading} retry={session.retry} /></div>;
  if (!session.data.authenticated) return <AdminLogin language={language} configured={session.data.configured} refresh={session.retry} />;
  return <div className="admin-shell"><div className="admin-topline"><Link to="/admin"><Icon name="settings" size={17} />{t.admin}</Link><button type="button" onClick={() => void logout()}>{t.signOut}</button></div><Suspense fallback={<p role="status">{t.loading}</p>}><Routes><Route path="interests" element={<AdminInterests language={language} onUnauthorized={session.retry} />} /><Route index element={<AdminHome language={language} />} /><Route path="events/new" element={<AdminForm language={language} kind="event" />} /><Route path="events/:id/edit" element={<AdminEdit language={language} kind="event" />} /><Route path="ideas/:id/edit" element={<AdminEdit language={language} kind="idea" />} /><Route path="blog/new" element={<AdminForm language={language} kind="post" />} /><Route path="blog/:id/edit" element={<AdminEdit language={language} kind="post" />} /></Routes></Suspense></div>;
}
