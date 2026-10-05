import { useState } from 'react';
import { Link } from 'react-router-dom';
import { INVITATION_KEY, readStorage, writeStorage } from '../shared/safe-storage';

export function OnboardingInvitation({ language }: { language: 'de' | 'en' }) {
  const [hidden, setHidden] = useState(() => Boolean(readStorage('local', INVITATION_KEY)));
  if (hidden) return null;
  function dismiss() { writeStorage('local', INVITATION_KEY, 'dismissed'); setHidden(true); }
  const de = language === 'de';
  return <section className="onboarding-invitation" aria-labelledby="invite-title"><div><span className="onboarding-eyebrow">{de ? 'Gestalte das Lab mit' : 'Shape the Lab with us'}</span><h2 id="invite-title">{de ? 'Was möchtest du im Lab machen?' : 'What would you like to do at the Lab?'}</h2><p>{de ? 'Vier kurze Fragen: Themen, Motivation, Erfahrung und Format.' : 'Four short questions: topics, motivation, experience and format.'}<br />{de ? 'Kontakt ist freiwillig. Danach prüfst du deine Antworten.' : 'Contact is optional. Then you review your answers.'}</p><div className="onboarding-actions"><Link className="onboarding-primary" to="/onboarding" state={{ returnTo: '/' }}>{de ? 'Loslegen' : 'Get started'} <span aria-hidden="true">↗</span></Link><button type="button" className="onboarding-quiet" onClick={dismiss}>{de ? 'Erst die Website ansehen' : 'Browse the website first'}</button></div></div><button type="button" className="onboarding-close" aria-label={de ? 'Einladung schließen' : 'Close invitation'} onClick={dismiss}>×</button></section>;
}
