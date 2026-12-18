import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { activityCover, uploadedCoverTone, type CoverTone } from '../activity-covers';
import { pageTitle, siteName } from '../shared/pages';
import { Icon } from '../shared/icon';
import { useResource } from '../shared/use-resource';
import { eventDate, eventDetailSchema, eventIsPast, eventsSchema, ideaDate, ideaDetailSchema, ideasSchema, postDetailSchema, postsSchema, readingTime, type Event, type Idea, type Post } from './data';
import { NewIdea, VoteButton } from './PublicIdeas';
import { GoingButton } from './GoingButton';

import { readStorage, writeStorage } from '../shared/safe-storage';
import { CoverArtwork } from './CoverArtwork';
import { HostedBy } from './HostedBy';
import { LabPosters } from './LabPosters';
import { Legal } from './Legal';
import { OnboardingInvitation } from './OnboardingInvitation';

const Onboarding = lazy(() => import('./Onboarding'));
const Admin = lazy(() => import('./Admin'));
type Language = 'de' | 'en';

function useCoverTone(cover: ReturnType<typeof activityCover>) {
  const [sampled, setSampled] = useState<{ src: string; tone: CoverTone } | null>(null);
  return {
    tone: cover.custom && sampled?.src === cover.src ? sampled.tone : cover.tone,
    onLoad: (image: HTMLImageElement) => {
      if (cover.custom) setSampled({ src: cover.src, tone: uploadedCoverTone(image) });
    },
  };
}

function postBlocks(description: string) {
  return description.split(/\n\s*\n/).map((block, index) => block.startsWith('## ')
    ? <h3 key={index}>{block.slice(3).trim()}</h3>
    : <p key={index}>{block}</p>);
}

const words = {
  de: { events: 'Events', ideas: 'Ideen', addIdea: 'Idee hinzufügen',
    discover: 'Events entdecken', next: 'Als Nächstes', allEvents: 'Alle Events', allIdeas: 'Alle Ideen',
    eventIntro: 'Workshops, Vorträge und offene Treffen an der GSO.', ideaIntro: 'Schlag ein Projekt vor oder stimme für deine Favoriten.',
    upcoming: 'Anstehend', past: 'Vergangen', noEvents: 'Noch keine Events.', noIdeas: 'Noch keine Ideen.',
    noEventsBody: 'Welches Thema wünschst du dir für den nächsten Workshop?', noPastEvents: 'Noch keine vergangenen Events.', noIdeasBody: 'Was würdest du gern ausprobieren? Teile die erste Idee.',
    dateOpen: 'Termin folgt', locationOpen: 'Ort folgt', about: 'Über dieses Event', theIdea: 'Die Idee',
    published: 'Veröffentlicht', backEvents: 'Alle Events', backIdeas: 'Alle Ideen', addCalendar: 'Zum Kalender hinzufügen',
    maps: 'Ort in Maps öffnen', relatedIdea: 'Entstanden aus einer Idee', moreEvents: 'Weitere Events', moreIdeas: 'Weitere Ideen',
    completed: 'Vergangen', cancelled: 'Abgesagt',
    error: 'Inhalte konnten nicht geladen werden.', retry: 'Erneut versuchen', notFound: 'Diese Seite gibt es nicht.',
    tagline: 'Von Schüler:innen der GSO in Köln', online: 'Online',
    labDescription: 'Wir sind die Tech-Community an der GSO. Hier findest du Leute für dein nächstes Projekt.',
    directory: { events: 'Workshops und Build Nights', ideas: 'Vorschlagen und abstimmen', blog: 'Berichte aus dem Lab' }, shareIdea: 'Idee teilen',
    blog: 'Blog', fromBlog: 'Aus dem Blog', blogIntro: 'Projektberichte, Notizen und Neuigkeiten aus dem Lab.',
    allPosts: 'Alle Beiträge', noPosts: 'Noch keine Beiträge.', noPostsBody: 'Hier erscheinen die ersten Berichte über unsere Projekte und Treffen.',
    backBlog: 'Alle Beiträge', morePosts: 'Weitere Beiträge', thePost: 'Der Beitrag',
  },
  en: { events: 'Events', ideas: 'Ideas', addIdea: 'Add idea',
    discover: 'Explore events', next: 'Up next', allEvents: 'All events', allIdeas: 'All ideas',
    eventIntro: 'Workshops, talks and evenings spent building together.', ideaIntro: 'Suggest a project or vote for your favourites.',
    upcoming: 'Upcoming', past: 'Past', noEvents: 'No events yet.', noIdeas: 'No ideas yet.',
    noEventsBody: 'What would you like to try at the next workshop?', noPastEvents: 'No past events yet.', noIdeasBody: 'What would you like to try? Share the first idea.',
    dateOpen: 'Date to be announced', locationOpen: 'Location to be announced', about: 'About this event', theIdea: 'The idea',
    published: 'Published', backEvents: 'All events', backIdeas: 'All ideas', addCalendar: 'Add to calendar',
    maps: 'Open location in Maps', relatedIdea: 'Started as an idea', moreEvents: 'More events', moreIdeas: 'More ideas',
    completed: 'Past', cancelled: 'Cancelled',
    error: 'Could not load the content.', retry: 'Try again', notFound: 'This page does not exist.',
    tagline: 'Run by students at GSO in Cologne', online: 'Online',
    labDescription: 'We’re GSO’s student tech community. Meet people to build your next project with.',
    directory: { events: 'Workshops and build nights', ideas: 'Suggest projects and vote', blog: 'Demos and stories from the Lab' }, shareIdea: 'Share an idea',
    blog: 'Blog', fromBlog: 'From the blog', blogIntro: 'Build logs, notes and news from the Lab.',
    allPosts: 'All posts', noPosts: 'No posts yet.', noPostsBody: 'Fresh stories from the Lab will appear here.',
    backBlog: 'All posts', morePosts: 'More posts', thePost: 'The post',
  },
} as const;

function NotFound({ language }: { language: Language }) {
  const de = language === 'de';
  const section = useLocation().pathname.split('/')[1];
  const t = words[language];
  const [href, label] = section === 'events' ? ['/events', t.backEvents]
    : section === 'ideas' ? ['/ideas', t.backIdeas]
    : section === 'blog' ? ['/blog', t.backBlog] : ['/', de ? 'Zur Startseite' : 'Back home'];
  useEffect(() => { document.title = `404 · ${t.notFound} · ${siteName}`; }, [t]);
  return <section className="collection-page not-found">
    <div className="collection-head"><div><strong>404</strong>
      <h1>{t.notFound}</h1>
      <p>{de ? 'Der Link ist veraltet oder die Adresse stimmt nicht.' : 'The link may be out of date or the address may be incorrect.'}</p>
    </div></div>
    <Link className="solid-action" to={href}><Icon name="arrow-left" size={17} />{label}</Link>
  </section>;
}

function useDetailTitle(title?: string) {
  useEffect(() => { if (title) document.title = `${title} · ${siteName}`; }, [title]);
}

function LoadState({ language, loading, status, retry }: { language: Language; loading: boolean; status?: number; retry: () => void }) {
  const t = words[language];
  if (loading) return <div className="showcase-load" role="status"><span className="loading-pulse" />{language === 'de' ? 'Lädt …' : 'Loading …'}</div>;
  return <div className="showcase-load"><p role="alert">{status === 404 ? t.notFound : t.error}</p><button type="button" onClick={retry}>{t.retry}</button></div>;
}

function DateTile({ date, language }: { date: string | null; language: Language }) {
  return <span className="date-tile" aria-hidden="true">{date ? <><small>{eventDate(date, language, { month: 'short' })}</small><strong>{eventDate(date, language, { day: '2-digit' })}</strong></> : <Icon name="calendar" size={23} />}</span>;
}

function EventMoment({ event, language }: { event: Event; language: Language }) {
  const t = words[language];
  return <div className="event-moment"><DateTile date={event.plannedDate} language={language} /><div><strong>{event.plannedDate ? eventDate(event.plannedDate, language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : t.dateOpen}</strong>{event.plannedDate && <span>{[event.startTime?.slice(0, 5), event.endTime?.slice(0, 5)].filter(Boolean).join(' – ')}{event.startTime ? ' · Europe/Berlin' : ''}</span>}</div></div>;
}

function EventPlace({ event, language }: { event: Event; language: Language }) {
  const t = words[language];
  const place = event.placeType === 'ONLINE' ? t.online : event.generalLocation === 'GSO' ? '' : event.generalLocation;
  return <div className="event-moment"><span className="place-tile"><Icon name="pin" size={22} /></span><div><strong>{place || (event.placeType === 'SCHOOL' ? language === 'de' ? 'Raum folgt' : 'Room to be announced' : t.locationOpen)}</strong>{event.placeType === 'SCHOOL' && place && <span>{language === 'de' ? 'Raum' : 'Room'}</span>}</div></div>;
}

function EventCard({ event, language, priority = false }: { event: Event; language: Language; priority?: boolean }) {
  const cover = activityCover(event);
  return <li className="event-row"><div className="event-row-date" aria-hidden="true">{event.plannedDate ? <><strong>{eventDate(event.plannedDate, language, { day: 'numeric', month: 'short', year: 'numeric' })}</strong><span>{eventDate(event.plannedDate, language, { weekday: 'long' })}</span></> : <><strong>—</strong><span>{words[language].dateOpen}</span></>}</div><span className="event-row-node" aria-hidden="true" /><Link to={`/events/${event.id}`} className="event-row-card"><div className="event-row-copy"><span className="event-row-mobile-date">{event.plannedDate ? eventDate(event.plannedDate, language, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : words[language].dateOpen}</span><span className="event-row-time">{event.startTime?.slice(0, 5) ?? words[language].dateOpen}</span><h2>{event.title}</h2><p><Icon name="pin" size={16} />{event.placeType === 'ONLINE' ? words[language].online : event.generalLocation === 'GSO' ? language === 'de' ? 'Raum folgt' : 'Room to be announced' : event.generalLocation || words[language].locationOpen}</p>{event.goingCount > 0 && <span className="event-row-going"><Icon name="people" size={14} />{event.goingCount} {language === 'de' ? 'dabei' : 'going'}</span>}</div><CoverArtwork cover={cover} title={event.title} loading={priority ? 'eager' : 'lazy'} /></Link></li>;
}

function IdeaCard({ idea, language, priority = false }: { idea: Idea; language: Language; priority?: boolean }) {
  const cover = activityCover(idea);
  return <li className="idea-card-item"><Link className="idea-card" to={`/ideas/${idea.id}`}><CoverArtwork cover={cover} title={idea.title} loading={priority ? 'eager' : 'lazy'} /><span className="idea-card-copy"><span className="idea-card-date">{ideaDate(idea.createdAt, language)}</span><strong>{idea.title}</strong><span className="idea-card-description">{idea.description}</span></span></Link><VoteButton idea={idea} language={language} /></li>;
}

function PostCard({ post, language, priority = false }: { post: Post; language: Language; priority?: boolean }) {
  const day = post.createdAt.slice(0, 10);
  return <li className="event-row"><div className="event-row-date" aria-hidden="true"><strong>{eventDate(day, language, { day: 'numeric', month: 'short', year: 'numeric' })}</strong><span>{eventDate(day, language, { weekday: 'long' })}</span></div><span className="event-row-node" aria-hidden="true" /><Link to={`/blog/${post.id}`} className="event-row-card"><div className="event-row-copy"><span className="event-row-mobile-date">{ideaDate(post.createdAt, language)}</span><span className="event-row-time">{readingTime(post.description, language)}</span><h2>{post.title}</h2><p className="post-excerpt">{post.description}</p></div><CoverArtwork cover={activityCover(post)} title={post.title} loading={priority ? 'eager' : 'lazy'} /></Link></li>;
}

function Landing({ language }: { language: Language }) {
  const t = words[language];
  const events = useResource('/api/events', eventsSchema);
  const ideas = useResource('/api/ideas', ideasSchema);
  const posts = useResource('/api/blog', postsSchema);
  const upcoming = events.data?.events.filter(event => !eventIsPast(event))
    .sort((a, b) => (a.plannedDate ?? '9999').localeCompare(b.plannedDate ?? '9999')).slice(0, 3);

  const hasContent = Boolean(upcoming?.length || ideas.data?.ideas.length || posts.data?.posts.length);
  const resources = [events, ideas, posts];
  const loading = resources.some(resource => resource.loading);
  const failed = resources.filter(resource => !resource.data && !resource.loading);

  return <div className="showcase-landing">
    <section className="landing-feature">
      <div className="landing-feature-copy">
        <div className="landing-location"><Icon name="pin" size={16} />GSO Berufskolleg, {language === 'de' ? 'Köln' : 'Cologne'}</div>
        <h1>Engineering<br /><span>Lab</span></h1>
        <p>{t.labDescription}</p>
        <div className="landing-feature-actions">
          <Link className="solid-action" to="/events"><Icon name="calendar" size={19} />{t.discover}</Link>
          <Link className="quiet-action" to="/ideas/new">{t.shareIdea}<Icon name="arrow-right" size={17} /></Link>
        </div>
      </div>
      <LabPosters language={language} />
    </section>
    {!hasContent && !loading && <nav className="lab-directory" aria-label={language === 'de' ? 'Im Lab' : 'Inside the Lab'}>
      {(['events', 'ideas', 'blog'] as const).map(section =>
        <Link key={section} to={`/${section}`}>
          <Icon name={section === 'events' ? 'calendar' : section === 'ideas' ? 'idea' : 'pencil'} size={26} />
          <span><strong>{t[section]}</strong>{t.directory[section]}</span>
          <Icon name="chevron-right" size={16} />
        </Link>
      )}
    </nav>}
    {upcoming?.length ? <section className="landing-collection">
      <div className="section-heading"><h2>{t.next}</h2><Link to="/events">{t.allEvents}<Icon name="arrow-right" /></Link></div>
      <ul className="event-timeline">{upcoming.map(event => <EventCard key={event.id} event={event} language={language} />)}</ul>
    </section> : null}
    {ideas.data?.ideas.length ? <section className="landing-collection">
      <div className="section-heading"><h2>{t.ideas}</h2><Link to="/ideas">{t.allIdeas}<Icon name="arrow-right" /></Link></div>
      <ul className="idea-grid">{ideas.data.ideas.slice(0, 3).map(idea => <IdeaCard key={idea.id} idea={idea} language={language} />)}</ul>
    </section> : null}
    {posts.data?.posts.length ? <section className="landing-collection">
      <div className="section-heading"><h2>{t.fromBlog}</h2><Link to="/blog">{t.allPosts}<Icon name="arrow-right" /></Link></div>
      <ul className="event-timeline">{posts.data.posts.slice(0, 2).map(post => <PostCard key={post.id} post={post} language={language} />)}</ul>
    </section> : null}
    {((!hasContent && loading) || failed.length > 0) && <LoadState language={language} loading={loading}
      retry={() => failed.forEach(resource => resource.retry())} />}
    <OnboardingInvitation language={language} />
  </div>;
}

function EventsIndex({ language }: { language: Language }) {
  const t = words[language];
  const data = useResource('/api/events', eventsSchema);
  const [query, setQuery] = useSearchParams();
  const past = query.get('view') === 'past';
  const visible = data.data?.events.filter(event => eventIsPast(event) === past).sort((a, b) => past ? (b.plannedDate ?? '').localeCompare(a.plannedDate ?? '') : (a.plannedDate ?? '9999').localeCompare(b.plannedDate ?? '9999'));
  return <div className="collection-page">
    <div className="collection-head">
      <div><h1>{t.events}</h1><p>{t.eventIntro}</p></div>
      <div className="segment-tabs" role="group" aria-label={t.events}>
        <button type="button" aria-pressed={!past} onClick={() => setQuery({})}>{t.upcoming}</button>
        <button type="button" aria-pressed={past} onClick={() => setQuery({ view: 'past' })}>{t.past}</button>
      </div>
    </div>
    {!data.data ? <LoadState language={language} {...data} /> : visible?.length ? (
      <ul className="event-timeline">{visible.map((event, index) =>
        <EventCard key={event.id} event={event} language={language} priority={index < 3} />
      )}</ul>
    ) : (
      <div className="collection-empty">
        <Icon name="calendar" size={28} />
        <h2>{past ? t.noPastEvents : t.noEvents}</h2>
        {!past && <>
          <p>{t.noEventsBody}</p>
          <Link className="solid-action" to="/ideas/new"><Icon name="plus" size={18} />{t.shareIdea}</Link>
        </>}
      </div>
    )}
  </div>;
}

function IdeasIndex({ language }: { language: Language }) {
  const t = words[language];
  const data = useResource('/api/ideas', ideasSchema);
  return <div className="collection-page"><div className="collection-head"><div><h1>{t.ideas}</h1><p>{t.ideaIntro}</p></div><Link className="solid-action" to="/ideas/new"><Icon name="plus" size={18} />{t.addIdea}</Link></div>{!data.data ? <LoadState language={language} {...data} /> : data.data.ideas.length ? <ul className="idea-grid">{data.data.ideas.map((idea, index) => <IdeaCard key={idea.id} idea={idea} language={language} priority={index < 3} />)}</ul> : <div className="collection-empty"><Icon name="idea" size={28} /><h2>{t.noIdeas}</h2><p>{t.noIdeasBody}</p></div>}</div>;
}

function BlogIndex({ language }: { language: Language }) {
  const t = words[language];
  const data = useResource('/api/blog', postsSchema);
  return <div className="collection-page"><div className="collection-head"><div><h1>{t.blog}</h1><p>{t.blogIntro}</p></div></div>{!data.data ? <LoadState language={language} {...data} /> : data.data.posts.length ? <ul className="event-timeline">{data.data.posts.map((post, index) => <PostCard key={post.id} post={post} language={language} priority={index < 3} />)}</ul> : <div className="collection-empty"><Icon name="pencil" size={28} /><h2>{t.noPosts}</h2><p>{t.noPostsBody}</p></div>}</div>;
}

function downloadCalendar(event: Event) {
  if (!event.plannedDate) return;
  const date = event.plannedDate.replaceAll('-', '');
  const calendarEnd = event.endTime ? event.endDate ?? event.plannedDate : new Date(Date.parse(`${event.endDate ?? event.plannedDate}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const endDate = calendarEnd.replaceAll('-', '');
  const calendarTime = (value: string) => value.replaceAll(':', '').slice(0, 6).padEnd(6, '0');
  const start = event.startTime ? `${date}T${calendarTime(event.startTime)}` : date;
  const end = event.endTime ? `${endDate}T${calendarTime(event.endTime)}` : endDate;
  const escape = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GSO Engineering Lab//Events//EN', 'BEGIN:VEVENT', `UID:event-${event.id}@gso-engineering-lab`, `SUMMARY:${escape(event.title)}`, `DESCRIPTION:${escape(event.description)}`, `LOCATION:${escape(event.generalLocation)}`, `DTSTART${event.startTime ? ';TZID=Europe/Berlin' : ';VALUE=DATE'}:${start}`, `DTEND${event.endTime ? ';TZID=Europe/Berlin' : ';VALUE=DATE'}:${end}`, 'END:VEVENT', 'END:VCALENDAR'];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `gso-event-${event.id}.ics`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function EventDetail({ language }: { language: Language }) {
  const t = words[language];
  const { id } = useParams();
  const resource = useResource(`/api/events/${encodeURIComponent(id ?? '')}`, eventDetailSchema);
  const event = resource.data?.event;
  const cover = activityCover(event ?? { title: '' });
  const coverTheme = useCoverTone(cover);
  useDetailTitle(event?.title);
  if (resource.status === 404) return <NotFound language={language} />;
  if (!event) return <div className="story-loading"><LoadState language={language} {...resource} /></div>;
  return <div className="story-page" data-tone={coverTheme.tone} data-custom-cover={cover.custom || undefined}><div className="story-ambient" style={{ backgroundImage: `url(${cover.src})` }} aria-hidden="true" /><div className="story-wrap"><Link className="story-back" to="/events"><Icon name="arrow-left" size={17} />{t.backEvents}</Link><div className="story-grid"><div className="story-aside"><CoverArtwork className="story-cover" cover={cover} title={event.title} onLoad={coverTheme.onLoad} /><div className="story-source"><span className="source-mark"><img src="/lab-mark.svg" width="24" height="26" alt="" /></span><div><small>{language === 'de' ? 'Präsentiert von' : 'Presented by'}</small><strong>GSO Engineering Lab</strong></div></div></div><div className="story-main"><div className="story-heading"><h1>{event.title}</h1>{event.status === 'CANCELLED' || event.status === 'COMPLETED' ? <span className="story-status">{event.status === 'CANCELLED' ? t.cancelled : t.completed}</span> : null}</div><div className="story-facts"><EventMoment event={event} language={language} /><EventPlace event={event} language={language} /></div><GoingButton event={event} language={language} /><div className="story-action-bar">{event.plannedDate && event.status !== 'CANCELLED' && <button type="button" onClick={() => downloadCalendar(event)}><Icon name="calendar" size={17} />{t.addCalendar}</button>}{event.placeType === 'OTHER' && event.generalLocation && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.generalLocation)}`} target="_blank" rel="noreferrer"><Icon name="pin" size={17} />{t.maps}</a>}</div><section className="story-body"><h2>{t.about}</h2><div className="story-prose">{event.description.split(/\n\s*\n/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>{event.materials && <><h3>{language === 'de' ? 'Materialien' : 'Materials'}</h3><p>{event.materials}</p></>}{event.ideaId && <Link className="related-link" to={`/ideas/${event.ideaId}`}><Icon name="idea" size={17} />{t.relatedIdea}<Icon name="arrow-right" size={17} /></Link>}</section></div></div><div className="story-end"><Link to="/events">{t.moreEvents}<Icon name="arrow-right" size={17} /></Link></div></div></div>;
}

function IdeaDetail({ language }: { language: Language }) {
  const t = words[language];
  const { id } = useParams();
  const resource = useResource(`/api/ideas/${encodeURIComponent(id ?? '')}`, ideaDetailSchema);
  const idea = resource.data?.idea;
  const cover = activityCover(idea ?? { title: 'Idea' });
  useDetailTitle(idea?.title);
  if (resource.status === 404) return <NotFound language={language} />;
  if (!idea) return <div className="story-loading"><LoadState language={language} {...resource} /></div>;
  return <div className="story-page idea-story" data-tone={cover.tone}><div className="story-ambient" style={{ backgroundImage: `url(${cover.src})` }} aria-hidden="true" /><div className="story-wrap"><Link className="story-back" to="/ideas"><Icon name="arrow-left" size={17} />{t.backIdeas}</Link><div className="story-grid"><div className="story-aside"><CoverArtwork className="story-cover" cover={cover} title={idea.title} /><div className="story-source"><span className="source-mark"><Icon name="idea" size={22} /></span><div><small>{t.published}</small><strong>{ideaDate(idea.createdAt, language)}</strong></div></div></div><div className="story-main"><div className="story-heading"><h1>{idea.title}</h1></div><VoteButton idea={idea} language={language} /><section className="story-body"><h2>{t.theIdea}</h2><div className="story-prose">{idea.description.split(/\n\s*\n/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div></section></div></div><div className="story-end"><Link to="/ideas">{t.moreIdeas}<Icon name="arrow-right" size={17} /></Link></div></div></div>;
}

function BlogDetail({ language }: { language: Language }) {
  const t = words[language];
  const { id } = useParams();
  const resource = useResource(`/api/blog/${encodeURIComponent(id ?? '')}`, postDetailSchema);
  const post = resource.data?.post;
  const cover = activityCover(post ?? { title: '' });
  const coverTheme = useCoverTone(cover);
  useDetailTitle(post?.title);
  if (resource.status === 404) return <NotFound language={language} />;
  if (!post) return <div className="story-loading"><LoadState language={language} {...resource} /></div>;
  return <div className="story-page blog-story" data-tone={coverTheme.tone} data-custom-cover={cover.custom || undefined}><div className="story-ambient" style={{ backgroundImage: `url(${cover.src})` }} aria-hidden="true" /><div className="story-wrap"><Link className="story-back" to="/blog"><Icon name="arrow-left" size={17} />{t.backBlog}</Link><div className="story-grid"><div className="story-aside"><CoverArtwork className="story-cover" cover={cover} title={post.title} onLoad={coverTheme.onLoad} /><div className="story-source"><span className="source-mark"><Icon name="pencil" size={22} /></span><div><small>{t.published}</small><strong>{ideaDate(post.createdAt, language)}</strong></div></div></div><div className="story-main"><div className="story-heading"><h1>{post.title}</h1></div><section className="story-body"><h2>{t.thePost}</h2><div className="story-prose">{postBlocks(post.description)}</div></section></div></div><div className="story-end"><Link to="/blog">{t.morePosts}<Icon name="arrow-right" size={17} /></Link></div></div></div>;
}

export function ShowcaseApp() {
  const [language, setLanguage] = useState<Language>(() => readStorage('local', 'lab-language') === 'en' ? 'en' : 'de');
  const [mobileMenu, setMobileMenu] = useState(false);
  const location = useLocation();
  const menuRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mobileMenu) navRef.current?.querySelector('a')?.focus();
  }, [mobileMenu]);
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(location.pathname);
  const [missingEntry] = useState(() => document.getElementById('root')?.hasAttribute('data-not-found') ? location.key : null);
  useEffect(() => {
    const title = pageTitle(location.pathname, language);
    if (title && missingEntry !== location.key) document.title = title;
  }, [location.pathname, location.key, language, missingEntry]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  function chooseLanguage(next: Language) {
    setLanguage(next);
    writeStorage('local', 'lab-language', next);
  }
  useEffect(() => { setMobileMenu(false); if (previousPath.current !== location.pathname) { mainRef.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); previousPath.current = location.pathname; } }, [location.pathname]);
  const t = words[language];
  const admin = location.pathname === '/admin' || location.pathname.startsWith('/admin/');
  const joinLink = !admin && !location.pathname.startsWith('/onboarding') && (
    <Link className="join-link" to="/onboarding" state={{ returnTo: location.pathname + location.search }}>
      {language === 'de' ? 'Umfrage' : 'Survey'}
    </Link>
  );
  return <div className="showcase-app" data-admin={admin || undefined}>
    <a className="skip-link" href="#main">{language === 'de' ? 'Zum Inhalt' : 'Skip to content'}</a>
    <header className="showcase-header" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setMobileMenu(false);
    }} onKeyDown={event => {
      if (event.key === 'Escape' && mobileMenu) {
        setMobileMenu(false);
        menuRef.current?.focus();
      }
    }}>
      <div className="showcase-header-inner">
        <Link className="showcase-brand" to="/" aria-label="GSO Engineering Lab" onClick={() => setMobileMenu(false)}>
          <img src="/lab-mark.svg" width="36" height="38" alt="" />GSO Lab
        </Link>
        <nav ref={navRef} id="site-nav" className={mobileMenu ? 'showcase-nav open' : 'showcase-nav'}
          onClick={() => setMobileMenu(false)} aria-label={language === 'de' ? 'Hauptnavigation' : 'Main navigation'}>
          <NavLink to="/"><Icon name="home" size={16} />{language === 'de' ? 'Start' : 'Home'}</NavLink>
          <NavLink to="/events"><Icon name="calendar" size={16} />{t.events}</NavLink>
          <NavLink to="/ideas"><Icon name="idea" size={17} />{t.ideas}</NavLink>
          <NavLink to="/blog"><Icon name="pencil" size={16} />{t.blog}</NavLink>
        </nav>
        <div className="showcase-tools">
          <div className="language-switch" role="group" aria-label={language === 'de' ? 'Sprache' : 'Language'}>
            <Icon name="season" size={18} />
            <button type="button" aria-pressed={language === 'de'} onClick={() => chooseLanguage('de')}>DE</button>
            <span aria-hidden="true">/</span>
            <button type="button" aria-pressed={language === 'en'} onClick={() => chooseLanguage('en')}>EN</button>
          </div>
          {joinLink}
          <button type="button" ref={menuRef} className="mobile-menu-button" aria-label={language === 'de' ? 'Menü' : 'Menu'}
            aria-expanded={mobileMenu} aria-controls="site-nav" onClick={() => setMobileMenu(!mobileMenu)}>
            <Icon name={mobileMenu ? 'close' : 'list'} size={22} />
          </button>
        </div>
      </div>
    </header>
    <main id="main" ref={mainRef} tabIndex={-1}>
      <Suspense fallback={<p className="showcase-load" role="status">{language === 'de' ? 'Lädt …' : 'Loading …'}</p>}>
        {missingEntry === location.key ? <NotFound language={language} /> : <Routes>
          <Route path="/" element={<Landing language={language} />} />
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="/events" element={<EventsIndex language={language} />} />
          <Route path="/events/:id" element={<EventDetail language={language} />} />
          <Route path="/ideas" element={<IdeasIndex language={language} />} />
          <Route path="/ideas/new" element={<NewIdea language={language} />} />
          <Route path="/ideas/:id" element={<IdeaDetail language={language} />} />
          <Route path="/blog" element={<BlogIndex language={language} />} />
          <Route path="/blog/:id" element={<BlogDetail language={language} />} />
          <Route path="/onboarding" element={<Onboarding language={language} />} />
          <Route path="/onboarding/manage/:version" element={<Onboarding language={language} />} />
          <Route path="/impressum" element={<Legal page="impressum" />} />
          <Route path="/datenschutz" element={<Legal page="datenschutz" />} />
          <Route path="/admin/*" element={<Admin language={language} />} />
          <Route path="*" element={<NotFound language={language} />} />
        </Routes>}
      </Suspense>
    </main>
    <footer className="showcase-footer">
      <div>
        <Link to="/" className="footer-brand">GSO <strong>Lab</strong></Link>
        <span>{t.tagline}</span>
      </div>
      <div className="footer-side">
        <nav aria-label={language === 'de' ? 'Footer-Navigation' : 'Footer navigation'}>
          <Link to="/events">{t.events}</Link>
          <Link to="/ideas">{t.ideas}</Link>
          <Link to="/blog">{t.blog}</Link>
          <Link to="/onboarding" state={{ returnTo: location.pathname + location.search }}>
            {language === 'de' ? 'Erzähl uns von deinen Interessen' : 'Tell us about your interests'}
          </Link>
        </nav>
        <nav aria-label={language === 'de' ? 'Rechtliches' : 'Legal'}>
          <Link to="/impressum">{language === 'de' ? 'Impressum' : 'Legal notice'}</Link>
          <Link to="/datenschutz">{language === 'de' ? 'Datenschutz' : 'Privacy'}</Link>
        </nav>
        <HostedBy language={language} />
      </div>
    </footer>
  </div>;
}
