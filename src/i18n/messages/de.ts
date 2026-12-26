/**
 * German texts. This file defines which keys and placeholders exist; TypeScript
 * checks the other languages against it. Syntax: ICU.
 */
export default {
  errors: {
    notCidr: "{value} ist kein Adressbereich.",
    ssoDisabled:
      "Die Anmeldung über den Identity Provider ist nicht eingerichtet.",
    ssoRejected:
      "Der Identity Provider hat die Anmeldung nicht bestätigt. Versuche es noch einmal.",
    ssoExpired: "Die Anmeldung hat zu lange gedauert. Versuche es noch einmal.",
    emailUnverified:
      "Deine E-Mail-Adresse ist beim Identity Provider nicht bestätigt.",
    noAccount:
      "Für dich gibt es hier kein Konto. Bitte einen Admin, eins anzulegen.",
    personGone: "Diese Person gibt es nicht mehr.",
    configConflict:
      "Die config.yaml wurde inzwischen an anderer Stelle geändert. Lade die Seite neu und versuche es noch einmal.",
    policyRejectedFix:
      "Sie liegen in der Datenbank. Halte Headscale an und korrigiere sie auf dem Server:",
    signIn: "Melde dich an.",
    email: "Das ist keine E-Mail-Adresse.",
    tooManyTries: "Zu viele Versuche. Warte 10 Minuten.",
    badLogin: "Benutzername oder Passwort stimmt nicht.",
    badCurrentPassword: "Das bisherige Passwort stimmt nicht.",
    passwordOrEmail: "Das Konto braucht ein Passwort oder eine E-Mail-Adresse.",
    accountTaken: "Benutzername oder E-Mail-Adresse ist schon vergeben.",
    ownRole: "Deine eigene Rolle kannst du nicht ändern.",
    emailTaken: "Diese E-Mail-Adresse gehört schon zu einem anderen Konto.",
    ownAccount: "Dein eigenes Konto kannst du nicht entfernen.",
    noHeadscaleSso:
      "In Headscale ist noch kein Identity Provider eingerichtet.",
    ssoIncomplete: "Trage Adresse, Client-ID und Secret ein.",
    notUrl: "Das ist keine Webadresse.",
    nodeName: "Erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche.",
    tag: "Tags bestehen aus Buchstaben, Ziffern und Bindestrichen.",
    nameMissing: "Gib einen Namen an.",
    userName:
      "Der Name beginnt mit einem Buchstaben und enthält nur Buchstaben, Ziffern, Punkt, Binde- und Unterstrich.",
    cidr: "Das ist kein Adressbereich.",
    noAuthId:
      "Darin steckt kein Schlüssel. Füge den Link oder Befehl ein, den das Gerät anzeigt.",
    personOrTag: "Wähle eine Person oder mindestens einen Tag.",
    ownKey: "Diesen Schlüssel benutzt die Oberfläche selbst.",
    keyFromEnv:
      "Der Schlüssel kommt aus der Umgebungsvariable HEADSCALE_API_KEY. Ersetze ihn dort.",
    scopes: "Wähle mindestens ein Recht.",
    policyTooBig: "Die Regeln sind zu groß (höchstens 1 MB).",
    line: "Zeile {line, number}: {message}",
    policyConflict:
      "Die Regeln wurden inzwischen an anderer Stelle geändert. Lade die Seite neu.",
    cannotMove:
      "Dafür muss die Oberfläche die config.yaml lesen und Headscale neu starten können.",
    usernameShort: "Der Benutzername braucht mindestens 2 Zeichen.",
    usernameLong: "Der Benutzername darf höchstens 40 Zeichen haben.",
    passwordShort: "Das Passwort braucht mindestens 10 Zeichen.",
    passwordLong: "Das Passwort darf höchstens 200 Zeichen haben.",
    httpUrl: "Gib eine Adresse mit http:// oder https:// an.",
    alreadySetUp: "Es gibt schon ein Admin-Konto. Melde dich an.",
    badCode: "Der Einrichtungscode stimmt nicht.",
    noAutoKey:
      "Der API-Schlüssel ließ sich nicht automatisch erstellen. Trage einen von Hand ein.",
    unexpected: "Headscale antwortet unerwartet.",
    providerStatus:
      "Unter {url} kommt Fehler {status, number}. Prüfe die Adresse.",
    providerIssuer:
      "Der Anbieter nennt sich selbst {issuer}. Trage genau diese Adresse ein.",
    providerSilent: "Unter {issuer} antwortet niemand.",
    upgradeDatabase:
      "Headscale {version} baut beim ersten Start die Datenbank um. Danach geht es nicht mehr zurück zur alten Version. Sichere die Datenbank vorher, falls noch nicht geschehen.",
    upgradeIgnored:
      "{names} {n, plural, one {kennt} other {kennen}} Headscale nicht. Das hatte auch bisher keine Wirkung und fällt weg.",
    secretReplaced: "Ein Geheimnis wird ersetzt.",
    badRecord:
      "Headscale würde nicht mehr starten, weil ein eigener Name ungültig ist. Unter „Namen & DNS“ siehst du, welcher.",
    convertFirst:
      "Stell zuerst die config.yaml auf Headscale {version} um. Mit der alten Datei startet es nicht.",
    oldFailsToo:
      "Die alte config.yaml ist zurück, aber Headscale startet auch damit nicht: {reason}",
    policyRejected: "Headscale lehnt die gespeicherten Zugriffsregeln ab:",
    nowHttps:
      "Headscale spricht jetzt HTTPS, die Oberfläche sucht es aber unter {url}. Stell zuerst HEADSCALE_URL auf die Adresse mit https:// um, für die das Zertifikat gilt, und übernimm die Änderung danach noch einmal.",
    notBack:
      "Headscale war {seconds, number} Sekunden nach dem Neustart nicht unter {url} erreichbar.",
    recordsNoList: "In der Datei {file} steht keine Liste von Namen.",
    recordsUnreadable: "Die Datei {file} ist für die Oberfläche nicht lesbar.",
    recordsNotWritable:
      "Es ist keine beschreibbare Datei für eigene Namen eingerichtet.",
    recordsNotCreatable:
      "Neben der config.yaml lässt sich keine Datei anlegen ({path}).",
    restartFailed: "Der Neustart-Befehl ist fehlgeschlagen: {output}",
    noRestart: "Für den Neustart ist nichts eingerichtet.",
    dockerTimeout: "Docker antwortet nicht rechtzeitig.",
    dockerAccess:
      "Kein Zugriff auf {socketPath}. Der Benutzer der Oberfläche braucht Rechte auf den Docker-Socket.",
    dockerSocket: "Docker ist unter {socketPath} nicht erreichbar.",
    dockerContainer: "Docker kennt keinen Container namens {container}.",
    notConnected: "Headscale ist noch nicht verbunden.",
    noAnswer: "Headscale antwortet nicht unter {url}.",
    keyRejected:
      "Headscale lehnt den API-Schlüssel ab. Hinterlege unter Einstellungen, Zugang einen neuen.",
    status: "Headscale meldet Fehler {status, number}.",
    deviceOffline: "Das Gerät ist gerade nicht verbunden.",
    updateSlow:
      "Das Gerät hat noch nicht geantwortet. Das Update kann trotzdem laufen. Sieh in ein paar Minuten nach der Version.",
    updateRejectedWhy: "Das Gerät lehnt das Update ab: {reason}",
    updateRejected: "Das Gerät lehnt das Update ab.",
    needs30: "Das kann erst Headscale 0.30.",
    keyNeedsPerson:
      "Bis Version 0.27 braucht jeder Schlüssel eine Person. Lege zuerst eine an.",
    noPolicyCheck:
      "Diese Headscale-Version prüft Regeln erst beim Speichern. Ungültige lehnt sie dann ab.",
    upgradeRandomPort:
      'Zufällige WireGuard-Ports sind bisher eingeschaltet und stehen jetzt in den Zugriffsregeln. Trage dort "randomizeClientPort": true ein, wenn du sie behalten willst.',
    notAllowed: "Dafür hat dein Konto nicht die nötigen Rechte.",
    providerShared:
      "Über diesen Anbieter melden sich auch Konten dieser Oberfläche an. Ändern kann ihn deshalb nur ein Admin.",
    personTaken: "Diese Person gehört schon zum Konto {name}.",
    noEndSession:
      "Der Anbieter nennt keine Adresse zum Abmelden. Trage sie unter „Adressen von Hand“ ein oder schalte das Abmelden aus.",
    ssoDenied:
      "Headscale lässt dich nicht ins Netz, deshalb kommst du auch hier nicht hinein. Frag einen Admin.",
    dockerForbidden:
      "Der Docker-Proxy {address} lehnt das ab. Was er erlauben muss, steht im README unter „Docker Compose“.",
    dockerLabel:
      "{n, plural, =0 {Kein Container trägt} other {# Container tragen}} das Label {label}. Es muss genau einer sein.",
    noProcess:
      "Es läuft kein Headscale, das die Oberfläche sehen kann. Beide müssen im selben Pod laufen, mit shareProcessNamespace: true.",
    recordsPathByHand:
      "HEADSCALE_DNS_RECORDS_PATH ist gesetzt, in der config.yaml fehlt aber dns.extra_records_path. Trage dort den Pfad ein, unter dem Headscale dieselbe Datei sieht.",
    internal:
      "Das hat nicht geklappt. Der Fehler liegt an dieser Oberfläche, nicht an dir. Mehr dazu steht in ihrem Protokoll.",
    address:
      "Gib eine IP-Adresse oder einen Bereich an, zum Beispiel 192.168.178.0/24.",
    range: "Gib einen Bereich an, zum Beispiel 192.168.178.0/24.",
    headscaleSays: "Headscale meldet einen Fehler: {message}",
    nameTaken: "Dieser Name ist schon vergeben.",
    notSsh:
      "Das ist der Link eines neuen Geräts. Füge ihn unter „Geräte, Gerät hinzufügen“ ein.",
    sshGone:
      "Diese Anmeldung wartet nicht mehr. Melde dich noch einmal per SSH an und nimm den neuen Link.",
    topic: "Nur Buchstaben, Ziffern, - und _, höchstens 64 Zeichen.",
    mailTo: "Trage mindestens eine E-Mail-Adresse ein.",
    banBroken:
      "Das ist fest verboten: {ban}. Damit würde {from} aber {to} erreichen, wegen der Regel „{rule}“.",
    banOpen:
      "Ohne Regeln darf jeder auf alles zugreifen, auch auf das, was fest verboten ist.",
    badFactor: "Der Code stimmt nicht oder wurde schon benutzt.",
    backupNoConfig:
      "Ohne config.yaml ist nicht bekannt, wo Headscale seine Daten hat.",
    backupGone: "Diese Sicherung gibt es nicht mehr.",
    backupUnreadable:
      "Das ist keine Sicherung aus dieser Oberfläche, oder die Datei ist beschädigt. {reason}",
    backupKnown: "Diese Sicherung ist schon da.",
    backupPostgres:
      "Diese Sicherung enthält keine Datenbank, weil Headscale damals PostgreSQL benutzt hat. Sie lässt sich nur von Hand zurückspielen.",
    backupVersion:
      "Diese Sicherung stammt von Headscale {version}. Installiere erst wieder diese Version, dann lässt sie sich zurückspielen.",
    backupFailed: "Die Sicherung hat nicht geklappt. {reason}",
    databaseBusy:
      "Headscale schreibt gerade ohne Pause in seine Datenbank. Versuche es gleich noch einmal.",
    databaseHidden: "Die Datenbank {path} ist von hier aus nicht zu sehen.",
    databaseDamaged: "Die Datenbank von Headscale ist beschädigt. {reason}",
    fileMissing: "Headscale braucht {path}, aber die Datei ist nicht da.",
    fileForbidden:
      "Die Oberfläche darf {path} nicht öffnen. Gib ihrem Benutzer die nötigen Rechte.",
    folderMissing:
      "Im Container von Headscale gibt es den Ordner {path} nicht.",
    dockerNotWritten:
      "Docker hat {path} nicht geändert. Das passiert, wenn die Datei einzeln eingebunden ist. Binde stattdessen den ganzen Ordner ein.",
    upgradeSaved:
      "Headscale {version} baut beim ersten Start die Datenbank um. Damit du zur alten Version zurückkannst, wird vorher alles gesichert.",
    ipOutside: "Die Adresse muss in {range} liegen.",
    ipReserved: "Diese Adresse ist reserviert. Nimm eine andere.",
    ipTaken: "Diese Adresse hat schon {name}.",
    ipImpossible:
      "Das geht nur, wenn Headscale in Docker läuft und SQLite benutzt.",
    ipUndone:
      "Das hat nicht geklappt. Headscale läuft wieder mit der alten Adresse.",
    ipIgnored: "Headscale hat die neue Adresse nicht übernommen.",
    ipConflict:
      "Die Geräte haben sich inzwischen geändert. Lade die Seite neu und versuche es noch einmal.",
    configBroken:
      "Mit der jetzigen config.yaml würde Headscale nicht mehr starten: {reason}",
    configThere:
      "Unter diesem Pfad gibt es schon eine config.yaml. Lade die Seite neu.",
    firstStart:
      "Headscale ist damit nicht gestartet. Ändere deine Angaben und versuche es noch einmal. {reason}",
  },
  common: {
    cancel: "Abbrechen",
    close: "Schließen",
    save: "Speichern",
    change: "Ändern",
    remove: "Entfernen",
    add: "Hinzufügen",
    create: "Anlegen",
    rename: "Umbenennen",
    apply: "Übernehmen",
    discard: "Verwerfen",
    view: "Ansehen",
    allow: "Erlauben",
    done: "Fertig",
    back: "Zurück",
    search: "Suchen",
    select: "Auswählen",
    replace: "Ersetzen",
    stored: "Hinterlegt",
    fromFile: "Aus der Datei {path}",
    optional: "(optional)",
    name: "Name",
    tag: "Tag",
    username: "Benutzername",
    password: "Passwort",
    passwordHint: "Mindestens 10 Zeichen.",
    nobody: "Niemand",
    copyAddress: "Adresse kopieren",
    copyCommand: "Befehl kopieren",
    copyItem: "{name} kopieren",
    changeItem: "{name} ändern",
    editItem: "{name} bearbeiten",
    removeItem: "{name} entfernen",
    removeAsk: "{name} entfernen?",
    renameItem: "{name} umbenennen",
    devices: "{n, plural, one {# Gerät} other {# Geräte}}",
    noDevice: "Kein Gerät",
    ownerless: "Ohne Besitzer",
    justNow: "gerade eben",
    noneYet: "Noch keine.",
    nothingFor: "Nichts passt zu „{search}“",
    clearSearch: "Suche leeren",
    notSet: "Nicht festgelegt",
    unknown: "unbekannt",
    yes: "Ja",
    no: "Nein",
  },
  setup: {
    title: "Einrichten",
    step: "Schritt {step, number} von 2",
    accountTitle: "Lege dein Konto an",
    accountText: "Mit diesem Konto verwaltest du Headscale.",
    code: "Einrichtungscode",
    codeHelp:
      "Er steht im Protokoll dieser Oberfläche und in der Datei <code>{path}</code>.",
    createAccount: "Konto anlegen",
    connectTitle: "Verbinde Headscale",
    searching: "Suche nach Headscale",
    url: "Adresse von Headscale",
    found: "Headscale {version} gefunden.",
    keyHelp:
      "Erstelle ihn auf dem Server mit <code>headscale apikeys create --expiration 365d</code> (ab 0.30: <code>headscale api keys create -e 365d</code>).",
    keyAuto:
      "Den API-Schlüssel erstellt die Oberfläche selbst. <button>Eigenen eintragen</button>",
    configOk: "Die config.yaml lässt sich bearbeiten.",
    configReadonly:
      "Die config.yaml ist nur lesbar. Einstellungen kannst du ansehen, aber nicht ändern.",
    configMissing:
      "Unter {path} liegt keine config.yaml. DNS, Anmeldung und andere Einstellungen bleiben gesperrt.",
    restartOk: "Headscale lässt sich von hier neu starten.",
    restartMissing:
      "Neustarts sind nicht eingerichtet. Nach Änderungen startest du Headscale selbst neu.",
    connect: "Verbinden",
    beginTitle: "Richte Headscale ein",
    beginText:
      "Headscale hat noch keine config.yaml. Zwei Angaben genügen, den Rest schreibt die Oberfläche.",
    serverUrl: "Öffentliche Adresse",
    serverUrlHelp:
      "Darüber verbinden sich deine Geräte, also muss sie überall funktionieren, wo sie sind. Um HTTPS kümmert sich ein Reverse-Proxy davor oder später Headscale selbst.",
    baseDomain: "Namen der Geräte enden auf",
    baseDomainHelp: "Ein Gerät heißt dann zum Beispiel {name}.",
    begin: "Headscale einrichten",
    elsewhere: "Du hast Headscale schon? <button>Verbinden</button>",
    startNow: "Starte Headscale jetzt neu.",
    written:
      "Die config.yaml ist geschrieben, aber Headscale antwortet noch nicht. Sobald es das tut, geht es hier weiter.",
  },
  config: {
    changes: "{n, plural, one {# Änderung} other {# Änderungen}}",
    invalid: "Die Änderung ist ungültig.",
    moreErrors: "Und {n, plural, one {# weiterer} other {# weitere}} Fehler.",
    savedRestart: "Gespeichert. Starte Headscale jetzt neu, damit es gilt.",
    applied: "Übernommen. Headscale läuft mit den neuen Einstellungen.",
    previewTitle: "Das ändert sich in der config.yaml",
    previewManual:
      "Die Datei wird gespeichert. Neu starten musst du Headscale danach selbst.",
    previewUpgrade:
      "Headscale prüft die Datei und startet damit neu. Die bisherige bleibt im Verlauf.",
    previewText:
      "Headscale prüft die Datei und startet neu. Klappt das nicht, kommt der alte Stand von selbst zurück.",
    rolledBack: "Nicht übernommen, der alte Stand läuft wieder",
    down: "Headscale läuft gerade nicht",
    rolledBackText:
      "Headscale kam mit den neuen Einstellungen nicht hoch. Deine Änderungen sind hier noch da, du kannst sie anpassen.",
    keptText:
      "Die config.yaml ist umgestellt, aber Headscale startet noch nicht. Behebe den Fehler und starte es unter „System“ neu.",
    failedText:
      "Sieh im Protokoll von Headscale nach. Die vorige config.yaml ist wiederhergestellt.",
    understood: "Verstanden",
    removeSignIn: "Anmeldung entfernen",
    openChanges: "Offene Änderungen",
    restartHint:
      "Headscale startet dafür kurz neu. Deine Geräte bleiben verbunden.",
    restartManual: "Danach musst du Headscale selbst neu starten.",
    loading: "Lade Einstellungen",
    missing: "Die config.yaml fehlt",
    missingText:
      "Unter {path} liegt keine lesbare Datei. Binde den Ordner von Headscale ein oder setze HEADSCALE_CONFIG_PATH auf den richtigen Pfad.",
    broken: "Die config.yaml ist beschädigt",
    brokenText:
      "{problem} Korrigiere sie auf dem Server und lade die Seite neu.",
    readonly:
      "Die config.yaml ist schreibgeschützt. Du kannst alles ansehen, aber nichts ändern.",
    addTo: "{label} hinzufügen",
    noEntries: "Keine Einträge",
    mapName: "{label}: Name",
    mapValue: "{label}: Wert",
    value: "Wert",
    notApplied: "Noch nicht übernommen",
    rare: "Selten gebraucht",
    noProvider: "Keiner",
    otherProvider:
      "Die Angaben für {name} änderst du <link>in der config.yaml</link>.",
    upgradeView: "Umstellung ansehen",
    upgradeTitle: "Die config.yaml passt noch nicht zu Headscale {version}",
    upgradeText:
      "Headscale startet damit nicht, weil Einstellungen jetzt anders heißen oder weggefallen sind. Die Umstellung behält deine Werte und Kommentare.",
    upgradeReadonly:
      "Headscale startet damit nicht. Zum Umstellen braucht die Oberfläche Schreibrechte auf die Datei.",
    upgradeViewer:
      "Headscale startet damit nicht. Ein Admin kann sie hier umstellen.",
    upgradeFirst: "Vorher musst du noch etwas ändern:",
    editText: "Als Text bearbeiten",
    upgradeYes: "Ja, auf {version}",
    upgradeQuestion: "Hast du Headscale gerade aktualisiert?",
    upgradeQuestionText:
      "Neue Versionen starten oft erst wieder, wenn die config.yaml umgestellt ist.",
    moveUp: "{name} nach oben",
    moveDown: "{name} nach unten",
    progress: {
      check: "Die neuen Einstellungen werden geprüft.",
      restart: "Headscale startet neu.",
      wait: "Warte auf Headscale, höchstens noch {left, plural, one {# Sekunde} other {# Sekunden}}.",
      undo: "Damit läuft Headscale nicht, der alte Stand kommt zurück.",
      save: "Der jetzige Stand wird gesichert.",
    },
  },
  device: {
    online: "Online",
    offline: "Offline",
    lastOnline: "Zuletzt online {when}",
    neverOnline: "Noch nie online",
    shareHowTo:
      "Führe auf dem Gerät diesen Befehl aus und setze den Adressbereich deines Netzes ein. Danach kannst du ihn hier erlauben.",
    exitHowTo:
      "Führe auf dem Gerät diesen Befehl aus. Danach kannst du es hier erlauben.",
    updating: "{name} holt sich jetzt die neue Version.",
    since: "{state}, dabei seit {date}",
    pending: "Wartet auf Freigabe",
    pendingText: "Das Gerät kommt erst ins Netz, wenn du es zulässt.",
    reachable: "Erreichbar unter",
    owner: "Gehört",
    tagged: "Gekennzeichnet als",
    giveTag: "Tag geben",
    ownerless: "Niemandem",
    system: "System",
    update: "Aktualisieren",
    noRemoteUpdate:
      "Dieses Gerät nimmt noch keine Updates aus der Ferne an. Führe darauf einmal diesen Befehl aus. Danach aktualisiert es sich auch von selbst.",
    shareRoute: "{route} freigeben",
    shareRouteText: "Andere Geräte erreichen dieses Netz über dieses Gerät.",
    routeGone: "Erlaubt, aber das Gerät bietet das Netz gerade nicht an.",
    shareNetwork: "Ein Netz freigeben",
    notOffered: "Dieses Gerät bietet das nicht an. <howto></howto>",
    neverExpires: "Anmeldung läuft nie ab",
    expired: "Die Anmeldung ist abgelaufen. Melde das Gerät neu an.",
    expires: "Muss sich am {date} neu anmelden.",
    neverExpiresText: "Praktisch für Geräte ohne Bildschirm.",
    signOutAsk: "{name} abmelden?",
    signOutText:
      "Das Gerät verliert sofort den Zugang. Name und Adresse bleiben reserviert, bis es sich wieder anmeldet.",
    removeText:
      "Das Gerät verliert sofort den Zugang und verschwindet aus der Liste. Um es zurückzuholen, musst du es neu hinzufügen.",
    howTo: "So schaltest du es ein",
    access: "Wer darf zugreifen?",
    renameText:
      "Danach erreichst du das Gerät unter {name}. Der alte Name gilt nicht mehr.",
    nameRules: "Kleinbuchstaben, Ziffern und Bindestriche.",
    tagsOf: "Tags für {name}",
    tagsText:
      "Tags sagen, wofür ein Gerät da ist. Zugriffsregeln können sich darauf beziehen.",
    tagsWarning:
      "Mit einem Tag gehört das Gerät niemandem mehr persönlich, zum Beispiel weil es ein Server für alle ist. Regeln für eine Person gelten dann nicht mehr. Zurück geht das nur, indem du das Gerät neu anmeldest.",
    tagRequired: "Mindestens ein Tag muss bleiben.",
    id: "ID",
    hostname: "Name laut Gerät",
    joined: "Beigetreten",
    lastSeen: "Zuletzt online",
    now: "Jetzt",
    validUntil: "Anmeldung gültig bis",
    forever: "Unbegrenzt",
    joinedBy: "Beigetreten über",
    methods: {
      authKey: "Beitrittsschlüssel",
      cli: "Eintragen von Hand",
      oidc: "Identity Provider",
      unknown: "Unbekannt",
    },
    nodeKey: "Node-Key",
    machineKey: "Machine-Key",
    technical: "Technische Angaben",
    newAddress: "IP ändern",
    newAddressOf: "IP-Adresse von {name} ändern",
    newAddressText:
      "Headscale kann das nicht selbst. Deshalb wird es kurz angehalten und die Adresse direkt in seiner Datenbank geändert. Vorher wird alles gesichert.",
    newAddressEffects:
      "Offene Verbindungen zum Gerät brechen ab. Zugriffsregeln und eigene DNS-Namen ziehen mit um. Wer die alte Adresse sonst irgendwo eingetragen hat, muss sie dort selbst ändern.",
    newAddressRange: "Frei wählbar aus {range}",
    newAddressDone: "{name} hat jetzt die Adresse {address}",
    newAddressRules:
      "In den Zugriffsregeln steht noch die alte Adresse. Ändere sie dort selbst.",
    newAddressNames:
      "Unter den eigenen DNS-Namen steht noch die alte Adresse. Ändere sie dort selbst.",
  },
  devices: {
    headline:
      "{total, plural, =0 {Geräte} =1 {Dein Gerät ist {online, plural, =0 {offline} other {online}}} other {{state, select, all {Alle {total, number} Geräte sind online} other {{online, number} von {total, number} Geräten {online, plural, one {ist} other {sind}} online}}}}",
    add: "Gerät hinzufügen",
    filter: "Geräte filtern",
    filterPlaceholder: "Nach Name, Person, Adresse oder Tag filtern",
    empty: "Noch keine Geräte",
    addFirst: "Erstes Gerät hinzufügen",
    emptyText:
      "Füge deinen Computer, dein Telefon oder einen Server hinzu. Alle Geräte in deinem Netz erreichen sich danach direkt.",
    noMatch: "Kein Gerät passt zu „{search}“",
    showAll: "Alle zeigen",
    details: "Einzelheiten zu {name}",
    exitNode: "Exit-Node",
    signedOut: "Abgemeldet",
    updateBadge: "Update",
    neverOnline: "nie online",
    loading: "Lade Geräte",
    filterPerson: "Person",
    filterStatus: "Status",
    filterRoutes: "Freigaben",
    filterButton: "Filter",
    any: "Alle",
    noMatchFilter: "Kein Gerät passt zu diesem Filter",
    noVersion: "Version unbekannt",
    sort: "Sortieren",
    sortGroups: "Nach Person und Tag",
    sorts: {
      name: "Name",
      ip: "IP-Adresse",
      version: "Älteste Version zuerst",
      seen: "Zuletzt online",
    },
    statuses: {
      online: "Online",
      offline: "Offline",
      expired: "Abgemeldet",
      pending: "Wartet auf Freigabe",
      update: "Update verfügbar",
      blocked: "Gesperrt",
      unused: "Seit 90 Tagen nicht online",
    },
    routeKinds: {
      exit: "Exit-Node",
      subnet: "Gibt ein Netz frei",
      waiting: "Freigabe noch offen",
    },
    gone: "Dieses Gerät gibt es nicht mehr. Vielleicht hat es jemand entfernt.",
    noAddress: "Keine Adresse",
    good: {
      offline: "Alle Geräte sind online",
      expired: "Alle Geräte sind angemeldet",
      pending: "Kein Gerät wartet auf Freigabe",
      update: "Alle Geräte sind auf dem neuesten Stand",
      waiting: "Keine Freigabe ist offen",
      blocked: "Kein Gerät ist gesperrt",
      unused: "Alle Geräte waren in den letzten 90 Tagen online",
    },
    unused:
      "{n, plural, one {# Gerät war} other {# Geräte waren}} seit über 90 Tagen nicht online. <link>Ansehen und aufräumen</link>",
  },
  groups: {
    ownersToo: "Vergeben dürfen ihn auch: {names}.",
    ownersAdmins: "Vergeben nur Admins.",
    title: "Gruppen",
    text: "Fasse Personen zusammen, um sie in Regeln gemeinsam zu nennen.",
    add: "Gruppe anlegen",
    inUse: "{name} ist noch in Gebrauch",
    inUseText: "Entfernen geht erst, wenn du diese Stellen geändert hast.",
    inRules: "In den Regeln",
    inText: "Nur im Reiter Text zu ändern",
    asMember: "Gehört dazu",
    asOwner: "Darf diesen Tag vergeben",
    onDevices: "Geräte mit diesem Tag",
    onlyTag: "Hat nur diesen Tag und braucht erst einen anderen.",
    allDevices: "Alle {n, number} Geräte ansehen",
    devicesNeeded: "Noch ist nicht bekannt, ob Geräte diesen Tag tragen.",
    removeAsk: "Gruppe {name} entfernen?",
    removeText: "Die Personen selbst bleiben.",
    removed: "Gruppe entfernt.",
    tags: "Tags",
    tagsText:
      "Ein Tag sagt, wofür ein Gerät da ist. Geräte mit Tag gehören niemandem persönlich.",
    addTag: "Tag anlegen",
    removeTagAsk: "Tag {name} entfernen?",
    removeTagText: "Danach kann ihn kein Gerät mehr bekommen.",
    tagRemoved: "Tag entfernt.",
    hosts: "Benannte Adressen",
    hostsText:
      "Gib einer Adresse oder einem Netz einen Namen, damit Regeln lesbar bleiben.",
    addHost: "Adresse benennen",
    removeHostText: "Die Adresse selbst bleibt erreichbar.",
    hostRemoved: "Benannte Adresse entfernt.",
    auto: "Ohne Nachfrage freigeben",
    autoText:
      "Bietet ein Gerät ein Netz oder einen Exit-Node an, musst du das sonst einzeln erlauben.",
    addRoute: "Netz hinzufügen",
    exitNodes: "Exit-Nodes",
    removeAutoAsk: "{name} nicht mehr automatisch erlauben?",
    removeAutoText: "Bereits erlaubte Freigaben bleiben bestehen.",
    autoRemoved: "Automatische Freigabe entfernt.",
    groupName: "Gruppe {name}",
    members: "Wer gehört dazu?",
    groupPlaceholder: "familie",
    saved: "Gruppe gespeichert.",
    tagTitle: "Tag {name}",
    tagOwners: "Wer darf ihn neben Admins vergeben?",
    tagSaved: "Tag gespeichert.",
    hostSaved: "Adresse gespeichert.",
    autoSaved: "Automatische Freigabe gespeichert.",
    nameTaken: "Den Namen gibt es schon.",
    nameRules:
      "Beginnt mit einem Buchstaben, danach Buchstaben, Ziffern und Bindestriche.",
    hostPlaceholder: "heimnetz",
    hostAddress: "Adresse oder Bereich",
    autoExit: "Exit-Nodes automatisch erlauben",
    autoRoute: "Netz automatisch erlauben",
    network: "Netz",
    networkHelp: "Gilt auch für kleinere Netze innerhalb dieses Bereichs.",
    onDevicesOf: "Auf Geräten von",
    source: "Gruppe beim Identity Provider",
    sourceNone: "Keine",
    sourceHelp:
      "Wer sich hier darüber angemeldet hat, gehört genau dann dazu, wenn es dort so steht. Alle anderen trägst du selbst ein.",
    fromProvider: "Dazu kommen von dort: {names}.",
    nobodyThere: "Von dort kommt bisher niemand dazu.",
    follows: "Folgt „{name}“ beim Identity Provider.",
    decidedThere: "vom Identity Provider",
  },
  rules: {
    taggedPrefix: "Geräte mit Tag",
    groupPrefix: "Gruppe",
    change: "Regel ändern",
    allow: "Zugriff erlauben",
    changed: "Regel geändert.",
    allowed: "Zugriff erlaubt.",
    whoAsk: "Wer?",
    who: "Wer",
    more: "Weitere",
    whatAsk: "Darf worauf zugreifen?",
    addTarget: "Weiteres Ziel",
    removed: "Regel entfernt.",
    remove: "Regel entfernen",
    move: "Regel {n} verschieben",
    moved: "Reihenfolge geändert.",
    moveRole: "verschiebbar",
    moveHelp:
      "Mit der Leertaste nimmst du die Regel auf, mit den Pfeiltasten verschiebst du sie. Die Leertaste legt sie ab, Escape bricht ab.",
    moveStart: "Regel an Position {n} von {total} aufgenommen.",
    moveOver: "Position {n} von {total}.",
    moveEnd: "Regel an Position {n} von {total} abgelegt.",
    moveCancel: "Abgebrochen. Die Regel bleibt, wo sie war.",
    order:
      "Die Reihenfolge dient nur der Übersicht. Sie ändert nichts daran, was erlaubt ist.",
    separate:
      "Headscale führt zwei getrennte Listen, deshalb lässt sich eine Regel nur innerhalb ihrer eigenen verschieben.",
    chooseTarget: "Ziel auswählen",
    services: "Dienste",
    allServices: "Alle Dienste",
    ownPorts: "Eigene Ports",
    ports: "Ports",
    removeTarget: "Ziel entfernen",
    templates: {
      home: "Eigene Geräte und gemeinsame Server",
      homeText:
        "Jede Person erreicht ihre eigenen Geräte und alle Geräte mit Tag. Fremde Laptops und Telefone bleiben gesperrt. Exit-Nodes stehen allen offen.",
      strict: "Nur eigene Geräte",
      strictText:
        "Jede Person erreicht nur, was ihr selbst gehört. Alles andere gibst du danach einzeln frei.",
    },
    open: "Zurzeit dürfen sich alle Geräte gegenseitig erreichen. Sobald es eine Regel gibt, ist alles andere gesperrt.",
    closed: "Erlaubt ist nur, was hier steht. Alles andere ist gesperrt.",
    locked: "Zurzeit ist jeder Zugriff gesperrt, weil es keine Regel gibt.",
    orTemplate: "Oder fang mit einer Vorlage an",
    use: "Verwenden",
    active: "Die Regeln gelten ab sofort.",
    special: "Mit besonderen Angaben, die du im Text bearbeitest",
    sentence:
      "<src></src> {many, select, true {dürfen} other {darf}} auf <dst></dst> zugreifen",
    onlyProto: ", nur {proto}",
    proto: "Protokoll",
    protoAny: "Alle üblichen",
    protoNoPorts:
      "{proto} kennt keine Ports, deshalb gibt es keine Dienste zu wählen.",
    via: "Nur über Geräte mit diesem Tag",
    viaHelp:
      "Legt fest, welcher Exit-Node oder welches Gerät mit freigegebenem Netz benutzt wird. Ohne Auswahl sucht Tailscale selbst eines aus.",
    viaBad:
      "Das geht nur für das Internet und freigegebene Netze, nicht für „{target}“.",
    onlyVia: ", über {tags}",
    portsBad:
      "Gib Ports als Zahl oder Bereich an, zum Beispiel 8080 oder 9000-9010.",
  },
  policyText: {
    sampleComment: 'Personen stehen mit @ am Ende, zum Beispiel "mira@"',
    sampleGroup: "familie",
    text: "So liest Headscale deine Regeln: JSON mit Kommentaren. Hier kannst du auch einstellen, was die anderen Ansichten nicht zeigen.",
    label: "Zugriffsregeln",
    error: "Zeile {line, number}: {message}.",
    ok: "Headscale nimmt diese Regeln an.",
    saved: "Regeln gespeichert.",
    check: "Prüfen",
    undo: "Rückgängig",
    reviewTitle: "Regeln speichern?",
  },
  accounts: {
    ssoUseShared: "Denselben Anbieter wie Headscale benutzen",
    title: "Zugang",
    text: "Wer diese Oberfläche öffnen darf und was er darin darf.",
    passwordChanged: "Passwort geändert. Andere Geräte sind jetzt abgemeldet.",
    yourPassword: "Dein Passwort",
    noPassword:
      "Du meldest dich über den Identity Provider an. Mit einem Passwort kommst du auch herein, wenn der ausfällt.",
    signedInAs: "Du bist als {name} angemeldet.",
    setPassword: "Passwort setzen",
    changePassword: "Passwort ändern",
    currentPassword: "Bisheriges Passwort",
    newPassword: "Neues Passwort",
    accounts: "Konten",
    add: "Konto anlegen",
    you: "(du)",
    lastLogin: "zuletzt angemeldet {when}",
    neverLoggedIn: "noch nie angemeldet",
    removeAsk: "Konto {name} entfernen?",
    removeText:
      "Das Konto wird sofort abgemeldet. Geräte und Personen im Netz bleiben.",
    changeAccount: "Konto {name} ändern",
    role: "Rolle",
    keepPassword: "Leer lässt das bisherige gelten.",
    passwordHelp:
      "Mindestens 10 Zeichen. Kann leer bleiben, wenn sich das Konto nur über den Identity Provider anmeldet.",
    email: "E-Mail",
    emailHelp: "Nötig für die Anmeldung über den Identity Provider.",
    ssoText:
      "Konten mit hinterlegter E-Mail-Adresse melden sich hier ohne Passwort an.",
    ssoShared: "Benutzt denselben Anbieter wie Headscale.",
    ssoOwn: "Benutzt {issuer}.",
    ssoIncomplete:
      "Der Anbieter ist nicht vollständig eingerichtet. Anmelden geht zurzeit nur mit Passwort.",
    ssoRedirect:
      "Trage zuerst diese Weiterleitungsadresse bei deinem Anbieter ein.",
    enable: "Einschalten",
    ssoNone: "In Headscale ist noch keiner eingerichtet.",
    issuer: "Adresse des Anbieters",
    clientId: "Client-ID",
    clientSecret: "Client-Secret",
    keyRenewed: "Neuer API-Schlüssel ist aktiv, der alte ist gesperrt.",
    keyRenewedOldStays:
      "Neuer API-Schlüssel ist aktiv. Der alte ließ sich nicht sperren und bleibt bis zum Ablauf gültig.",
    connectionSaved: "Verbindung gespeichert.",
    connection: "Verbindung zu Headscale",
    keyFromEnv:
      "Der API-Schlüssel kommt aus der Umgebungsvariable HEADSCALE_API_KEY.",
    keyUntil: "Der API-Schlüssel gilt bis {date}.",
    renewKey: "Schlüssel erneuern",
    changeConnection: "Verbindung ändern",
    apiKey: "API-Schlüssel",
    apiKeyHelp: "Leer lässt die Oberfläche selbst einen erstellen.",
    isPerson: "gehört zu {name}",
    person: "Person im Netz",
    personHelp:
      "Ihre Geräte verwaltet das Konto selbst. Stimmt die E-Mail-Adresse überein, geschieht die Zuordnung von allein.",
    handOver: "Zum Besitzer machen",
    handOverAsk: "{name} zum Besitzer machen?",
    handOverText:
      "Du wirst dadurch Admin. Zurückgeben kann dir das nur der neue Besitzer.",
    gravatar: "Profilbilder von Gravatar",
    gravatarText:
      "Für alle, von denen der Identity Provider kein Bild liefert. Dein Browser fragt dafür gravatar.com und schickt eine Prüfsumme der E-Mail-Adresse mit.",
    ssoTextAuto:
      "Wer noch kein Konto hat, bekommt bei der ersten Anmeldung eins mit der Rolle {role}.",
    keepSecret:
      "Leer lässt das bisherige gelten. Mit file:/pfad liest die Oberfläche es aus einer Datei.",
    secretHelp: "Mit file:/pfad liest die Oberfläche es aus einer Datei.",
    autoCreate: "Konten automatisch anlegen",
    autoCreateShared: "Für alle, die Headscale ins Netz lässt.",
    autoCreateOwn: "Für alle, die sich bei diesem Anbieter anmelden können.",
    defaultRole: "Rolle für neue Konten",
    roleClaim: "Rolle vom Anbieter übernehmen (optional)",
    roleClaimHelp:
      "Name der Angabe, in der die Rolle steht: admin, network, it, auditor, viewer oder member. Eine Liste geht auch. Die Rolle wird bei jeder Anmeldung neu gesetzt.",
    signOutToo: "Auch beim Anbieter abmelden",
    signOutTooHelp:
      "Wer sich hier abmeldet, muss sich danach auch beim Anbieter neu anmelden.",
    scope: "Scopes (optional)",
    scopeHelp: "Mit Leerzeichen getrennt. openid muss dabei sein.",
    params: "Zusätzliche Parameter (optional)",
    paramsHelp:
      "Gehen an die Anmeldeseite des Anbieters, zum Beispiel prompt mit select_account.",
    endpoints: "Adressen von Hand (optional)",
    endpointsHelp:
      "Nur nötig, wenn der Anbieter sie nicht selbst richtig nennt.",
    endpoint: {
      authorization: "Anmeldung (authorization)",
      token: "Token",
      userinfo: "Angaben zur Person (userinfo)",
      jwks: "Schlüssel (JWKS)",
      endSession: "Abmeldung (end session)",
    },
    loading: "Lade Konten",
  },
  keys: {
    noOne: "niemanden",
    createdOn: "erstellt am {date}",
    days: "{n, plural, one {# Tag} other {# Tage}}",
    manyDevices: "Für mehrere Geräte",
    ephemeral: "Kurzlebige Geräte",
    scopes: {
      all: "alles",
      allRead: "alles ansehen",
      read: "{scope} ansehen",
      devices: "Geräte",
      routes: "Freigegebene Netze",
      attributes: "Geräteattribute",
      authKeys: "Beitrittsschlüssel",
      users: "Personen",
      policy: "Zugriffsregeln",
      settings: "Einstellungen",
      oauth: "OAuth-Clients",
    },
    may: "Darf: {scopes}",
    text: "Jeder Schlüssel ist nur beim Erstellen einmal vollständig zu sehen.",
    used: "Benutzt",
    expired: "Abgelaufen",
    revoked: "Gesperrt",
    join: "Beitrittsschlüssel",
    joinText:
      "Damit tritt ein Gerät ohne Rückfrage bei, zum Beispiel per Skript oder im Container.",
    create: "Schlüssel erstellen",
    none: "Kein gültiger Schlüssel.",
    reusable: "Mehrfach",
    once: "Einmal",
    forEphemeral: "für kurzlebige Geräte",
    forTags: "Für Geräte mit Tag {tags}",
    forPerson: "Für {name}",
    joinRevokeAsk: "Beitrittsschlüssel sperren?",
    joinRevokeText:
      "Damit kann kein neues Gerät mehr beitreten. Geräte im Netz bleiben.",
    onlyValid: "Nur gültige zeigen",
    showInvalid: "Auch {n, number} ungültige zeigen",
    joinOne: "Beitrittsschlüssel",
    copyNow: "Kopiere ihn jetzt. Danach ist er nicht mehr zu sehen.",
    one: "Schlüssel",
    oneDay: "Ein Tag",
    oneWeek: "Eine Woche",
    oneYear: "Ein Jahr",
    validFor: "Gültig für",
    createJoin: "Beitrittsschlüssel erstellen",
    createVerb: "Erstellen",
    joinOwner: "Wem gehören die Geräte?",
    joinNobody: "Niemandem, sie bekommen einen Tag",
    note: "Notiz (optional)",
    notePlaceholder: "Wofür ist er?",
    manyDevicesText: "Sonst gilt er nur einmal.",
    ephemeralText: "Sie verschwinden von selbst, wenn sie offline gehen.",
    api: "API-Schlüssel",
    apiText:
      "Für Programme, die Headscale vollständig verwalten sollen. Gib sie nicht weiter.",
    thisUi: "Diese Oberfläche",
    startsWith: "Beginnt mit {prefix}",
    validUntil: "Gilt bis {date}",
    neverExpires: "Läuft nie ab",
    lastUsed: "zuletzt benutzt {when}",
    apiRevokeAsk: "API-Schlüssel sperren?",
    apiRevokeText:
      "Programme mit diesem Schlüssel verlieren sofort den Zugriff.",
    createApi: "API-Schlüssel erstellen",
    createApiText: "Wer ihn hat, darf in Headscale alles.",
    apiOne: "API-Schlüssel",
    oauth: "OAuth-Clients",
    oauthText:
      "Für Programme, die nur bestimmte Rechte bekommen sollen, etwa Terraform oder ein Kubernetes-Operator.",
    createClient: "Client erstellen",
    noClient: "Kein Client.",
    oauthRemoveAsk: "OAuth-Client entfernen?",
    oauthRemoveText: "Das Programm verliert sofort den Zugriff.",
    createOauth: "OAuth-Client erstellen",
    oauthOne: "OAuth-Client",
    copySecret: "Kopiere das Secret jetzt. Danach ist es nicht mehr zu sehen.",
    scopesAsk: "Was darf er?",
    scopeLevel: "{scope}: Umfang",
    newDeviceTags: "Tags für neue Geräte",
    newDeviceTagsHelp:
      "Geräte, die dieser Client hinzufügt, bekommen einen dieser Tags.",
    revoke: "Sperren",
    allPeople: "Alle Personen",
    withTag: "Mit Tag",
    kind: "Art",
    allKinds: "Alle Arten",
    kinds: {
      once: "Einmal",
      reusable: "Mehrfach",
      ephemeral: "Kurzlebige Geräte",
    },
    custom: "Anderer Zeitraum",
    customDays: "Tage",
    customHelp: "In Tagen, von 1 bis {max, number}.",
    noMatch: "Kein Schlüssel passt zu dieser Auswahl.",
    loading: "Lade Schlüssel",
  },
  system: {
    restart: "Neu starten",
    restarted: "Headscale ist neu gestartet.",
    checking: "Prüfe Headscale",
    running: "Headscale {version} läuft",
    down: "{answered, select, true {Headscale meldet einen Fehler} other {Headscale antwortet nicht}}",
    health:
      "{url}, Datenbank {ok, select, true {in Ordnung} other {nicht erreichbar}}",
    reason: "Daran scheitert der Start",
    noControl:
      "Neustarts sind nicht eingerichtet. Setze HEADSCALE_CONTROL auf docker oder command, damit Änderungen von hier aus wirksam werden.",
    restartAsk: "Headscale neu starten?",
    restartText:
      "Das dauert wenige Sekunden. Verbundene Geräte erreichen sich weiter.",
    log: "Protokoll",
  },
  login: {
    title: "Anmelden",
    withProvider: "Mit Identity Provider anmelden",
    orPassword: "oder mit Passwort",
  },
  app: {
    copyFailed: "Kopieren ging nicht. Markiere den Text von Hand.",
    copied: "Kopiert",
    skip: "Zum Inhalt springen",
    mainNav: "Hauptnavigation",
    shortcut: "Strg K",
    accountOf: "Konto {username}",
    accountPassword: "Konto und Passwort",
    themeSystem: "Wie das Gerät",
    themeLight: "Hell",
    themeDark: "Dunkel",
    signOut: "Abmelden",
    toSystem: "Zum System",
    offline:
      "{answered, select, true {Headscale meldet einen Fehler} other {Keine Verbindung zu Headscale}}",
    restarted: "Ist neu gestartet",
    restartNeeded: "Headscale muss neu gestartet werden",
    restartNeededText:
      "Deine Änderungen sind gespeichert, gelten aber erst nach einem Neustart.",
    description: "Oberfläche für Headscale",
    disconnected: "Keine Verbindung zu dieser Oberfläche",
    signedOut: "Du bist nicht mehr angemeldet",
    openIssues:
      "{n, plural, one {# offene Entscheidung} other {# offene Entscheidungen}}",
    notFound: "Diese Seite gibt es nicht",
    notFoundText:
      "Vielleicht ist die Adresse falsch geschrieben oder der Link veraltet.",
    crashed: "Das hat nicht geklappt",
    crashedText:
      "Die Seite ließ sich nicht anzeigen. Versuche es noch einmal. Bleibt der Fehler, hilft ein Blick ins Protokoll der Oberfläche.",
    toHome: "Zur Startseite",
  },
  footer: {
    help: "Hilfe",
    report: "Problem melden",
  },
  nav: {
    devices: "Geräte",
    people: "Personen",
    access: "Zugriff",
    dns: "Namen & DNS",
    settings: "Einstellungen",
    more: "Mehr",
    oidc: "Anmeldung über Identity Provider",
    hints: {
      oidc: "OIDC, SSO, Authentik, Keycloak, Google",
      keys: "Beitrittsschlüssel, API-Schlüssel, Preauth Keys, OAuth",
      deviceSettings: "Ablauf, Taildrop, Updates, Bestätigung",
      server: "TLS, Let’s Encrypt, Zertifikat, Proxy",
      addresses: "Prefixes, IPv4, IPv6",
      system: "Version, Neustart, Datenbank, Protokoll",
      file: "YAML, Text",
      accounts: "Konten, Passwort, API-Verbindung",
      history: "Protokoll, Wiederherstellen, Audit",
      relays: "DERP, STUN",
      log: "Log, Fehler, Warnungen, Meldungen",
      notifications: "Handy, E-Mail, ntfy, Webhook, Push, Alarm",
      backup: "Datenbank, Schlüssel und Regeln sichern und zurückspielen",
    },
    keys: "Schlüssel",
    deviceSettings: "Geräteverhalten",
    server: "Server und HTTPS",
    relays: "Relays",
    addresses: "Adressbereiche",
    system: "System",
    file: "config.yaml bearbeiten",
    accounts: "Zugang zur Oberfläche",
    history: "Verlauf",
    dnsShort: "DNS",
    log: "Protokoll von Headscale",
    notifications: "Benachrichtigungen",
    backup: "Sicherung",
  },
  palette: {
    more: "Es passen noch mehr Geräte. Tippe weiter, um sie zu finden.",
    description: "Suche nach Geräten, Personen und Einstellungen",
    placeholder: "Gerät, Person oder Einstellung",
    pages: "Seiten",
  },
  dns: {
    description: "Wie deine Geräte sich gegenseitig und das Internet finden.",
    magic: "Geräte über ihren Namen erreichen",
    magicExample: "Statt {address} tippst du {name}.",
    magicText: "Statt einer Adresse tippst du den Namen des Geräts.",
    domain: "Alle Namen enden auf",
    domainPlaceholder: "heim.internal",
    resolvers: "Internetadressen auflösen mit",
    ownServers: "Eigene Server",
    ownServersText: "Zum Beispiel Pi-hole",
    servers: "DNS-Server",
    override:
      "Auch dann verwenden, wenn ein Gerät eigene DNS-Server eingestellt hat",
    nameSaved:
      "Gespeichert. Deine Geräte kennen den Namen in wenigen Sekunden.",
    names: "Eigene Namen",
    namesText:
      "Für alles, was selbst nicht im Netz angemeldet ist, oder als zweiter Name für ein Gerät.",
    addName: "Name hinzufügen",
    unnamed: "Ohne Namen",
    badNames30:
      "Mit den fehlerhaften Namen in der Liste startet Headscale nicht. Ändere oder entferne sie.",
    badNames29:
      "Die fehlerhaften Namen in der Liste kommen bei deinen Geräten nicht an. Ab Version 0.30 startet Headscale damit nicht mehr.",
    unknownFields:
      "In der Datei stehen Angaben, mit denen Headscale nicht startet: {fields}.",
    removeFields: "Angaben entfernen",
    readonlyFile:
      "Die Namen stehen in {path}. Die Datei ist für diese Oberfläche schreibgeschützt.",
    moveToFile:
      "Jede Änderung hier braucht einen Neustart von Headscale. <button>Namen in eine eigene Datei legen</button>, dann gelten sie sofort.",
    fileReady: "Übernimm die Änderung unten, danach gelten neue Namen sofort.",
    nameTaken: "Diesen Namen gibt es schon.",
    becomes: "Wird zu {name}.",
    namePlaceholder: "drucker",
    pointsTo: "Zeigt auf",
    anIp: "Eine IP-Adresse",
    ip: "IP-Adresse",
    split: "Einzelne Domains woanders nachfragen",
    splitText:
      "Zum Beispiel, damit Namen aus deiner Firma vom DNS-Server der Firma kommen.",
    addDomain: "Domain hinzufügen",
    via: "über {servers}",
    domainLabel: "Domain",
    domainHelp: "Gilt auch für alle Namen darunter.",
    companyPlaceholder: "firma.example",
    splitServers: "DNS-Server dafür",
    searchDomains: "Kurze Namen ergänzen",
    searchDomainsText:
      "Tippst du nur einen Namen ohne Punkt, probieren deine Geräte auch diese Endungen.",
    searchDomain: "Suchdomain",
    fast: "Schnell",
    blocksMalware: "Blockiert Schadseiten",
    blocksAds: "Blockiert Werbung",
  },
  addDevice: {
    stepWhat: "Was für ein Gerät ist es, und wem gehört es?",
    stepCommand:
      "Führe das auf dem neuen Gerät aus. Der Befehl gilt eine Stunde und nur einmal.",
    stepApp: "Verbinde das Gerät über die Tailscale-App.",
    kind: "Art des Geräts",
    computer: "Computer",
    phone: "Telefon",
    server: "Server",
    owner: "Wem gehört es?",
    firstPerson: "Es gibt noch keine Personen. Diese wird gleich angelegt.",
    firstPersonPlaceholder: "Benutzername, zum Beispiel mira",
    nobody: "Niemandem, es bekommt einen Tag",
    more: "Weitere Möglichkeiten",
    nameHelp: "Leer übernimmt den Namen, den das Gerät schon hat.",
    share: "Netz freigeben",
    shareHelp:
      "Andere Geräte erreichen dann über dieses Gerät zum Beispiel dein Heimnetz.",
    exitNode: "Als Exit-Node anbieten",
    exitNodeHelp: "Andere Geräte können darüber ins Internet gehen.",
    acceptRoutes: "Freigegebene Netze anderer Geräte nutzen",
    ssh: "SSH über das Netz erlauben",
    sshHelp:
      "Nur Linux und macOS. Wer sich anmelden darf, regelst du unter Zugriff.",
    ephemeral: "Kurzlebig",
    ephemeralHelp:
      "Verschwindet von selbst, wenn es offline geht. Gut für Container und CI.",
    waiting: "Gerät wartet schon",
    next: "Weiter",
    os: "Betriebssystem",
    install: "1. Tailscale installieren",
    copyInstall: "Installationsbefehl kopieren",
    download:
      "Lade es von <link>tailscale.com/download</link>. {os, select, windows {Öffne danach das Startmenü, tippe „PowerShell“ und wähle „Als Administrator ausführen“.} macos {Öffne es einmal. Drücke dann ⌘ und die Leertaste, tippe „Terminal“ und drücke Enter.} other {Öffne danach das Terminal.}}",
    forwarding: "2. Weiterleitung einschalten",
    copyForwarding: "Befehl zur Weiterleitung kopieren",
    connect: "{step, number}. Verbinden",
    copyConnect: "Verbindungsbefehl kopieren",
    waitingFor: "Warte auf das Gerät. Es erscheint hier von selbst.",
    arrived: "{name} ist im Netz.",
    showDevice: "Gerät ansehen",
    appInstall:
      "1. Tailscale aus dem <link>{os, select, ios {App Store} other {Play Store}}</link> laden",
    appServer: "2. Eigenen Server eintragen",
    appServerText:
      "{os, select, ios {Öffne die App, tippe oben rechts auf das Konto-Symbol und dann auf „Log in“. Im Menü oben rechts wählst du „Use custom coordination server“.} other {Öffne die App, tippe oben rechts auf das Menü und dann auf „Accounts“. Unter den drei Punkten wählst du „Use an alternate server“.}} Dort kommt diese Adresse hinein:",
    appSignIn: "3. Befehl kopieren",
    appSignInText:
      "Danach öffnet sich eine Seite mit einem Befehl. Kopiere ihn und füge ihn hier ein.",
    appCommand: "Befehl von der Seite",
    request: "Link oder Befehl, den das Gerät anzeigt",
    appSsoHelp:
      "Meldest du dich über einen Identity Provider an, bleibt das leer. Das Gerät erscheint dann von selbst.",
    choosePerson: "Person auswählen",
    stepWhatSelf: "Was für ein Gerät ist es?",
    waitingLong:
      "Noch nichts angekommen. Prüfe auf dem Gerät, ob der Befehl ohne Fehler durchgelaufen ist und ob es {url} erreicht.",
    noUrl:
      "Die öffentliche Adresse von Headscale ist gerade unbekannt. Ohne sie gibt es keinen vollständigen Befehl.",
    phoneKind: "Welches Telefon?",
  },
  attention: {
    wantsIn: "<name></name> möchte ins Netz",
    approve: "Zulassen",
    wantsShare:
      "<name></name> möchte {n, plural, one {das Netz} other {die Netze}} {routes} freigeben",
    wantsExit:
      "<name></name> möchte Exit-Node sein und Internetverkehr weiterleiten",
    expired: "Die Anmeldung von <name></name> ist abgelaufen",
    expires: "<name></name> muss sich {when} neu anmelden",
    extend: "Verlängern",
    extended: "{name} bleibt weitere 180 Tage angemeldet.",
    keyExpires: "Der API-Schlüssel dieser Oberfläche läuft {when} ab",
    renew: "Erneuern",
    label: "Braucht eine Entscheidung",
    hideHint: "Hinweis ausblenden",
    hide: "Ausblenden",
  },
  people: {
    textSso:
      "Wer sich über deinen Identity Provider anmeldet, erscheint hier von selbst.",
    text: "Jedes Gerät gehört einer Person. So lässt sich der Zugriff pro Person regeln.",
    add: "Person hinzufügen",
    loading: "Lade Personen",
    empty: "Noch keine Personen",
    emptyText:
      "Lege dich selbst als erste Person an, danach kannst du deine Geräte hinzufügen.",
    viaProvider: "über den Identity Provider",
    inGroups: "in {groups}",
    manual: "Von Hand angelegt",
    allOnline: "alle online",
    someOnline: "{online, number} online",
    ssoHint:
      "Mit einem Identity Provider melden sich alle selbst an, zum Beispiel über Authentik, Keycloak oder Google. <link>Anmeldung einrichten</link>",
    usernameHelp: "Kurz und eindeutig, zum Beispiel mira.",
    displayName: "Angezeigter Name (optional)",
    email: "E-Mail (optional)",
    rulesFollow: "Die Zugriffsregeln werden gleich mit angepasst.",
    rulesStay:
      "Achtung: Die Zugriffsregeln stehen in einer Datei und nennen noch den alten Namen. Passe sie dort an.",
    removeWith: "Mit {n, plural, one {# Gerät} other {# Geräten}} entfernen",
    removed: "{name} ist entfernt.",
    removeText:
      "{names} {n, plural, one {verliert} other {verlieren}} sofort den Zugang und {n, plural, one {muss} other {müssen}} neu hinzugefügt werden.",
    removeTextEmpty:
      "Die Person hat keine Geräte. Ihre Beitrittsschlüssel werden mit entfernt.",
    changeGroups: "Gruppen ändern",
    groupsOf: "Gruppen von {name}",
    newGroup: "Neue Gruppe, zum Beispiel familie",
    lastSeen: "zuletzt online {when}",
    unknownDevices: "Geräte unbekannt",
    removing: "Entferne Gerät {at, number} von {n, number}: {name}",
    removedPartly:
      "{done, number} von {n, number} Geräten {done, plural, one {ist} other {sind}} entfernt. {names} {failed, plural, one {ist} other {sind}} noch da: {reason}",
    removedOnlyDevices:
      "Die Geräte sind entfernt, die Person aber noch nicht: {reason}",
    addFirst: "Erste Person hinzufügen",
    emptySso:
      "Sobald sich jemand über deinen Identity Provider anmeldet, steht er hier. Du kannst Personen auch von Hand anlegen.",
  },
  access: {
    description: "Wer in deinem Netz was erreichen darf.",
    loading: "Lade Regeln",
    fixFirst: "Ändere das vor dem Update auf Headscale 0.30",
    fixFirstText:
      "Mit diesen Regeln startet 0.30 nicht, und dann lassen sie sich hier auch nicht mehr ändern.",
    rules: "Regeln",
    map: "Karte",
    groups: "Gruppen und Tags",
    ssh: "SSH",
    text: "Text",
    enable: "Bearbeiten einschalten",
    readonly: "Regeln lassen sich noch nicht bearbeiten",
    readonlyMove:
      "Headscale liest sie aus einer Datei. Damit du sie hier ändern kannst, müssen sie in die Datenbank.",
    readonlyManual:
      "Headscale liest sie aus einer Datei. Stell in der config.yaml policy.mode auf database, um sie hier zu ändern.",
    moveAsk: "Regeln in die Datenbank übernehmen?",
    moved: "Du kannst die Regeln jetzt hier bearbeiten.",
    moveFailed: "Die Umstellung hat nicht geklappt.",
    moveManual:
      "Starte Headscale neu und trage die Regeln danach im Reiter Text ein.",
    moveText:
      "Headscale startet dafür neu, und deine Regeln ziehen mit um. In den wenigen Sekunden bis dahin dürfen sich alle Geräte gegenseitig erreichen. Die alte Datei bleibt liegen, gilt aber nicht mehr.",
    effect: "Das ändert sich für deine Geräte",
    noEffect: "Für deine jetzigen Geräte ändert sich nichts",
    moreEffects:
      "und {n, plural, one {# weitere Änderung} other {# weitere Änderungen}}",
  },
  map: {
    emptyText: "Sobald Geräte im Netz sind, siehst du hier, wer wen erreicht.",
    device: "Gerät",
    chooseDevice: "Gerät auswählen",
    manage: "Gerät verwalten",
    hint: "Tippe auf ein Gerät, um zu sehen, was es erreicht und wer darauf zugreifen darf.",
    reaches: "Das erreicht {name}",
    nothing: "Nichts, solange keine Regel es erlaubt.",
    via: "über {names}",
    blocked: "Gesperrt: {names}{more, plural, =0 {} other { und # weitere}}",
    visitors: "Wer darf darauf zugreifen?",
    why: "Warum?",
    whyReach: "Warum erreicht {from} {to}?",
    whyVisitors: "Warum ist {name} erreichbar?",
    whyRules:
      "{n, plural, one {Diese Regel erlaubt} other {Diese Regeln erlauben}} es:",
    whyOpen:
      "Es gibt noch keine Regeln. Dann darf jedes Gerät auf alles zugreifen.",
    whyLimit: "Zugriff einschränken",
  },
  selector: {
    searchIp: "Suchen oder IP eingeben",
    empty: "Noch nichts vorhanden.",
    general: "Allgemein",
    tagged: "Geräte mit Tag",
    single: "Einzelne Geräte",
    address: "Adresse",
  },
  ssh: {
    anyUserRoot: "jeder Benutzer, auch root",
    anyUser: "jeder Benutzer außer root",
    text: "Mit Tailscale SSH meldest du dich ohne Passwort und ohne Schlüsseldateien an. Wer wohin darf, steht hier.",
    order: "Passen mehrere Regeln auf eine Anmeldung, gilt die oberste.",
    orderCheck: "Regeln mit Bestätigung im Browser haben dabei immer Vorrang.",
    allow: "SSH erlauben",
    sentence:
      "<src></src> {many, select, true {dürfen} other {darf}} sich auf <dst></dst> anmelden",
    as: "Als {users}{check, select, true {, mit erneuter Anmeldung im Browser} other {}}",
    enable:
      "SSH muss auf dem Zielgerät eingeschaltet sein. Das geht mit diesem Befehl:",
    change: "SSH-Regel ändern",
    changed: "SSH-Regel geändert.",
    allowed: "SSH erlaubt.",
    whereAsk: "Darf sich wo anmelden?",
    where: "Wo",
    asAsk: "Als welcher Benutzer?",
    anyUserOption: "Jeder Benutzer außer root",
    user: "Benutzer",
    userPlaceholder: "Bestimmter Benutzer, zum Beispiel deploy",
    check: "Vorher im Browser bestätigen",
    checkTagged:
      "Geht nicht, wenn sich Geräte mit Tag anmelden dürfen. Lege für sie eine eigene Regel an.",
    checkText:
      "Verlangt regelmäßig eine neue Anmeldung über deinen Identity Provider. Ohne einen solchen bestätigst du auf dem Server mit headscale auth approve.",
    removed: "SSH-Regel entfernt.",
    period: "Wie oft?",
    periodHelp: "Zum Beispiel 90m oder 36h. Mindestens 1m, höchstens 168h.",
    periodAlways: "bei jeder Verbindung",
    periodDays: "{n, plural, one {einmal am Tag} other {alle # Tage}}",
    periodHours: "{n, plural, one {jede Stunde} other {alle # Stunden}}",
    periodMinutes: "{n, plural, one {jede Minute} other {alle # Minuten}}",
    none: "Noch darf sich niemand per SSH anmelden.",
  },
  tags: {
    new: "Neuer Tag",
    newPlaceholder: "Neuer Tag, zum Beispiel server",
    none: "Es gibt noch keine Tags. Lege sie unter Zugriff in den Regeln an.",
    rules:
      "Ein Tag beginnt mit einem Buchstaben und besteht aus Buchstaben, Ziffern und Bindestrichen.",
  },
  file: {
    text: "Passwörter und Secrets sind verdeckt. Lass die Platzhalter stehen, dann bleiben sie unverändert.",
    unknown:
      "{names} {n, plural, one {kennt} other {kennen}} diese Oberfläche nicht. Vielleicht ein Tippfehler oder eine Einstellung aus einer anderen Version.{strict, select, true { Headscale 0.30 startet damit nicht.} other {}}",
    pending:
      "Du hast auf anderen Seiten Änderungen, die noch nicht übernommen sind. Übernimm oder verwirf sie zuerst.",
    viewChanges: "Änderungen ansehen",
  },
  history: {
    rolledBack: "Zurückgenommen, weil Headscale damit nicht startete",
    failed: "Fehlgeschlagen",
    saved: "Gespeichert, Neustart von Hand",
    versions: "Stände der config.yaml",
    actions: "Alle Aktionen",
    empty: "Noch keine Änderungen",
    emptyText:
      "Sobald du eine Einstellung änderst, liegt hier der vorige Stand zum Zurückholen.",
    by: "{when} von {name}",
    restore: "Stand davor wiederherstellen",
    restoreAsk: "Diesen Stand wiederherstellen?",
    restoreConfirm: "Wiederherstellen",
    restoredManual: "Wiederhergestellt. Starte Headscale jetzt neu.",
    restored: "Wiederhergestellt. Headscale läuft damit.",
    restoreFailed: "Der Stand ließ sich nicht wiederherstellen.",
    restoreText:
      "Die config.yaml bekommt den Inhalt von vor dieser Änderung. Auch alles, was du danach geändert hast, ist dann wieder weg. Headscale startet dafür neu.",
    loading: "Lade Verlauf",
    noActions: "Noch keine Aktionen",
    noActionsText: "Hier steht künftig, wer was geändert hat.",
    rules: "Zugriffsregeln",
    rulesEmptyText:
      "Sobald jemand eine Regel ändert, liegt hier der vorige Stand zum Zurückholen.",
    outside: "An anderer Stelle geändert, bemerkt am {when}",
    restoreRules:
      "Die Regeln bekommen den Inhalt von vor dieser Änderung. Was danach geändert wurde, ist dann wieder weg, bleibt aber hier im Verlauf.",
    restoredRules: "Früherer Stand zurückgeholt.",
    sameRules: "So stehen die Regeln gerade da.",
    search: "Aktionen durchsuchen",
    searchPlaceholder: "Name, Gerät oder Aktion",
    area: "Bereich",
    areas: {
      all: "Alle Bereiche",
      devices: "Geräte",
      people: "Personen",
      access: "Zugriff",
      settings: "Einstellungen",
      keys: "Schlüssel",
      accounts: "Anmeldung und Konten",
    },
    export: "Exportieren",
    csv: "Tabelle (CSV)",
    json: "Für Programme (JSON)",
    more: "Weitere laden",
    noMatch: "Keine Aktion passt dazu",
  },
  oidc: {
    text: "Alle melden sich mit ihrem vorhandenen Konto an und fügen ihre Geräte selbst hinzu.",
    enable: "Anmeldung einschalten",
    removing:
      "Nach dem Übernehmen kann sich niemand mehr darüber anmelden. Geräte im Netz bleiben, bis ihre Anmeldung abläuft.",
    toggleText:
      "Geräte im Netz bleiben angemeldet, wenn du das hier umschaltest.",
    which: "Welcher Anbieter?",
    provider: "Anbieter",
    redirect: "Weiterleitungsadresse",
    connection: "Verbindung",
    googleOpen: "Jedes Google-Konto könnte beitreten",
    googleOpenText:
      "Lege unten fest, welche Domains oder E-Mail-Adressen sich anmelden dürfen.",
    test: "Adresse testen",
    found: "Anbieter gefunden",
  },
  settings: {
    network: "Dein Netz",
    oidcOn: "An, über {issuer}",
    oidcOff: "Aus. Geräte fügst du von Hand hinzu.",
    noExpiry: "Geräte bleiben dauerhaft angemeldet",
    expiry: "Neue Geräte melden sich nach {expiry} neu an",
    keysText: "Für den Beitritt ohne Rückfrage und für andere Programme",
    serverText: "Adresse und Zertifikat",
    relayOwn: "Eigenes Relay ist an",
    relayOthers: "Nur fremde Relays",
    addressesText: "IPv4 und IPv6",
    systemText: "Datenbank, Protokoll und Neustart",
    fileErrors: "{n, plural, one {Ein Fehler} other {# Fehler}} in der Datei",
    fileText: "Alle Einstellungen als Text",
    accountsKey: "Konten und Passwörter. API-Schlüssel gilt bis {date}.",
    accountsText: "Konten, Passwörter und Verbindung zu Headscale",
    historyText: "Wer was geändert hat, und frühere Stände",
    oidcText: "Alle melden sich mit einem vorhandenen Konto an",
    relaysText: "Umwege für Geräte, die sich nicht direkt erreichen",
    oidcOnPlain: "An",
    logText: "Was Headscale zuletzt gemeldet hat",
    notificationsText:
      "Aufs Handy oder per E-Mail, wenn etwas wartet oder ausfällt",
    backupText: "Datenbank, Schlüssel und Regeln in einer Datei",
  },
  optionGroups: {
    certificates: "Zertifikate",
    connection: "Verbindung",
    who: "Wer darf sich anmelden?",
    security: "Sicherheit",
    address: "Adresse",
    https: "HTTPS",
    endpoints: "Weitere Zugänge",
    externalRelays: "Fremde Relays",
    ownRelay: "Eigenes Relay",
    joining: "Beitritt und Ablauf",
    features: "Funktionen auf den Geräten",
    failover: "Ausfallsicherheit",
    general: "Allgemein",
    log: "Protokoll",
    database: "Datenbank",
    tuning: "Feineinstellungen",
  },
  risks: {
    serverUrl:
      "Alle Geräte verbinden sich über diese Adresse. Änderst du sie, müssen sich die Geräte unter der neuen Adresse neu anmelden.",
    listen:
      "Lauscht Headscale danach woanders, erreicht es diese Oberfläche vielleicht nicht mehr. In dem Fall wird die Änderung automatisch zurückgenommen.",
    prefix:
      "Bestehende Geräte behalten ihre Adresse. Liegt sie außerhalb des neuen Bereichs, sind sie womöglich nicht mehr erreichbar.",
    policyMode:
      "Headscale nutzt danach die Regeln aus dem anderen Speicher. Zum Umstellen mit Übernahme deiner Regeln nimm den Knopf auf der Seite Zugriff.",
    databaseType:
      "Headscale startet danach mit einer anderen Datenbank. Geräte, Personen und Schlüssel ziehen nicht mit um.",
    sqlitePath:
      "Zeigt der Pfad auf eine neue Datei, startet Headscale leer: ohne Geräte, Personen und Schlüssel.",
    noiseKey:
      "Mit einem anderen Schlüssel erkennen deine Geräte den Server nicht wieder und müssen neu beitreten.",
  },
  options: {
    dns: {
      magic_dns: { label: "Geräte über ihren Namen erreichen" },
      base_domain: {
        label: "Alle Namen enden auf",
        placeholder: "heim.internal",
      },
      override_local_dns: {
        label:
          "Auch verwenden, wenn ein Gerät eigene DNS-Server eingestellt hat",
      },
      nameservers: {
        global: { label: "DNS-Server" },
        split: { label: "Einzelne Domains" },
      },
      search_domains: { label: "Suchdomains" },
      extra_records: { label: "Eigene Namen" },
      extra_records_path: { label: "Datei für eigene Namen" },
      certificates: {
        enabled: {
          label: "HTTPS-Zertifikate für Geräte",
          help: "Geräte holen sich mit tailscale cert ein eigenes Zertifikat. Dafür brauchst du eine öffentliche Domain und einen DNS-Anbieter für die Prüfung.",
        },
        zone: {
          label: "Öffentliche DNS-Zone",
          help: "Nur nötig, wenn deine Gerätedomain unterhalb der Zone liegt.",
        },
      },
      challenge: {
        provider: {
          label: "DNS-Anbieter",
          help: "Headscale legt dort für jedes Zertifikat kurz einen Prüfeintrag an.",
        },
        propagation_timeout: { label: "Wartezeit auf den Prüfeintrag" },
        resolvers: { label: "Server für die Prüfung" },
      },
    },
    oidc: {
      issuer: {
        label: "Adresse des Anbieters",
        help: "Die Issuer-URL aus deinem Anbieter.",
      },
      client_id: { label: "Client-ID" },
      client_secret: { label: "Client-Secret" },
      client_secret_path: {
        label: "Client-Secret aus Datei",
        help: "Statt das Secret einzutragen, kann Headscale es aus einer Datei lesen.",
      },
      allowed_domains: {
        label: "E-Mail-Domains",
        help: "Leer lässt jede Domain zu.",
      },
      allowed_emails: {
        label: "Einzelne E-Mail-Adressen",
        help: "Leer lässt jede Adresse zu.",
      },
      allowed_groups: {
        label: "Gruppen beim Anbieter",
        help: "Wer in mindestens einer dieser Gruppen ist, darf sich anmelden.",
      },
      require_verified_email: {
        label: "Nur bestätigte E-Mail-Adressen",
        help: "Ausschalten, wenn dein Anbieter keine Bestätigung mitschickt.",
      },
      pkce: {
        enabled: {
          label: "PKCE verwenden",
          help: "Schützt die Anmeldung zusätzlich. Empfohlen, sofern dein Anbieter es unterstützt.",
        },
        method: { label: "PKCE-Methode", values: { S256: "S256 (empfohlen)" } },
      },
      require_provider_at_startup: {
        label: "Ohne Anbieter nicht starten",
        help: "Ist der Anbieter beim Start nicht erreichbar, startet Headscale nicht. Ausgeschaltet startet es trotzdem, dann ohne diese Anmeldung.",
      },
      use_expiry_from_token: {
        label: "Ablauf vom Anbieter übernehmen",
        help: "Geräte müssen sich neu anmelden, sobald das Token abläuft. Das ist oft schon nach Minuten oder Stunden so.",
      },
      scope: {
        label: "Angefragte Angaben (Scopes)",
        help: "openid muss dabei sein.",
      },
      extra_params: { label: "Zusätzliche Parameter" },
      expiry: {
        label: "Anmeldung über den Anbieter gilt",
        help: "Danach muss sich das Gerät neu anmelden. 0 heißt: läuft nie ab.",
      },
    },
    server_url: {
      label: "Öffentliche Adresse",
      help: "Über diese Adresse verbinden sich deine Geräte.",
    },
    listen_addr: {
      label: "Lauscht auf",
      help: "Adresse und Port, auf dem Headscale Verbindungen annimmt.",
    },
    trusted_proxies: {
      label: "Vertrauenswürdige Proxys",
      help: "Adressbereiche von Reverse-Proxys. Nur deren Angaben zur echten Client-Adresse werden geglaubt.",
    },
    tls: {
      acme: {
        hostname: {
          label: "Domain für Let’s Encrypt",
          help: "Trage hier deine Domain ein, damit Headscale sich selbst ein Zertifikat holt. Hinter einem Reverse-Proxy bleibt das leer.",
        },
        email: { label: "E-Mail für Let’s Encrypt" },
        challenge_type: {
          label: "Prüfverfahren",
          values: {
            "HTTP-01": "HTTP-01 (Port 80)",
            "TLS-ALPN-01": "TLS-ALPN-01 (Port 443)",
            "DNS-01": "DNS-01 (ab 0.30)",
          },
        },
        http_listen_addr: { label: "Port für die HTTP-01-Prüfung" },
        url: { label: "ACME-Server" },
        cache_dir: { label: "Ablage für Zertifikate" },
      },
      cert_path: {
        label: "Eigenes Zertifikat",
        help: "Pfad zur PEM-Datei, wie Headscale ihn sieht.",
      },
      key_path: { label: "Schlüssel zum Zertifikat" },
    },
    metrics_listen_addr: {
      label: "Metriken und Debug",
      help: "Leer schaltet sie ab. Sollte nicht öffentlich erreichbar sein.",
    },
    grpc_listen_addr: { label: "gRPC für Fernsteuerung" },
    grpc_allow_insecure: { label: "gRPC ohne Verschlüsselung erlauben" },
    unix_socket: { label: "Unix-Socket" },
    unix_socket_permission: { label: "Rechte des Unix-Sockets" },
    api: {
      cors: {
        allowed_origins: {
          label: "Webseiten mit API-Zugriff",
          help: "Diese Oberfläche braucht hier keinen Eintrag.",
        },
      },
      rate_limit: {
        requests: {
          label: "API-Anfragen je Zeitfenster",
          help: "0 hebt die Grenze auf. Gilt auch für diese Oberfläche.",
        },
        window: { label: "Zeitfenster dafür" },
      },
    },
    prefixes: {
      v4: {
        label: "IPv4-Bereich",
        help: "Muss innerhalb von 100.64.0.0/10 liegen.",
      },
      v6: {
        label: "IPv6-Bereich",
        help: "Muss innerhalb von fd7a:115c:a1e0::/48 liegen.",
      },
      allocation: {
        label: "Neue Adressen vergeben",
        values: { sequential: "Der Reihe nach", random: "Zufällig" },
      },
    },
    derp: {
      urls: {
        label: "Relay-Listen aus dem Internet",
        help: "Voreingestellt sind die Relays von Tailscale.",
      },
      paths: {
        label: "Eigene Relay-Listen",
        help: "Pfade zu Dateien, wie Headscale sie sieht.",
      },
      auto_update_enabled: { label: "Listen regelmäßig neu laden" },
      refresh_interval: {
        label: "Neu laden alle",
        help: "0 schaltet das Neuladen ab 0.30 aus.",
      },
      server: {
        enabled: {
          label: "Eigenes Relay in Headscale",
          help: "Braucht HTTPS in der öffentlichen Adresse und einen offenen UDP-Port.",
        },
        region_name: { label: "Name", placeholder: "Mein Relay" },
        region_code: { label: "Kurzname", placeholder: "heim" },
        region_id: {
          label: "Nummer",
          help: "900 bis 999 sind für eigene Relays reserviert.",
        },
        stun_listen_addr: {
          label: "STUN-Port",
          help: "Hilft Geräten hinter Routern, sich direkt zu finden.",
        },
        ipv4: { label: "Öffentliche IPv4-Adresse" },
        ipv6: { label: "Öffentliche IPv6-Adresse" },
        verify_clients: { label: "Nur für eigene Geräte" },
        private_key_path: {
          label: "Schlüsseldatei",
          help: "Wird angelegt, wenn sie fehlt.",
        },
        add_region_to_map: {
          label: "Automatisch in die Relay-Liste aufnehmen",
        },
      },
    },
    node: {
      device_approval: {
        label: "Neue Geräte müssen bestätigt werden",
        help: "Ein neues Gerät kommt erst ins Netz, wenn du es hier freigibst.",
      },
      expiry: {
        label: "Neu anmelden nach",
        help: "Gilt für neue Geräte von Personen. 0 heißt: nie. Tailscale selbst nutzt 180 Tage.",
      },
      ephemeral: {
        inactivity_timeout: {
          label: "Kurzlebige Geräte entfernen nach",
          help: "Betrifft Geräte, die mit einem kurzlebigen Schlüssel beigetreten sind und offline gehen.",
        },
      },
      routes: {
        ha: {
          probe_interval: {
            label: "Ausfall von Routen prüfen alle",
            help: "Geben mehrere Geräte dasselbe Netz frei, springt bei einem Ausfall ein anderes ein. 0 schaltet die Prüfung ab.",
          },
          probe_timeout: { label: "Als ausgefallen werten nach" },
        },
      },
    },
    taildrop: {
      enabled: {
        label: "Dateien zwischen Geräten senden",
        help: "Erlaubt Taildrop.",
      },
    },
    auto_update: {
      enabled: {
        label: "Tailscale automatisch aktualisieren",
        help: "Gilt für Geräte, die selbst noch nichts festgelegt haben.",
      },
      check_client_versions: {
        label: "Nach neuen Tailscale-Versionen sehen",
        help: "Damit zeigt die Geräteliste, wo ein Update fehlt.",
      },
    },
    logtail: {
      enabled: {
        label: "Protokolle an Tailscale senden",
        help: "Die Protokolle gehen an die Firma Tailscale, nicht an dich.",
      },
    },
    check_updates: { label: "Nach neuen Headscale-Versionen sehen" },
    policy: {
      mode: {
        label: "Zugriffsregeln speichern in",
        help: "In der Datenbank lassen sie sich hier bearbeiten.",
        values: { database: "Datenbank", file: "Datei" },
      },
      path: { label: "Datei mit Zugriffsregeln" },
    },
    log: {
      level: {
        label: "Protokollstufe",
        values: {
          error: "Nur Fehler",
          warn: "Fehler und Warnungen",
          info: "Normal",
          debug: "Ausführlich",
          trace: "Alles",
        },
      },
      format: { label: "Format", values: { text: "Text", json: "JSON" } },
    },
    database: {
      type: {
        label: "Datenbank",
        help: "Vorhandene Daten ziehen beim Wechsel nicht mit um.",
        values: { sqlite: "SQLite (empfohlen)", postgres: "PostgreSQL" },
      },
      sqlite: {
        path: { label: "SQLite-Datei" },
        write_ahead_log: { label: "SQLite im WAL-Modus" },
        wal_autocheckpoint: { label: "WAL-Checkpoint nach Seiten" },
      },
      postgres: {
        host: { label: "PostgreSQL-Host" },
        port: { label: "PostgreSQL-Port" },
        name: { label: "PostgreSQL-Datenbank" },
        user: { label: "PostgreSQL-Benutzer" },
        pass: { label: "PostgreSQL-Passwort" },
        ssl: {
          label: "PostgreSQL-TLS",
          help: "true, false oder ein sslmode wie verify-full.",
        },
        max_open_conns: { label: "Offene PostgreSQL-Verbindungen" },
        max_idle_conns: { label: "Wartende PostgreSQL-Verbindungen" },
        conn_max_idle_time_secs: {
          label: "Verbindung schließen nach Sekunden",
        },
      },
      debug: { label: "Datenbankabfragen protokollieren" },
      gorm: {
        slow_threshold: { label: "Langsame Abfrage ab (Millisekunden)" },
        parameterized_queries: { label: "Werte in Abfragen ausblenden" },
        skip_err_record_not_found: {
          label: "Leere Treffer nicht als Fehler melden",
        },
        prepare_stmt: { label: "Vorbereitete Abfragen" },
      },
    },
    noise: { private_key_path: { label: "Schlüsseldatei des Servers" } },
    credentials: {
      revoked_retention: { label: "Widerrufene Schlüssel aufbewahren" },
    },
    tailsql: {
      enabled: {
        label: "TailSQL",
        help: "Nur-Lese-Zugriff auf die Datenbank als eigenes Gerät im Netz. Braucht SQLite und passende Zugriffsregeln.",
      },
      state_dir: { label: "Ablage für TailSQL" },
    },
    tuning: {
      batch_change_delay: { label: "Änderungen sammeln für" },
      batcher_workers: {
        label: "Parallele Arbeiter",
        help: "0 richtet sich nach der Zahl der CPU-Kerne.",
      },
      node_mapsession_buffered_chan_size: { label: "Puffer je Gerät" },
      register_cache_expiration: { label: "Beitritt offen halten für" },
      register_cache_max_entries: { label: "Gleichzeitig offene Beitritte" },
      node_store_batch_size: { label: "Geräteänderungen je Schritt" },
      node_store_batch_timeout: { label: "Höchstens warten" },
      register_cache_cleanup: { label: "Aufräumen wartender Anmeldungen" },
    },
    randomize_client_port: {
      label: "Zufälliger Port für WireGuard",
      help: "Hilft bei manchen Firewalls, die mit dem festen Port 41641 Probleme haben.",
    },
  },
  sections: {
    server: {
      title: "Server und HTTPS",
      text: "Unter welcher Adresse Headscale erreichbar ist und wie Verbindungen geschützt werden.",
    },
    addresses: {
      title: "Adressbereiche",
      text: "Aus welchen Bereichen neue Geräte ihre Adressen bekommen.",
    },
    relays: {
      title: "Relays",
      text: "Relays (DERP) leiten Daten weiter, wenn sich zwei Geräte nicht direkt erreichen.",
    },
    devices: {
      title: "Geräteverhalten",
      text: "Was für alle Geräte gilt, sobald sie im Netz sind.",
    },
    system: {
      title: "System",
      text: "Datenbank, Protokoll und technische Feineinstellungen von Headscale.",
    },
  },
  identity: {
    other: {
      title: "Anderer",
      client:
        "Lege beim Anbieter einen vertraulichen OpenID-Connect-Client für eine Webanwendung an.",
      redirect: "Trage dort die Weiterleitungsadresse von unten ein.",
    },
    authentik: {
      client:
        "Lege unter Anwendungen einen Provider vom Typ OAuth2/OpenID an, Client-Typ vertraulich.",
      redirect:
        "Trage die Weiterleitungsadresse von unten ein und wähle einen Signaturschlüssel.",
      issuer:
        "Verbinde den Provider mit einer Anwendung. Die Adresse steht dort als OpenID Configuration Issuer.",
    },
    keycloak: {
      client:
        "Lege im Realm einen Client mit OpenID Connect an und schalte Client Authentication ein.",
      redirect:
        "Trage die Weiterleitungsadresse von unten unter Valid redirect URIs ein.",
      secret: "Das Secret steht danach unter Credentials.",
    },
    google: {
      client:
        "Lege in der Google Cloud Console unter APIs und Dienste neue Anmeldedaten an, Typ OAuth-Client-ID, Webanwendung.",
      redirect:
        "Trage die Weiterleitungsadresse von unten als autorisierte Weiterleitungs-URI ein.",
    },
    microsoft: {
      client:
        "Lege in Entra ID eine App-Registrierung an, Plattform Web, mit der Weiterleitungsadresse von unten.",
      secret:
        "Erstelle unter Zertifikate und Geheimnisse ein Secret. Kopiere den Wert, nicht die ID.",
      tenant: "Ersetze TENANT-ID durch die Verzeichnis-ID.",
    },
    authelia: {
      client:
        "Ergänze in der Authelia-Konfiguration unter identity_providers.oidc.clients einen vertraulichen Client.",
      redirect:
        "Trage die Weiterleitungsadresse von unten unter redirect_uris ein.",
    },
    pocketId: {
      client:
        "Lege unter OIDC-Clients einen neuen Client an und trage die Weiterleitungsadresse von unten als Callback-URL ein.",
      secret: "Client-ID und Secret zeigt Pocket ID direkt danach an.",
    },
  },
  dnsProvider: {
    rfc2136: "Eigener DNS-Server (RFC 2136)",
    apiToken: "API-Token",
    cloudflareHelp:
      "Braucht für deine Zone die Rechte Zone lesen und DNS bearbeiten.",
    region: "Region",
    applicationKey: "Application Key",
    applicationSecret: "Application Secret",
    consumerKey: "Consumer Key",
    ovhHelp: "Braucht GET, POST und DELETE auf /domain/zone/deine-domain/*.",
    apiKey: "API-Schlüssel",
    secretApiKey: "Geheimer API-Schlüssel",
    porkbunHelp: "Schalte bei Porkbun für die Domain auch „API Access“ ein.",
    project: "Projekt",
    credentialsFile: "Datei mit Zugangsdaten",
    credentialsFileHelp:
      "Pfad, wie Headscale ihn sieht. Leer gilt die Anmeldung des Servers.",
    apiUrl: "Adresse der API",
    serverId: "Server-ID",
    address: "Adresse",
    keyName: "Name des TSIG-Schlüssels",
    algorithm: "Verfahren",
    tsigKey: "TSIG-Schlüssel",
  },
  checks: {
    yamlErrorNoLine: "Kein gültiges YAML: {reason}",
    unknownOption: "Headscale {generation} kennt die Einstellung {key} nicht.",
    invalidYaml: "Die config.yaml ist kein gültiges YAML.",
    noSecret: "Für {at} gibt es kein gespeichertes Geheimnis.",
    bool: "Hier geht nur true oder false.",
    number: "Gib eine ganze Zahl ein.",
    duration: "Gib eine Dauer an, zum Beispiel 30m, 12h oder 180d.",
    url: "Die Adresse muss mit http:// oder https:// beginnen.",
    email: "Das ist keine E-Mail-Adresse.",
    ip: "Das ist keine IP-Adresse.",
    address: "Gib Adresse und Port an, zum Beispiel 0.0.0.0:8080.",
    cidr: "Gib einen Bereich an, zum Beispiel 100.64.0.0/10.",
    within: "Der Bereich muss innerhalb von {range} liegen.",
    notPossible: "{text} ist hier nicht möglich.",
    list: "Hier wird eine Liste erwartet.",
    notIpOrUrl: "{entry} ist weder eine IP-Adresse noch eine https-Adresse.",
    notUrl: "{entry} ist keine Webadresse.",
    notEmail: "{entry} ist keine E-Mail-Adresse.",
    notDomain: "{entry} ist keine Domain.",
    emptyEntry: "Leere Einträge sind nicht möglich.",
    badName:
      "{empty, select, true {Der Name} other {{name}}} ist kein gültiger Name.",
    badTarget:
      "{empty, select, true {Das Ziel} other {{value}}} ist keine IP-Adresse.",
    typeMismatch: "{name}: Der Typ {type} passt nicht zur Adresse.",
    yamlError: "Kein gültiges YAML in Zeile {line, number}: {reason}",
    serverUrl: "Headscale braucht eine öffentliche Adresse.",
    baseDomain: "Lege fest, worauf die Gerätenamen enden sollen.",
    domain: "Das ist keine Domain.",
    domainOverlap:
      "Die Headscale-Adresse {host} darf nicht unter dieser Domain liegen. Nimm eine andere.",
    nameserver:
      "Gib mindestens einen DNS-Server an, oder lass den Geräten ihre eigenen.",
    recordsTwice:
      "Eigene Namen stehen entweder in der config.yaml oder in einer Datei, nicht in beiden.",
    needsMagicDns: "Dafür müssen Geräte über ihren Namen erreichbar sein.",
    needsDnsProvider: "Für Zertifikate brauchst du einen DNS-Anbieter.",
    missingField: "Die Angabe „{missing}“ fehlt.",
    relayHttps:
      "Ein eigenes Relay braucht eine öffentliche Adresse mit https://.",
    stunPort: "Gib den STUN-Port an, zum Beispiel 0.0.0.0:3478.",
    regionId: "Gib eine Nummer an, zum Beispiel 999.",
    relayKey: "Gib an, wo der Schlüssel liegen soll.",
    clientId: "Die Client-ID fehlt.",
    clientSecret: "Das Client-Secret fehlt.",
    openid: "openid muss dabei sein.",
    certKey: "Zum Zertifikat fehlt der Schlüssel.",
    cert: "Zum Schlüssel fehlt das Zertifikat.",
    certOrAcme: "Nimm entweder Let’s Encrypt oder ein eigenes Zertifikat.",
    dns01: "DNS-01 gibt es erst ab Headscale 0.30.",
    prefix: "Mindestens ein Adressbereich ist nötig.",
    badNameQuoted: "„{name}“ ist kein gültiger Name.",
    badType:
      "Der Typ {type} geht nicht. Ein Name kann nur auf IP-Adressen zeigen.",
  },
  policyErrors: {
    ambiguousUser:
      "„{token}“ passt auf mehrere Personen. Benenne eine davon um, oder nimm in der Regel ihre E-Mail-Adresse.",
    unknownUser: "Die Person „{token}“ gibt es nicht.",
    unknownTag: "Der Tag „{token}“ steht nicht unter tagOwners.",
    unknownGroup: "Die Gruppe „{token}“ steht nicht unter groups.",
    syntax: {
      InvalidSymbol: "Unbekanntes Zeichen",
      PropertyNameExpected: "Hier fehlt ein Name in Anführungszeichen",
      ValueExpected: "Hier fehlt ein Wert",
      ColonExpected: "Hier fehlt ein Doppelpunkt",
      CommaExpected: "Hier fehlt ein Komma",
      CloseBraceExpected: "Hier fehlt eine schließende Klammer '}'",
      CloseBracketExpected: "Hier fehlt eine schließende Klammer ]",
      EndOfFileExpected: "Nach dem Ende steht noch Text",
      NotAnObject: "Die Regeln müssen mit '{' beginnen",
    },
    testDenied:
      "Headscale lehnt das ab: {src} würde {dst} erreichen, obwohl das verboten ist.",
    testAllowed:
      "Headscale lehnt das ab: {src} würde {dst} nicht mehr erreichen. Ein Test in deinen Regeln verlangt das aber.",
  },
  outdatedRules: {
    sshMember:
      "SSH: „Alle persönlichen Geräte“ geht nicht mehr als Ziel. Nimm „Die eigenen Geräte“ oder einen Tag.",
    sshCheckTag:
      "SSH: Geräte mit Tag können sich nicht im Browser bestätigen. Schalte die Bestätigung in dieser Regel aus.",
    grantPorts:
      "grants: „{entry}“ muss je Port ein eigener Eintrag unter ip sein.",
    grantVia:
      "grants: Zusammen mit via geht „{target}“ nicht als Ziel, nur Netze hinter einem Gerät und autogroup:internet.",
    wildcard:
      "{kind}: „{member}“ in {name} geht nicht mehr. Trag die Personen einzeln ein.",
    routeStart:
      "autoApprovers: „{route}“ muss die Anfangsadresse des Netzes nennen.",
  },
  policy: {
    allServices: "alle Dienste",
    services: {
      ssh: "SSH",
      web: "Webseiten",
      files: "Dateifreigabe",
      desktop: "Remotedesktop",
      dns: "DNS",
    },
    ports: "{n, plural, one {Port} other {Ports}} {ports}",
    src: {
      all: "Alle",
      member: "Alle Personen",
      tagged: "Alle Geräte mit Tag",
    },
    dst: {
      all: "alles",
      member: "alle persönlichen Geräte",
      tagged: "alle Geräte mit Tag",
    },
    self: "die eigenen Geräte",
    internet: "das Internet über Exit-Nodes",
    dangerAll: "Alle, auch von außerhalb",
    noVisitors: "Niemand, solange keine Regel es erlaubt.",
    partly: "{name} (teilweise)",
    groupOf:
      "{size, select, start {Alle Geräte} middle {alle Geräte} other {{n, number} Geräte}} {kind, select, person {von} other {mit Tag}} {name}",
    eachOther: "sich gegenseitig",
    change: {
      lost: "{from} {n, plural, one {erreicht} other {erreichen}} {to} nicht mehr",
      less: "{from} {n, plural, one {erreicht} other {erreichen}} {to} nur noch über {ports}",
      more: "{from} {n, plural, one {erreicht} other {erreichen}} {to} jetzt über {ports}",
      new: "{from} {n, plural, one {erreicht} other {erreichen}} {to} über {ports}",
      newAll: "{from} {n, plural, one {erreicht} other {erreichen}} {to}",
    },
    allOf: "alles über {proto}",
  },
  audit: {
    login: "hat sich angemeldet",
    accountCreate: "hat das Konto {target} angelegt",
    accountDelete: "hat das Konto {target} entfernt",
    accountPassword: "hat das eigene Passwort geändert",
    accountUpdate: "hat das Konto {target} geändert",
    configApply: "hat die config.yaml geändert: {target}",
    configFailed:
      "wollte die config.yaml ändern, Headscale startete damit nicht: {target}",
    dnsRecords:
      "hat die eigenen Namen geändert ({n, plural, one {# Eintrag} other {# Einträge}})",
    connect: "hat Headscale verbunden: {target}",
    restart: "hat Headscale neu gestartet",
    restartFailed: "wollte Headscale neu starten: {detail}",
    keyCreate: "hat einen Schlüssel erstellt: {kind}",
    keyRenew: "hat den API-Schlüssel der Oberfläche erneuert",
    keyRevoke: "hat einen Schlüssel gesperrt: {kind}",
    nodeApprove: "hat {target} zugelassen",
    nodeDelete: "hat {target} entfernt",
    nodeExpiry: "hat den Ablauf von {target} auf {date} gesetzt",
    nodeExpiryOff: "hat den Ablauf von {target} abgeschaltet",
    nodeLogout: "hat {target} abgemeldet",
    nodeRegister: "hat {target} für {detail} hinzugefügt",
    rename: "hat {target} in {detail} umbenannt",
    nodeRoutes: "hat die Freigaben von {target} geändert: {detail}",
    nodeRoutesNone: "hat die Freigaben von {target} geändert: keine",
    nodeTags: "hat {target} gekennzeichnet: {tags}",
    nodeUpdate: "hat Tailscale auf {target} aktualisiert",
    policyMove: "hat die Zugriffsregeln in die Datenbank übernommen",
    policySave: "hat die Zugriffsregeln geändert",
    ssoOn: "hat die Anmeldung an der Oberfläche geändert: an",
    ssoOff: "hat die Anmeldung an der Oberfläche geändert: aus",
    userCreate: "hat {target} angelegt",
    summary: {
      upgraded: "Auf Headscale {version} umgestellt",
      manual: "config.yaml von Hand bearbeitet",
      oidcRemoved: "Anmeldung über Identity Provider entfernt",
      restored: "Stand vor „{summary}“ wiederhergestellt",
    },
    accountJoin: "hat sich über {how} zum ersten Mal angemeldet",
    accountOwner: "hat {target} zum Besitzer gemacht",
    policySaved: "hat die Zugriffsregeln geändert: {change}",
    itself: "Diese Oberfläche",
    nodeBlock: "hat {target} gesperrt",
    nodeUnblock: "hat {target} wieder hereingelassen",
    sshApprove:
      "hat eine SSH-Anmeldung erlaubt{known, select, true {: {source} auf {destination}} other {}}",
    sshReject:
      "hat eine SSH-Anmeldung abgelehnt{known, select, true {: {source} auf {destination}} other {}}",
    notifications: "hat die Benachrichtigungen geändert",
    factorOn: "hat den zweiten Faktor eingeschaltet",
    factorOff: "hat den zweiten Faktor ausgeschaltet",
    factorReset: "hat den zweiten Faktor von {target} zurückgesetzt",
    inviteCreate:
      "hat {target} eingeladen, für {n, plural, one {# Gerät} other {# Geräte}}",
    inviteRevoke: "hat die Einladung für {target} gesperrt",
    inviteJoin:
      "hat {known, select, true {{target}} other {ein Gerät}} verbunden, eingeladen von {detail}",
    backupCreate: "hat alles gesichert",
    backupDelete: "hat die Sicherung vom {date} entfernt",
    backupDownload: "hat die Sicherung vom {date} heruntergeladen",
    backupUpload: "hat eine Sicherung vom {date} hochgeladen",
    backupRestore: "hat die Sicherung vom {date} zurückgespielt",
    backupRestoreFailed:
      "wollte die Sicherung vom {date} zurückspielen, Headscale startete damit nicht",
    backupNightly:
      "hat die nächtliche Sicherung {on, select, true {eingeschaltet} other {ausgeschaltet}}",
    nodeAddress: "hat {target} eine andere IP-Adresse gegeben: {detail}",
    configCreate: "hat Headscale unter {target} eingerichtet",
  },
  start: {
    title: "Meine Geräte",
    greeting: "Hallo {name}",
    text: "Deine Geräte im Netz und die Schlüssel, mit denen neue dazukommen.",
    unlinked: "Dein Konto gehört noch zu keiner Person im Netz",
    unlinkedText:
      "Bitte einen Admin, dein Konto mit deiner Person zu verknüpfen. Danach siehst du hier deine Geräte.",
    unlinkedAdmin:
      "Wähle unter „Einstellungen, Zugang“ bei deinem Konto die Person aus. Danach siehst du hier deine Geräte.",
    emptyText: "Füge deinen Computer oder dein Telefon hinzu.",
    signInAgain: "neue Anmeldung am {date}",
  },
  roles: {
    owner: {
      name: "Besitzer",
      text: "Darf alles und kann das Amt weitergeben. Gibt es genau einmal.",
    },
    admin: {
      name: "Admin",
      text: "Darf alles ändern, nur nicht den Besitzer.",
    },
    network: {
      name: "Netzwerk",
      text: "Regelt Zugriff, DNS, Adressbereiche, Relays, Tags und freigegebene Netze. Geräte und Personen verwaltet die Rolle nicht.",
    },
    it: {
      name: "IT",
      text: "Verwaltet Geräte, Personen, Konten, Schlüssel und die Anmeldung am Netz. Zugriffsregeln und DNS nur ansehen.",
    },
    auditor: {
      name: "Prüfer",
      text: "Sieht alles, auch Verlauf, Schlüssel und Konten, und ändert nichts.",
    },
    viewer: {
      name: "Betrachter",
      text: "Sieht Geräte, Personen, Regeln und Einstellungen und ändert nichts.",
    },
    member: {
      name: "Mitglied",
      text: "Sieht und verwaltet nur die eigenen Geräte und Schlüssel.",
    },
  },
  editor: {
    find: "Suchen und ersetzen",
    format: "Formatieren",
    caseSensitive: "Groß- und Kleinschreibung beachten",
    matches: "{at, number} von {n, number}",
    noMatch: "Keine",
    previous: "Vorige Fundstelle",
    next: "Nächste Fundstelle",
    replaceWith: "Ersetzen durch",
    replaceAll: "Alle ersetzen",
  },
  failure: {
    offline:
      "Der Server dieser Oberfläche antwortet nicht. Prüfe deine Verbindung und versuche es noch einmal.",
    session: "Deine Anmeldung ist abgelaufen. Melde dich neu an.",
    retry: "Noch einmal versuchen",
    id: "Fehler-ID {id}",
    copyId: "Fehler-ID kopieren",
    outdated: "Zuletzt geladen {when}. Aktualisieren klappt gerade nicht.",
    undone: "Nicht gespeichert, der alte Stand ist zurück",
    devices: "Die Geräte ließen sich nicht laden",
    person: "Deine Angaben ließen sich nicht laden",
    people: "Die Personen ließen sich nicht laden",
    network: "Geräte und Personen ließen sich nicht laden",
    rules: "Die Zugriffsregeln ließen sich nicht laden",
    config: "Die config.yaml ließ sich nicht laden",
    joinKeys: "Die Beitrittsschlüssel ließen sich nicht laden",
    apiKeys: "Die API-Schlüssel ließen sich nicht laden",
    oauth: "Die OAuth-Clients ließen sich nicht laden",
    accounts: "Die Konten ließen sich nicht laden",
    history: "Der Verlauf ließ sich nicht laden",
    diff: "Die Änderungen ließen sich nicht laden",
    sso: "Die Anmeldung über den Identity Provider ließ sich nicht laden",
    status: "Der Zustand von Headscale ist unbekannt",
    search: "Nicht alles ließ sich laden, hier fehlt etwas.",
    setup: "Die Suche nach Headscale hat nicht geklappt",
    invites: "Die Einladungen konnten nicht geladen werden",
  },
  network: {
    loading: "Lade Geräte und Personen",
  },
  policyChange: {
    rules: {
      added: "{n, plural, one {# Regel} other {# Regeln}} hinzugefügt",
      removed: "{n, plural, one {# Regel} other {# Regeln}} entfernt",
      changed: "{n, plural, one {# Regel} other {# Regeln}} geändert",
    },
    ssh: {
      added: "{n, plural, one {# SSH-Regel} other {# SSH-Regeln}} hinzugefügt",
      removed: "{n, plural, one {# SSH-Regel} other {# SSH-Regeln}} entfernt",
      changed: "{n, plural, one {# SSH-Regel} other {# SSH-Regeln}} geändert",
    },
    groups: "{n, plural, one {Gruppe} other {Gruppen}} {names} geändert",
    tags: "{n, plural, one {Tag} other {Tags}} {names} geändert",
    hosts:
      "{n, plural, one {benannte Adresse} other {benannte Adressen}} {names} geändert",
    autoApprovers: "automatische Freigaben geändert",
    section: "{name} geändert",
    layout: "nur Reihenfolge oder Kommentare geändert",
    why: "{why}: {text}",
    restored: "früherer Stand zurückgeholt",
    expired: "Zugriff auf Zeit beendet",
    synced: "Gruppen vom Identity Provider übernommen",
    bans: {
      added: "{n, plural, one {# Verbot} other {# Verbote}} hinzugefügt",
      removed: "{n, plural, one {# Verbot} other {# Verbote}} entfernt",
      changed: "{n, plural, one {# Verbot} other {# Verbote}} geändert",
    },
    moved: "neue IP-Adresse eines Geräts",
  },
  log: {
    text: "Die letzten Zeilen, ohne die ständigen Anfragen von Geräten und dieser Oberfläche. Neue erscheinen von selbst unten.",
    copy: "Protokoll kopieren",
    download: "Herunterladen",
    loading: "Lade Protokoll",
    failed: "Das Protokoll ließ sich nicht laden",
    search: "Im Protokoll suchen",
    show: "Anzeigen",
    all: "Alle Meldungen",
    problems: "Nur Fehler und Warnungen",
    noProblems: "Keine Fehler und keine Warnungen",
    empty: "Hier steht gerade nichts",
    unknown: "Das Protokoll ist von hier nicht lesbar",
    unknownText:
      "Mit HEADSCALE_CONTROL=docker geht es von selbst. Startest du Headscale mit einem Befehl neu, setze HEADSCALE_LOG_COMMAND.",
  },
  block: {
    block: "Sperren",
    unblock: "Entsperren",
    blocked: "Gesperrt",
    since: "Seit dem {date} nicht mehr im Netz.",
    ask: "{name} sperren?",
    text: "Das Gerät ist sofort aus dem Netz, zum Beispiel weil es verloren ging. Name, Adresse und Einstellungen bleiben, und mit einem Klick ist es wieder drin.",
    textOwn:
      "Das Gerät ist sofort aus dem Netz, zum Beispiel weil es verloren ging. Wieder hereinlassen kann es nur ein Admin.",
    key: "Auch den Schlüssel sperren, mit dem es beigetreten ist",
    keyText:
      "Er gilt noch und würde es wieder hereinlassen. Andere Geräte bleiben im Netz.",
  },
  connection: {
    title: "Verbindung",
    good: "Direkte Verbindungen sind möglich.",
    unknown: "Das Gerät prüft gerade noch, wie es erreichbar ist.",
    udp: "Das Netz, in dem das Gerät steckt, sperrt UDP. Alles läuft deshalb über Relays, und das ist langsamer.",
    udpFix:
      "Erlaube in der Firewall dieses Netzes ausgehendes UDP. Danach verbinden sich die Geräte von selbst direkt.",
    nat: "Der Router vergibt für jede Gegenstelle einen anderen Port. Viele Verbindungen laufen deshalb über Relays, und das ist langsamer.",
    natFix:
      "Schalte im Router UPnP oder NAT-PMP ein. Geht das nicht, leite den UDP-Port 41641 an dieses Gerät weiter.",
    shields:
      "Das Gerät nimmt keine Verbindungen von anderen an. So ist es auf ihm eingestellt.",
    shieldsFix:
      "Führe auf dem Gerät diesen Befehl aus, damit andere es wieder erreichen.",
    fix: "So behebst du es",
    endpoints: "Direkt erreichbar unter",
    ipv6: "IPv6 ins Internet",
    mapping: "Router öffnet Ports auf Anfrage",
  },
  bulk: {
    label: "Mehrere Geräte bearbeiten",
    chosen: "{n, number} ausgewählt",
    all: "{n, plural, one {Gerät auswählen} other {Alle {n, number} auswählen}}",
    names: "{names}{more, plural, =0 {} other { und # weitere}}",
    step: "Gerät {at, number} von {n, number}: {name}",
    partly:
      "{done, number} von {n, number} Geräten sind erledigt. Bei {names} ging es nicht: {reason}",
    approveAsk: "{n, plural, one {# Gerät} other {# Geräte}} zulassen?",
    approved:
      "{n, plural, one {# Gerät ist} other {# Geräte sind}} jetzt im Netz.",
    removeAsk: "{n, plural, one {# Gerät} other {# Geräte}} entfernen?",
    removeText:
      "Sie verlieren sofort den Zugang und verschwinden aus der Liste. Um sie zurückzuholen, musst du sie neu hinzufügen:",
    removed: "{n, plural, one {# Gerät ist} other {# Geräte sind}} entfernt.",
    tagTitle: "Tag für {n, plural, one {# Gerät} other {# Geräte}}",
    tagText: "Vorhandene Tags bleiben.",
    tagWarning:
      "Vorhandene Tags bleiben. Geräte, die bisher einer Person gehören, gehören danach niemandem mehr persönlich, und Regeln für diese Person gelten für sie nicht mehr. Zurück geht das nur, indem du sie neu anmeldest.",
    tagged:
      "{n, plural, one {# Gerät hat} other {# Geräte haben}} den Tag jetzt.",
  },
  sshCheck: {
    title: "Anmeldung bestätigen",
    text: "Verlangt eine Regel eine Bestätigung, zeigt das Terminal beim Anmelden einen Link. Füge ihn hier ein.",
    link: "Link aus dem Terminal",
    check: "Weiter",
    asks: "<source></source> möchte sich per SSH auf <destination></destination> anmelden.",
    unnamed:
      "Dieses Headscale verrät nicht, wer sich wo anmelden möchte. Erlaube es nur, wenn du weißt, von wem der Link kommt.",
    reject: "Ablehnen",
    allowed: "SSH-Anmeldung erlaubt.",
    rejected: "SSH-Anmeldung abgelehnt.",
  },
  notify: {
    testText:
      "Das ist ein Test: Nachrichten von deinem Headscale kommen hier an.",
    up: "Headscale antwortet wieder",
    down: "Headscale antwortet nicht mehr",
    trouble: "Headscale hat ein Problem: {reason}",
    version: "{name} {version} ist da (bei dir läuft {current})",
    more: "… und {n, plural, one {ein weiterer Hinweis} other {# weitere Hinweise}}",
    refused: "{host} hat die Nachricht abgelehnt: {reason}",
    mailLogin: "{host} nimmt Benutzername oder Passwort nicht an.",
    mailTls:
      "{host} bietet keine verschlüsselte Verbindung an. Dein Passwort wird deshalb nicht verschickt.",
    noConnection: "Keine Verbindung zu {host}: {reason}",
    accessEnded: "Zugriff auf Zeit beendet: {src} → {dst}",
    accessStuck:
      "Ein Zugriff auf Zeit ist abgelaufen, lässt sich aber nicht entfernen: {reason}",
    sshEnded: "SSH-Zugriff auf Zeit beendet: {src} → {dst}",
    groupsStuck:
      "Die Gruppen vom Identity Provider ließen sich nicht übernehmen: {reason}",
    backupFailed: "Die nächtliche Sicherung hat nicht geklappt. {reason}",
  },
  notifications: {
    text: "Du bekommst Bescheid, wenn etwas wartet, abläuft oder ausfällt.",
    loading: "Benachrichtigungen werden geladen",
    failed: "Die Benachrichtigungen konnten nicht geladen werden",
    where: "Wohin?",
    about: "Worüber?",
    setUp: "Einrichten",
    stop: "Abschalten",
    save: "Testen und speichern",
    saved: "Eine Testnachricht ist unterwegs.",
    testHint: "Beim Speichern geht eine Testnachricht raus.",
    lastFailed: "Die letzte Nachricht kam nicht überall an ({when}).",
    notYet: "Noch keine Nachricht verschickt.",
    lastSent: "Letzte Nachricht {when}.",
    keepSecret: "Leer lassen, um es zu behalten.",
    ntfy: {
      title: "Aufs Handy",
      text: "Mit der kostenlosen App ntfy für Android und iPhone",
      install:
        "Installiere die App „ntfy“ aus dem App Store, von Google Play oder F-Droid.",
      subscribe: "Tippe in der App auf + und abonniere dieses Thema:",
      own: "Eigener ntfy-Server",
      topic: "Thema",
      server: "Adresse des Servers",
      token: "Zugriffstoken",
      tokenHelp: "Nur nötig, wenn der Server eine Anmeldung verlangt.",
      public:
        "Die Nachrichten laufen über {host}. Wer das Thema kennt, kann mitlesen. Deshalb ist es ein zufälliger Name.",
      copy: "Thema kopieren",
      other: "Schalte dabei „Use another server“ ein und trage {server} ein.",
    },
    email: {
      title: "Per E-Mail",
      text: "Über den Mailserver deines Anbieters",
      to: "An",
      toHelp: "Mehrere Adressen mit Komma trennen.",
      host: "Mailserver",
      port: "Port",
      user: "Benutzername",
      password: "Passwort",
      from: "Absender",
    },
    webhook: {
      title: "An ein anderes Programm",
      text: "Per Webhook, zum Beispiel an Gotify, Home Assistant oder n8n",
      url: "Adresse",
      help: "Dorthin geht ein POST mit JSON: title, message und url.",
    },
    kinds: {
      approve: {
        name: "Etwas wartet auf Freigabe",
        text: "Neue Geräte, freigegebene Netze und Exit-Nodes",
      },
      expiry: {
        name: "Eine Anmeldung läuft ab",
        text: "Von Geräten in 14 Tagen, vom API-Schlüssel dieser Oberfläche in 21 Tagen",
      },
      down: {
        name: "Headscale hat ein Problem",
        text: "Es antwortet seit 3 Minuten nicht, meldet eine Warnung oder eine Sicherung ist gescheitert",
      },
      version: {
        name: "Eine neue Version ist da",
        text: "Von Headscale und dieser Oberfläche. Dafür wird einmal am Tag bei GitHub nachgesehen.",
      },
      access: {
        name: "Ein Zugriff auf Zeit ist zu Ende",
        text: "Die Regel wurde entfernt",
      },
    },
    stopAsk: "Keine Nachrichten mehr auf diesem Weg?",
    stopText:
      "Wenn du es dir anders überlegst, richtest du es einfach neu ein.",
  },
  until: {
    ask: "Wie lange?",
    forever: "Dauerhaft",
    oneHour: "1 Stunde",
    eightHours: "8 Stunden",
    thirtyDays: "30 Tage",
    custom: "Bis zu einem Zeitpunkt",
    when: "Zeitpunkt",
    past: "Dieser Zeitpunkt ist schon vorbei.",
    help: "Danach entfernt diese Oberfläche die Regel von selbst.",
    ends: "Endet {when} ({at})",
    over: "Zeit abgelaufen, wird gleich entfernt",
  },
  bans: {
    title: "Feste Verbote",
    text: "Regeln erlauben nur etwas. Ein Verbot hält fest, was nie erlaubt sein darf: Änderungen, die dagegen verstoßen, werden abgelehnt.",
    add: "Etwas verbieten",
    change: "Verbot ändern",
    confirm: "Verbieten",
    what: "Worauf",
    whatAsk: "Darf worauf nie zugreifen?",
    sentence:
      "<src></src> {many, select, true {dürfen} other {darf}} nie auf <dst></dst> zugreifen",
    added: "Verbot gespeichert.",
    changed: "Verbot geändert.",
    removed: "Verbot entfernt.",
    remove: "Verbot entfernen",
    broken: "Wird gerade nicht eingehalten: {from} erreicht {to}.",
    allowed: "Das ist zurzeit erlaubt: {from} erreicht {to}",
    fixFirst: "Ändere zuerst die Regel, die es erlaubt.",
    open: "Es gibt noch keine Regeln, deshalb ist alles erlaubt.",
    toRule: "Zur Regel",
  },
  factor: {
    title: "Zweiter Faktor",
    off: "Dann reicht dein Passwort allein nicht mehr: Beim Anmelden brauchst du zusätzlich einen Code aus einer App auf deinem Handy.",
    on: "Eingeschaltet am {date}. {n, plural, =0 {Du hast keine Ersatzcodes mehr. Schalte ihn aus und wieder ein, um neue zu bekommen.} one {Du hast noch # Ersatzcode.} other {Du hast noch # Ersatzcodes.}}",
    setUp: "Einrichten",
    turnOff: "Ausschalten",
    scan: "Scanne den Code mit einer Authenticator-App, zum Beispiel Aegis, 2FAS oder der in deinem Passwortmanager.",
    qr: "QR-Code für die Authenticator-App",
    byHand: "Oder gib diesen Schlüssel in der App ein:",
    code: "Code aus der App",
    codeHelp: "Kommst du nicht an die App, nimm einen deiner Ersatzcodes.",
    codes: "Deine Ersatzcodes",
    codesText:
      "Der zweite Faktor ist eingeschaltet. Verlierst du dein Handy, kommst du mit diesen Codes noch herein, mit jedem einmal. Bewahre sie gut auf, denn sie werden nur jetzt gezeigt.",
    copy: "Alle kopieren",
    turnOffAsk: "Zweiten Faktor ausschalten?",
    turnOffText: "Danach reicht zum Anmelden wieder dein Passwort.",
    turnedOff: "Zweiter Faktor ausgeschaltet.",
    has: "mit zweitem Faktor",
    reset: "Zweiten Faktor zurücksetzen",
    resetAsk: "Zweiten Faktor von {name} zurücksetzen?",
    resetText:
      "Danach reicht das Passwort, bis das Konto einen neuen einrichtet. Mach das nur, wenn du sicher bist, wer dich darum bittet.",
    setUpTitle: "Zweiten Faktor einrichten",
  },
  invite: {
    title: "Einladungen",
    invite: "Einladen",
    text: "Der Link führt Schritt für Schritt durch die Einrichtung, auch am Telefon. Ein Konto braucht es dafür nicht.",
    who: "Für wen?",
    newPerson: "Neue Person",
    devices: "Für wie viele Geräte?",
    create: "Link erstellen",
    for: "Einladung für {name}",
    send: "Schick {name} diesen Link. Er ist nur jetzt zu sehen.",
    link: "Link",
    qr: "QR-Code mit dem Link",
    valid:
      "Er gilt bis zum {date} für {n, plural, one {# Gerät} other {# Geräte}}. Wer ihn hat, kommt als {name} ins Netz.",
    local:
      "Der Link führt zu {host}. Diese Adresse ist von außerhalb nicht erreichbar.",
    sso: "Telefone melden sich über deinen Identity Provider an. Ohne Konto dort kommt man mit dem Link nur am Computer weiter.",
    state:
      "{joined, number} von {n, plural, one {# Gerät} other {# Geräten}} verbunden{named, select, true { ({names})} other {}}, gilt bis zum {date}",
    revokeAsk: "Einladung für {name} sperren?",
    revokeText:
      "Der Link funktioniert dann nicht mehr. Geräte, die schon verbunden sind, bleiben im Netz.",
  },
  join: {
    page: "Einladung",
    title: "Hallo {name}",
    text: "Mit dieser Einladung kommt dein Gerät ins private Netz von {host}.",
    loading: "Lade die Einladung",
    failed: "Die Einladung konnte nicht geladen werden",
    guide: "Welches Gerät ist das hier?",
    ios: "iPhone oder iPad",
    android: "Android",
    windows: "Windows",
    macos: "Mac",
    linux: "Linux",
    show: "Befehl anzeigen",
    gone: "Der Befehl gilt nicht mehr. Lass dir einen neuen anzeigen.",
    paste:
      "Füge diesen Befehl ein und drücke Enter. Er gilt eine Stunde und nur einmal.",
    connect: "Verbinden",
    sso: "Kommt stattdessen die Anmeldung eines Anbieters, melde dich dort an. Dann bist du schon fertig.",
    other: "Anderes Gerät verbinden",
    otherText: "Öffne den Link aus der Einladung auf dem anderen Gerät.",
    copyLink: "Link kopieren",
    done: "Geschafft",
    doneText: "{device} ist im Netz. Du kannst diese Seite schließen.",
    doneUnnamed: "Dein Gerät ist im Netz. Du kannst diese Seite schließen.",
    another: "Weiteres Gerät verbinden",
    invalid: "Diese Einladung gilt nicht mehr",
    invalidText:
      "Der Link ist abgelaufen, gesperrt oder unvollständig. Lass dir einen neuen schicken.",
    full: "Alle Plätze sind vergeben",
    fullText:
      "Diese Einladung galt für {n, plural, one {# Gerät} other {# Geräte}}. Lass dir eine neue schicken.",
    scan: "Mit dem Telefon kannst du den Code scannen.",
    left: "{n, plural, one {Es ist noch # Platz frei.} other {Es sind noch # Plätze frei.}}",
  },
  backup: {
    text: "Alles, was Headscale braucht, in einer Datei: Datenbank, Schlüssel, config.yaml und Zugriffsregeln. Dazu die Konten und Einstellungen dieser Oberfläche.",
    now: "Jetzt sichern",
    done: "Alles gesichert",
    loading: "Sicherungen werden geladen",
    failed: "Die Sicherungen lassen sich gerade nicht laden.",
    impossible: "Von hier aus lässt sich Headscale nicht sichern",
    impossibleHelp:
      "Gib der Oberfläche Zugriff auf Docker oder binde den Datenordner von Headscale unter demselben Pfad auch bei ihr ein.",
    postgres:
      "Headscale benutzt PostgreSQL. Diese Datenbank steckt nicht in der Sicherung, sichere sie zusätzlich mit pg_dump.",
    nightly: "Jede Nacht sichern",
    nightlyHelp:
      "Um 3 Uhr nach der Uhr des Servers. Die letzten sieben Nächte bleiben liegen.",
    lastFailed: "Die nächtliche Sicherung ist {when} fehlgeschlagen",
    list: "Vorhandene Sicherungen",
    empty: "Noch keine Sicherung",
    emptyText:
      "Sichere vor jedem Update von Headscale. Eine neue Version baut die Datenbank um, und ohne Sicherung geht es dann nicht mehr zurück.",
    safe: "In jeder Sicherung stecken alle Schlüssel und Passwörter. Lade ab und zu eine herunter und bewahre sie sicher auf. Fällt der Server aus, sind auch die Sicherungen auf ihm weg.",
    safeAdmin:
      "In jeder Sicherung stecken alle Schlüssel und Passwörter. Deshalb kann nur der Besitzer sie herunterladen.",
    missing: "Nicht enthalten: {files}",
    download: "Herunterladen",
    restore: "Zurückspielen",
    actions: "Aktionen für die Sicherung vom {date}",
    upload: "Datei hochladen",
    uploadText: "Du hast eine Sicherung von einem anderen Server?",
    uploaded: "Die Sicherung ist jetzt hier",
    noRestart:
      "Zum Zurückspielen muss die Oberfläche Headscale neu starten können. Setze dafür HEADSCALE_CONTROL.",
    restoreAsk: "Sicherung vom {date} zurückspielen?",
    restoreText:
      "Geräte, Personen, Schlüssel, Regeln und config.yaml sind danach wieder wie damals. Was seitdem dazukam, ist weg. Was du seitdem entfernt hast, ist wieder da.",
    restoreSaved:
      "Der jetzige Stand wird vorher gesichert. Headscale ist kurz nicht erreichbar, Verbindungen zwischen Geräten laufen weiter.",
    restored: "Zurückgespielt, Headscale läuft wieder",
    restoredNoKey:
      "Headscale läuft wieder, kennt aber den API-Schlüssel dieser Oberfläche nicht. Hinterlege unter „Zugang“ einen neuen.",
    rolledBack:
      "Headscale startet mit dieser Sicherung nicht. Der Stand von vorher läuft wieder.",
    failedText:
      "Weder die Sicherung noch der Stand von vorher bringen Headscale zum Laufen.",
    otherTitle: "Diese Sicherung passt nicht zu Headscale {installed}",
    otherText:
      "Sie stammt von Headscale {version}, und jede Version baut die Datenbank auf ihre Weise um. Installiere erst wieder {version} und komm dann hierher zurück. Dass Headscale bis dahin nicht startet, ist normal.",
    deleteAsk: "Sicherung vom {date} entfernen?",
    deleteText: "Die Datei wird vom Server gelöscht.",
    reasons: {
      manual: "Von {by}",
      nightly: "Nächtlich",
      upgrade: "Vor der Umstellung auf eine neue Version",
      restore: "Vor dem Zurückspielen einer Sicherung",
      address: "Vor einer neuen IP-Adresse",
    },
  },
} as const;
