import type { Language } from '../../../api/src/modules/onboarding/contract';

export const labels = {
  de: {
    topics: 'Themen', motivation: 'Motivation', experience: 'Erfahrung', format: 'Format', contact: 'Kontakt', review: 'Prüfen',
    ai: 'AI', robotics: 'Robotik', web: 'Web & Apps', games: 'Games', electronics: 'Elektronik', security: 'Security', other: 'Andere Themen',
    basics: 'Die Grundlagen verstehen', build: 'Etwas Eigenes bauen', solve: 'Eine praktische Aufgabe lösen', people: 'Leute kennenlernen', career: 'Für Studium oder Beruf lernen',
    newcomer: 'Ich fange gerade an', tried: 'Ich habe schon etwas ausprobiert', project: 'Ich habe ein Projekt gemacht',
    workshop: 'Workshop mit Grundlagen', build_night: 'Gemeinsam bei einer Build Night bauen', talk: 'Talk oder Demo', browsing: 'Ich schaue mich erst einmal um',
    projectFormat: 'Ein längeres gemeinsames Projekt',
  },
  en: {
    topics: 'Topics', motivation: 'Motivation', experience: 'Experience', format: 'Format', contact: 'Contact', review: 'Review',
    ai: 'AI', robotics: 'Robotics', web: 'Web & Apps', games: 'Games', electronics: 'Electronics', security: 'Security', other: 'Other topics',
    basics: 'Understand the basics', build: 'Build something of my own', solve: 'Solve a practical problem', people: 'Meet people', career: 'Prepare for study or work',
    newcomer: 'I am just getting started', tried: 'I have tried a few things', project: 'I have made a project',
    workshop: 'A workshop with the basics', build_night: 'Build together at a build night', talk: 'A talk or demo', browsing: 'I am just exploring for now',
    projectFormat: 'A longer project together',
  },
} as const;
export function optionLabel(language: Language, value: string, question?: string) { const key = value === 'project' && question === 'format' ? 'projectFormat' : value; return labels[language][key as keyof typeof labels.de] ?? value; }
export const copy = {
  de: {
    welcome: 'Was möchtest du im Lab machen?', intro: 'Deine Wünsche helfen uns, die nächsten Workshops und Projekte zu planen. Deine Antworten sieht das Lab-Team. Name und Kontakt sind freiwillig.',
    scope: 'Vier kurze Fragen: Themen, Motivation, Erfahrung und Format.', scopeContact: 'Kontakt ist freiwillig. Danach prüfst du deine Antworten.',
    start: 'Starten oder fortsetzen', close: 'Zur Website', next: 'Weiter', back: 'Zurück', skip: 'Überspringen', edit: 'Ändern',
    topics: 'Was interessiert dich gerade?', motivation: 'Was reizt dich an diesen Themen?', motivationEmpty: 'Was möchtest du im Lab finden?', experience: 'Was hast du schon ausprobiert?', format: 'Wie möchtest du mitmachen?', contact: 'Dürfen wir dich zu Lab-Aktivitäten einladen?', review: 'Deine Wünsche fürs Lab',
    choose3: 'Wähle bis zu drei Themen. Du kannst diese Frage auch überspringen.', choose2: 'Wähle bis zu zwei. Oder erzähl es in deinen eigenen Worten.', formatsHelp: 'Bis zu zwei Formate. „Erst einmal umschauen“ steht für sich.', experienceHelp: 'Schulprojekte und kleine Experimente zählen auch. Weitere Angaben sind freiwillig.',
    other: 'Welche andere Richtung? (bis 80 Zeichen)', ownWords: 'In deinen Worten · freiwillig (bis 300 Zeichen)', wish: 'Was möchtest du ausprobieren? · freiwillig (bis 300 Zeichen)', example: 'Ein Projekt oder Experiment · freiwillig (bis 500 Zeichen)', url: 'HTTPS-Link · freiwillig (bis 500 Zeichen)',
    name: 'Name · freiwillig', channel: 'Kontaktweg', value: 'Adresse oder Discord-Name · freiwillig', permission: 'Das Lab-Team darf mich über diesen Kontakt zu passenden Lab-Aktivitäten einladen.',
    consentHint: 'Bestätige die Erlaubnis oder gehe ohne Kontakt weiter.', withoutContact: 'Ohne Kontakt weiter', contactHint: 'Keine automatische Nachricht. Du kannst das später ändern oder entfernen.',
    skipped: 'Übersprungen', noContact: 'Kein Kontakt für Einladungen', save: 'Antworten senden', sending: 'Antworten werden gesendet …', uncertain: 'Das Speichern ist noch nicht bestätigt.', retry: 'Sendung wiederholen',
    saved: 'Danke. Deine Wünsche sind gespeichert.', savedHint: 'Damit planen wir das Lab. Deine Antworten melden dich zu keinem Event an. Hier kannst du weiter stöbern.',
    editSaved: 'Antworten bearbeiten', delete: 'Antworten löschen', deleteFinal: 'Endgültig löschen', deleteHint: 'Deine Antworten und dein Kontakt werden dauerhaft gelöscht. Der private Link funktioniert danach nicht mehr.', cancel: 'Abbrechen', deleted: 'Deine Antworten wurden gelöscht.',
    privateLink: 'Privaten Link kopieren', linkHint: 'Wer diesen privaten Link hat, kann deine Antworten lesen, ändern und löschen. Bewahre ihn privat auf. Name oder Kontakt stellen den Zugriff nicht wieder her.', copied: 'Privater Link kopiert.', copyFallback: 'Kopiere diesen privaten Link:',
    storage: 'Der Entwurf bleibt bis zu 7 Tage in dieser Registerkarte. Schließen der Registerkarte löscht ihn.', memory: 'Dein Browser speichert den Entwurf nicht. Er bleibt nur hier im Speicher; Neuladen verliert ihn.', linkMemory: 'Nach dem Neuladen brauchst du den ursprünglichen privaten Link, wenn dieser Browser keinen passenden Zugriff gespeichert hat.',
    denied: 'Dieser Zugriff ist nicht mehr verfügbar.', deniedHint: 'Öffne deinen ursprünglichen privaten Link oder starte ausdrücklich neu. Nicht gesendete Antworten bleiben hier erhalten.', restart: 'Neu starten', conflict: 'Die Antworten wurden inzwischen geändert. Deine lokalen Angaben bleiben erhalten.', reread: 'Aktuelle Antworten ansehen', local: 'Meine lokalen Angaben weiter bearbeiten',
    reviewInvalid: 'Bitte prüfe die Angaben. Über „Ändern“ kannst du die betroffene Frage korrigieren.', allSkipped: 'Du hast alle vier Fragen übersprungen. Beantworte mindestens eine, um Wünsche zu senden.', returnTopics: 'Zu den Themen', error: 'Das hat noch nicht geklappt. Bitte versuche es erneut.', rate: 'Zu viele Versuche. Warte kurz vor dem nächsten Versuch.',
    invalid: 'Bitte wähle eine Antwort oder überspringe die Frage.', otherError: 'Gib deine andere Richtung an oder entferne die Auswahl.', urlError: 'Gib einen vollständigen HTTPS-Link ohne Zugangsdaten ein.', contactError: 'Prüfe den Kontakt und die Erlaubnis. Discord: höchstens 100 Zeichen.', fieldError: 'Bitte prüfe dieses Feld und seine Länge.', pendingHint: 'Du kannst zur Website gehen. Die Sendung läuft möglicherweise weiter; beim Zurückkehren bleibt diese Sendung bestehen.', loading: 'Lädt …', deleteUnknown: 'Das Löschen wurde noch nicht bestätigt. Erneutes Prüfen kann fehlenden Zugriff zeigen, bestätigt aber keine Löschung.',
  },
  en: {
    welcome: 'What would you like to do at the Lab?', intro: 'Your wishes help us plan the next workshops and projects. The Lab team can see your answers. Name and contact are optional.',
    scope: 'Four short questions: topics, motivation, experience and format.', scopeContact: 'Contact is optional. Then you review your answers.',
    start: 'Start or continue', close: 'Back to website', next: 'Continue', back: 'Back', skip: 'Skip', edit: 'Edit',
    topics: 'What interests you right now?', motivation: 'What draws you to these topics?', motivationEmpty: 'What would you like to find at the Lab?', experience: 'What have you tried so far?', format: 'How would you like to take part?', contact: 'May we invite you to Lab activities?', review: 'Your wishes for the Lab',
    choose3: 'Choose up to three topics. You can also skip this question.', choose2: 'Choose up to two. Or tell us in your own words.', formatsHelp: 'Up to two formats. “Just exploring” stands on its own.', experienceHelp: 'School projects and small experiments count too. Further details are optional.',
    other: 'Which other direction? (up to 80 characters)', ownWords: 'In your own words · optional (up to 300 characters)', wish: 'What would you like to try? · optional (up to 300 characters)', example: 'A project or experiment · optional (up to 500 characters)', url: 'HTTPS link · optional (up to 500 characters)',
    name: 'Name · optional', channel: 'Contact channel', value: 'Address or Discord name · optional', permission: 'The Lab team may use this contact to invite me to relevant Lab activities.',
    consentHint: 'Confirm permission or continue without a contact.', withoutContact: 'Continue without contact', contactHint: 'No automatic message. You can change or remove this later.',
    skipped: 'Skipped', noContact: 'No contact for invitations', save: 'Send answers', sending: 'Sending your answers …', uncertain: 'Saving has not been confirmed yet.', retry: 'Retry this submission',
    saved: 'Thank you. Your wishes are saved.', savedHint: 'This helps us plan the Lab. Your answers do not register you for an event. You can keep exploring here.',
    editSaved: 'Edit answers', delete: 'Delete answers', deleteFinal: 'Permanently delete', deleteHint: 'Your answers and contact will be permanently deleted. The private link will stop working.', cancel: 'Cancel', deleted: 'Your answers have been deleted.',
    privateLink: 'Copy private link', linkHint: 'Anyone with this private link can read, edit and delete your answers. Keep it private. Your name or contact cannot restore access.', copied: 'Private link copied.', copyFallback: 'Copy this private link:',
    storage: 'The draft stays in this tab for up to 7 days. Closing the tab removes it.', memory: 'Your browser cannot store the draft. It stays only in memory here; reloading loses it.', linkMemory: 'After reloading, you need the original private link if this browser has no matching access saved.',
    denied: 'This access is no longer available.', deniedHint: 'Open your original private link or explicitly start again. Unsent answers stay here.', restart: 'Start again', conflict: 'The answers have changed since you last read them. Your local changes are retained.', reread: 'Read current answers', local: 'Continue with my local changes',
    reviewInvalid: 'Check your answers. Use Edit to correct the question that needs attention.', allSkipped: 'You skipped all four questions. Answer at least one to send your wishes.', returnTopics: 'Back to topics', error: 'That has not worked yet. Please try again.', rate: 'Too many attempts. Wait a moment before trying again.',
    invalid: 'Choose an answer or skip the question.', otherError: 'Tell us the other direction or remove that choice.', urlError: 'Enter a complete HTTPS link without credentials.', contactError: 'Check the contact and permission. Discord: at most 100 characters.', fieldError: 'Check this field and its length.', pendingHint: 'You can return to the website. Sending may continue; this same submission stays when you return.', loading: 'Loading …', deleteUnknown: 'Deletion has not been confirmed. Checking again may show unavailable access, but does not confirm deletion.',
  },
} as const;
