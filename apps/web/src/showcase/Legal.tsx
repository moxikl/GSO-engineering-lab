import { Link } from 'react-router-dom';

const contact = 'matvii.k4@gso.schule.koeln';

export function Legal({ page }: { page: 'impressum' | 'datenschutz' }) {
  const isPrivacy = page === 'datenschutz';
  return <article className="legal-page" lang="de">
    <h1>{isPrivacy ? 'Datenschutzerklärung' : 'Impressum'}</h1>
    <section>
      <h2>{isPrivacy ? 'Verantwortlicher' : 'Anbieter nach § 18 Abs. 1 MStV'}</h2>
      <p>GSO Engineering Lab ist eine eigenständige Initiative von Schüler:innen in Köln.</p>
      <address>
        Matvii Kolomiiets<br />
        Im Bungarten 12<br />
        50321 Brühl<br />
        Deutschland<br />
        <a href={`mailto:${contact}`}>{contact}</a>
      </address>
    </section>
    {isPrivacy ? <PrivacyDetails /> : <p><Link to="/datenschutz">Datenschutzerklärung</Link></p>}
  </article>;
}

function PrivacyDetails() {
  return <>
    <section>
      <h2>Aufruf der Website und Cloudflare</h2>
      <p>
        Die Website läuft auf einem eigenen Server und ist über Cloudflare Tunnel erreichbar.
        Cloudflare, Inc. (USA) verarbeitet beim Aufruf technische Daten wie IP-Adresse, Zeitpunkt,
        aufgerufene URL und HTTP-Header. Der Dienst leitet Anfragen an den Server weiter und
        schützt die Website vor Angriffen. Für öffentliche Schreibzugriffe begrenzt der Server
        die Anzahl der Anfragen, unter anderem anhand der IP-Adresse.
      </p>
      <p>
        Die Verarbeitung dient der sicheren und zuverlässigen Bereitstellung der Website.
        Hierin liegt das berechtigte Interesse nach Art. 6 Abs. 1 lit. f DSGVO.
        Cloudflare und seine Unterauftragsverarbeiter können Daten außerhalb des EWR
        verarbeiten. Details zu möglichen Übermittlungen, zum Data Privacy Framework und zu
        Standardvertragsklauseln stehen im <a href="https://www.cloudflare.com/cloudflare-customer-dpa/">
          Data Processing Addendum von Cloudflare
        </a>.
      </p>
      <p>
        Die Webanwendung führt kein dauerhaftes Zugriffsprotokoll in ihrer Datenbank.
        Bei einer Ratenbegrenzung hält sie die Kennung und den Zähler im Arbeitsspeicher.
        Der Eintrag verfällt nach dem jeweiligen Zeitfenster und wird beim nächsten Aufruf
        der Begrenzung oder beim Neustart entfernt. Die Speicherdauer bei Cloudflare
        hängt von der jeweiligen Funktion ab.
      </p>
      <p>
        Bei Verbindungsfehlern können unterstützte Browser über Cloudflares Network Error
        Logging einen technischen Fehlerbericht an Cloudflare senden. Die Berichte dienen
        dazu, Störungen zu erkennen.
      </p>
    </section>
    <section>
      <h2>Ideen und Veranstaltungen</h2>
      <p>
        Wenn du eine Idee veröffentlichst, sind Titel, Beschreibung, Cover und Veröffentlichungsdatum
        öffentlich sichtbar. Bitte veröffentliche keine personenbezogenen Daten anderer Personen.
        Stimmen und Teilnahme-Markierungen werden über zufällige Kennungen dem Browser
        zugeordnet. Um Mehrfachstimmen zu verhindern, speichern wir mit jeder neuen Stimme
        einen für diese Idee berechneten, mit einem geheimen Schlüssel geschützten Hashwert
        aus IP-Adresse und Browserkennung (User-Agent). Die beiden Ausgangswerte werden
        nicht mit der Stimme gespeichert. Beim Zurücknehmen der Stimme entfällt der Hashwert. Andere Besuchende sehen die Anzahl der Stimmen und Markierungen.
      </p>
      <p>
        Die Website verwendet diese Angaben, um Ideen zu veröffentlichen, Unterstützung
        sichtbar zu machen und Veranstaltungen zu planen. Hierin liegt das berechtigte
        Interesse nach Art. 6 Abs. 1 lit. f DSGVO. Eine Stimme oder Teilnahme-Markierung
        kannst du mit demselben Browser zurücknehmen. Administrativ ausgeblendete Beiträge
        bleiben in der Datenbank. Das Ablaufdatum des Cookies löscht die dazugehörigen
        Stimmen und Markierungen in der Datenbank nicht. Bei Anfragen zu deinen Daten hilft dir die oben genannte
        Kontaktadresse.
      </p>
    </section>
    <section>
      <h2>Freiwillige Umfrage</h2>
      <p>
        Deine Antworten helfen bei der Planung von Workshops und Projekten. Freitext, ein
        Projektlink und dein Name sind freiwillig. Die Verarbeitung der Antworten dient
        der bedarfsgerechten Planung des Labs (Art. 6 Abs. 1 lit. f DSGVO).
        Wenn du einer Einladung zustimmst, speichert
        der Server auch die von dir angegebene E-Mail-Adresse oder deinen Discord-Namen sowie
        den Zeitpunkt der Zustimmung. Die Kontaktdaten werden für passende Einladungen verarbeitet
        (Art. 6 Abs. 1 lit. a DSGVO).
      </p>
      <p>
        Deine Antworten sind nur über den geschützten Verwaltungsbereich und mit deinem
        persönlichen Zugang abrufbar. Nach dem Absenden oder einer gespeicherten Änderung
        werden die Antworten und der Zugang nach 180 Tagen zur Löschung fällig. Im selben
        Browser oder mit deinem privaten Link kannst du Antworten ansehen, ändern oder
        löschen. Um die Zustimmung zu Einladungen
        zu widerrufen, entferne den Kontakt und speichere erneut oder schreibe an die
        Kontaktadresse. Der Widerruf wirkt für die Zukunft.
      </p>
      <p>
        Die Website zählt gestartete, übersprungene und abgeschlossene Schritte anhand einer
        zufälligen Kennung pro Versuch. Die Kennung wird zusammen mit dem Entwurf im Tab
        gespeichert. Im Statistikbereich werden keine Antworten oder Kontaktdaten angezeigt.
        Nach sieben Tagen werden die Einzelereignisse zu Tageswerten zusammengefasst.
      </p>
    </section>
    <section>
      <h2>Cookies und Browserspeicher</h2>
      <ul>
        <li><code>gso_idea_voter</code> und <code>gso_event_visitor</code> merken sich
          abgegebene Stimmen und Teilnahme-Markierungen für bis zu ein Jahr.</li>
        <li><code>gso_onboarding_v1</code> schützt den Zugang zur Umfrage. Ohne Absenden
          läuft er nach sieben Tagen ab, nach dem Speichern nach 180 Tagen.</li>
        <li>Der Entwurf bleibt bis zu sieben Tage in diesem Tab. Im lokalen Speicher
          merkt sich die Website die Sprachauswahl und ob das Umfrageangebot geschlossen
          oder die Umfrage abgeschlossen wurde.</li>
        <li>Bei der Anmeldung zum Verwaltungsbereich speichert ein Cookie die Sitzung
          für bis zu acht Stunden.</li>
      </ul>
      <p>
        Die Speicherung und der Zugriff für die jeweils ausdrücklich gewählte Funktion
        richten sich nach § 25 Abs. 2 Nr. 2 TDDDG, soweit sie dafür unbedingt erforderlich
        sind.
      </p>
    </section>
    <section>
      <h2>Kontakt und deine Rechte</h2>
      <p>
        Wenn du eine E-Mail schickst, werden die Adresse und der Inhalt verwendet, um deine
        Anfrage zu beantworten (Art. 6 Abs. 1 lit. f DSGVO). Die Daten werden gelöscht, sobald
        sie für die Bearbeitung nicht mehr benötigt werden und keine Aufbewahrungspflicht besteht.
      </p>
      <p>
        Du kannst Auskunft, Berichtigung, Löschung und Einschränkung verlangen. Soweit die
        gesetzlichen Voraussetzungen vorliegen, hast du außerdem Anspruch auf Datenübertragbarkeit
        und kannst einer Verarbeitung auf Grundlage berechtigter Interessen aus Gründen,
        die sich aus deiner besonderen Situation ergeben, widersprechen. Du kannst dich
        bei einer Aufsichtsbehörde beschweren, zum Beispiel bei der <a href="https://www.ldi.nrw.de/beschwerde">
          LDI Nordrhein-Westfalen
        </a>.
      </p>
    </section>
  </>;
}
