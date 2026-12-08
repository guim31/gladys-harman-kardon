# Harman Kardon AVR

Steuert Harman-Kardon-Netzwerk-Receiver (AVR 151S, 161S, 171S, 370, 1510,
1610, 3700… und einige BDS-Systeme) in deinem lokalen Netzwerk, mit den
Befehlen der App **HK Remote**: Ein/Aus, Lautstärke, Stummschaltung, Quelle
und jede Taste der Fernbedienung. Ohne Konto, ohne Cloud.

**Ohne die Hardware entwickelt: Rückmeldungen willkommen.** Das Protokoll
stammt aus der Community (die Home-Assistant-Integration und ihre
Bibliotheken); es wurde gegen einen getreuen Simulator getestet, nicht gegen
einen echten Receiver.

## Was du bekommst

Ein Gerät pro Receiver, im Tab **Erkennung**:

- **Ein/Aus**: schaltet den Receiver ein oder aus;
- **Leiser** und **Lauter**: ein Schritt auf der Anzeige des Receivers pro
  Druck;
- **Stumm (umschalten)**: schaltet den Ton aus oder wieder ein;
- **Quelle**: die Liste aus der Konfiguration.

Der Receiver **beantwortet keinen dieser Befehle**: Gladys kann weder Ein/Aus,
Lautstärke, Stummschaltung noch Quelle lesen. Ein/Aus und Quelle zeigen **den
letzten von Gladys gesendeten Befehl**, nicht was der Receiver tut (eine
Änderung mit der Fernbedienung wird nicht erkannt). Die Lautstärke hat keinen
Wert, nur Tasten für lauter und leiser. Ein Receiver, der das Netzwerk
verlässt (die meisten im Standby, bei manchen Firmwares nach einigen Minuten),
wird als aus angezeigt.

## Konfiguration

1. Lege für jeden Receiver eine feste IP-Adresse im Router fest. Die Adresse
   ist die Identität des Geräts in Gladys: eine neue Adresse erzeugt ein neues
   Gerät.
2. **IP-Adressen der Receiver**: durch Kommas getrennt, z. B.
   `192.168.1.50, 192.168.1.51`. Hänge `:Port` an, wenn der Port nicht 10025
   ist.
3. **Quellen**: die Namen genau wie auf dem Bildschirm des Receivers
   (`Cable Sat`, `Disc`, `Source A`…), durch Kommas getrennt. Ein bereits
   hinzugefügtes Gerät übernimmt eine Änderung der Liste (ab Gladys 5.2; unter
   5.1 lösche das Gerät und füge es erneut hinzu).
4. **Netzwerkprüfung**: wie oft Gladys prüft, ob jeder Receiver eine
   Verbindung annimmt (standardmäßig jede Minute).
5. **Sprache der Funktionsnamen**: beim Hinzufügen eines Geräts verwendet.

## Aktionen

**Verbindung testen** versucht jeden Receiver und meldet, wie viele die
Verbindung annehmen. Rot, wenn keiner es tut.

## Szenen

- Auslöser **Harman Kardon: Netzwerk verlassen oder zurück**: der Receiver
  nimmt keine Verbindungen mehr an (zwei fehlgeschlagene Prüfungen in Folge)
  oder wieder. Optionale Filter: der Receiver und das Ereignis. Variablen: das
  Ereignis (`lost` oder `restored`) und der Name des Receivers.
- Aktion **Harman Kardon: Fernbedienungstaste drücken**: eine Taste der App HK
  Remote (Ein/Aus, Lautstärke, Stumm, Sleep-Timer, Wiedergabe/Pause,
  zurück/weiter, Menünavigation, Home, Info, Optionen), 1- bis 20-mal. Um fünf
  Schritte leiser zu stellen: **Leiser**, fünfmal.
- Aktion **Harman Kardon: Quelle wählen**: eine Quelle nach Namen, aus der
  Liste (Groß-/Kleinschreibung egal) oder jeder andere Name, den der Receiver
  anzeigt. **Zuerst einschalten** sendet Einschalten, wartet 5 Sekunden und
  dann die Quelle.

Eine fehlgeschlagene Aktion (Receiver nicht im Netzwerk, unbekannte Taste)
wird rot angezeigt und protokolliert; die Szene läuft weiter.

## Dashboard

Das Widget **Harman-Kardon-Fernbedienung** zeigt, ob der Receiver im Netzwerk
ist, die letzten Befehle für Ein/Aus und Quelle, und vier Tasten: Ein/Aus,
leiser, lauter, stumm. Einstellungen: die Anzahl der Schritte pro
Lautstärke-Taste (1, 2, 3 oder 5) und die Blöcke, die ausgeblendet werden.

## Grenzen

- Nichts wird zurückgelesen: kein echter Ein/Aus-Zustand, kein
  Lautstärkewert, kein Stumm-Zustand, keine aktuelle Quelle.
- Nur die Hauptzone (Zone 2 wird nicht angeboten).
- Manche Receiver schließen ihren Netzwerkserver im Standby oder einige
  Minuten nach dem Ausschalten: Gladys kann sie dann nicht einschalten (eine
  HDMI-CEC- oder Infrarot-Brücke schon). Firmwares mit Netzwerk-Standby
  behalten ihn.
- Die Sleep-Taste startet oder verlängert den Sleep-Timer des Receivers; das
  Verhalten hängt vom Modell ab.
- Die Quellnamen müssen genau zum Receiver passen; die Standardliste ist die
  der Community-Bibliotheken.

## Fehlerbehebung

- **Der Receiver nimmt keine Verbindung an**: prüfe seine Adresse, ob er
  eingeschaltet ist und ob die App HK Remote ihn steuern kann. Manche Modelle
  müssen seit dem letzten Stromausfall einmal mit der Fernbedienung oder der
  Taste am Gerät eingeschaltet worden sein.
- **Eine Quelle tut nichts**: der Name weicht von dem auf dem Bildschirm des
  Receivers ab; korrigiere ihn unter **Quellen**.
- **Protokolle**: setze `LOG_LEVEL=debug`, um jeden Befehl und die seltenen
  Antworten des Receivers zu sehen.
