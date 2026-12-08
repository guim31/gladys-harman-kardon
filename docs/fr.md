# Harman Kardon AVR

Pilote les amplis réseau Harman Kardon (AVR 151S, 161S, 171S, 370, 1510, 1610,
3700… et certains systèmes BDS) sur votre réseau local, avec les ordres de
l'application **HK Remote** : marche, volume, sourdine, source et toutes les
touches de la télécommande. Sans compte ni cloud.

**Développée sans le matériel : retours bienvenus.** Le protocole vient de la
communauté (l'intégration Home Assistant et les bibliothèques sur lesquelles
elle repose) ; il a été testé contre un simulateur fidèle, pas contre un vrai
ampli.

## Ce que vous obtenez

Un appareil par ampli, dans l'onglet **Découverte** :

- **Marche** : allume ou éteint l'ampli ;
- **Baisser le volume** et **Monter le volume** : un cran sur l'afficheur de
  l'ampli par appui ;
- **Sourdine (bascule)** : coupe ou rétablit le son ;
- **Source** : la liste de la configuration.

L'ampli **ne répond à aucun de ces ordres** : Gladys ne peut lire ni sa marche,
ni son volume, ni sa sourdine, ni sa source. Marche et source affichent **le
dernier ordre envoyé depuis Gladys**, pas ce que fait l'ampli (un changement
fait à la télécommande n'est pas vu). Le volume n'a pas de valeur, seulement
des boutons plus et moins. Un ampli qui quitte le réseau (la plupart le font en
veille, après quelques minutes sur certains firmwares) est affiché éteint.

## Configuration

1. Fixez l'adresse IP de chaque ampli dans votre box. L'adresse est l'identité
   de l'appareil dans Gladys : une nouvelle adresse crée un nouvel appareil.
2. **Adresses IP des amplis** : séparées par des virgules, ex.
   `192.168.1.50, 192.168.1.51`. Ajoutez `:port` si le port n'est pas 10025.
3. **Sources** : les noms exacts affichés à l'écran par l'ampli (`Cable Sat`,
   `Disc`, `Source A`…), séparés par des virgules. Un appareil déjà ajouté
   suit un changement de la liste (Gladys 5.2 ou plus ; en 5.1, supprimez
   l'appareil et ajoutez-le de nouveau).
4. **Vérification réseau** : fréquence à laquelle Gladys vérifie que chaque
   ampli accepte une connexion (toutes les minutes par défaut).
5. **Langue des noms des fonctionnalités** : utilisée à l'ajout d'un appareil.

## Actions

**Tester la connexion** essaie chaque ampli et indique combien acceptent la
connexion. En rouge quand aucun ne l'accepte.

## Scènes

- Déclencheur **Harman Kardon : quitte ou rejoint le réseau** : l'ampli
  n'accepte plus les connexions (deux vérifications ratées de suite) ou les
  accepte de nouveau. Filtres facultatifs : l'ampli et l'événement. Variables :
  l'événement (`lost` ou `restored`) et le nom de l'ampli.
- Action **Harman Kardon : appuyer sur une touche** : une touche de
  l'application HK Remote (marche, volume, sourdine, minuterie de sommeil,
  lecture/pause, précédent/suivant, navigation dans les menus, accueil, info,
  options), de 1 à 20 appuis. Pour baisser le volume de cinq crans :
  **Volume −**, cinq appuis.
- Action **Harman Kardon : choisir une source** : une source par son nom,
  celui de la liste (sans tenir compte des majuscules) ou tout autre nom
  affiché par l'ampli. **Allumer d'abord** envoie l'allumage, attend 5 secondes,
  puis la source.

Une action ratée (ampli hors du réseau, touche inconnue) s'affiche en rouge et
est journalisée ; la scène continue.

## Tableau de bord

Le widget **Télécommande Harman Kardon** indique si l'ampli est sur le réseau,
les derniers ordres de marche et de source, et quatre boutons : marche, volume
moins, volume plus, sourdine. Réglages : le nombre d'appuis par bouton de
volume (1, 2, 3 ou 5), et les blocs à masquer.

## Limites

- Rien n'est relu : ni vraie marche, ni valeur du volume, ni état de la
  sourdine, ni source en cours.
- Zone principale seulement (la zone 2 n'est pas proposée).
- Certains amplis ferment leur serveur réseau en veille, ou quelques minutes
  après l'extinction : on ne peut alors plus les allumer depuis Gladys (un pont
  HDMI-CEC ou infrarouge le peut). Les firmwares avec une veille réseau la
  gardent.
- La touche de sommeil lance ou prolonge la minuterie de l'ampli ; son
  comportement dépend du modèle.
- Les noms des sources doivent correspondre exactement à l'ampli ; la liste
  par défaut est celle des bibliothèques de la communauté.

## Dépannage

- **L'ampli refuse la connexion** : vérifiez son adresse, qu'il est allumé, et
  que l'application HK Remote le pilote. Certains modèles doivent avoir été
  allumés une fois à la télécommande ou au bouton depuis la dernière coupure
  de courant.
- **Une source ne fait rien** : le nom diffère de celui affiché par l'ampli ;
  corrigez-le dans **Sources**.
- **Journaux** : réglez `LOG_LEVEL=debug` pour voir chaque ordre et les rares
  réponses de l'ampli.
