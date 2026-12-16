<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Wassistant MCP : ton propre ChatGPT, dans Claude Code">
</p>

# Wassistant MCP

**Demande une image ou un deuxième avis dans ta discussion Claude Code, et c'est ton propre ChatGPT qui répond. Sur ton ordinateur, ou depuis ton téléphone sans rien laisser allumé chez toi.**

C'est un petit serveur MCP qui lance [Codex CLI](https://github.com/openai/codex), l'outil officiel d'OpenAI, connecté avec ton abonnement ChatGPT. Pas de clé d'API, pas de serveur à héberger.

[Sur ton ordinateur](#a-sur-ton-ordinateur) · [En ligne ou au téléphone](#b-en-ligne-ou-au-téléphone) · [Dépôt existant](#lajouter-à-un-dépôt-existant) · [Limites](#limites) · [English version](README.md)

> Projet non officiel et expérimental, sans lien avec OpenAI ni Anthropic. Rien à voir avec WhatsApp, malgré le nom proche.

## Un vrai exemple

Cette image a été demandée dans une session Claude Code en ligne et créée par ChatGPT.

> Connecte ChatGPT, puis demande-lui une image : un phare rouge et blanc la nuit, style affiche ancienne.

<p align="center">
  <img src="assets/lighthouse.jpg" width="300" alt="Affiche ancienne d'un phare rouge et blanc la nuit, créée par ChatGPT">
</p>

Tu peux aussi écrire :

> Demande à ChatGPT ce qu'il pense de ce plan, puis compare avec ton avis.

> Montre à ChatGPT l'image dans `images/` et demande-lui trois idées de titre.

## Comment ça marche

<p align="center">
  <img src="assets/how-it-works.svg" width="100%" alt="Tu écris à Claude Code. Claude Code utilise ce dépôt pour lancer Codex. Codex parle à ChatGPT. La réponse revient par le même chemin.">
</p>

- **Ton mot de passe reste chez toi.** Tu te connectes sur la page d'OpenAI.
- **Les images sont de vrais fichiers,** dans ton dossier Images sur ordinateur, ou dans `images/` en ligne.
- **Tu peux tout lire.** Deux fichiers Node.js sans dépendance npm, un script d'installation, un garde-fou pour les commits.

## Il te faut

- **Claude Code.** Pour la version en ligne, un abonnement Claude avec les sessions en ligne (Pro, Max, Ultra ou Team) et un compte GitHub.
- **Ton propre abonnement ChatGPT payant :** Plus, Pro ou Business. L'offre gratuite [ne crée pas d'images par Codex](https://learn.chatgpt.com/docs/pricing).

Ensuite, suis **un** des deux tutoriels.

## A. Sur ton ordinateur

Claude Code tourne sur ton Mac ou ton PC. Les images vont dans le dossier `ChatGPT` de ton dossier Images.

<details>
<summary><b>Mac, pas à pas</b></summary>

<br>

Colle chaque commande dans l'application Terminal.

**1. Vérifie Node.js.**

```sh
node --version
```

Tu dois voir `v18` ou un numéro plus grand. Sinon, installe-le depuis [nodejs.org](https://nodejs.org), puis ouvre une nouvelle fenêtre du Terminal.

**2. Installe Codex.**

```sh
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

Ferme le Terminal et rouvre-le. `codex --version` doit afficher un numéro de version.

**3. Connecte-toi à ChatGPT.**

```sh
codex login
```

Ton navigateur s'ouvre. Choisis **Sign in with ChatGPT** et prends ton propre compte. Le Terminal confirme ensuite la connexion.

**4. Télécharge ce projet.** Sur cette page GitHub, touche **Code**, puis **Download ZIP**.

Tu dois voir `wassistant-mcp-main.zip` dans tes Téléchargements.

**5. Mets-le dans ton dossier personnel.**

```sh
unzip -o ~/Downloads/wassistant-mcp-main.zip -d ~
```

Si le zip est introuvable, Safari l'a déjà décompressé. Lance ceci à la place :

```sh
mv ~/Downloads/wassistant-mcp-main ~/
```

**6. Lance le contrôle gratuit.** Il ne demande rien à ChatGPT.

```sh
node ~/wassistant-mcp-main/mcp/serveur.mjs --controle
```

Tu dois voir `[OK]` sur chaque ligne, puis `Everything is ready`. Si une ligne dit `[MISSING]`, la solution est écrite dessous.

**7. Ajoute-le à Claude Code.**

```sh
claude mcp add -s user chatgpt -- node ~/wassistant-mcp-main/mcp/serveur.mjs
```

Tu dois voir `Added stdio MCP server chatgpt`.

**8. Vérifie dans Claude Code.** Ferme-le, rouvre-le, et tape :

```text
/mcp
```

`chatgpt` doit être indiqué comme connecté.

**9. Crée une image.** Écris à Claude :

```text
Demande à ChatGPT de créer une image : un phare rouge et blanc la nuit.
```

Claude peut demander la permission d'utiliser l'outil : accepte. Cela prend souvent plus d'une minute. Claude te donne ensuite le chemin de l'image.

</details>

<details>
<summary><b>Windows, pas à pas (pas encore essayé sur un vrai Windows)</b></summary>

<br>

Colle chaque commande dans PowerShell. La partie Windows est couverte par des essais simulés : signale ce qui ne marche pas.

**1. Vérifie Node.js.**

```powershell
node --version
```

Tu dois voir `v18` ou un numéro plus grand. Sinon, lance ceci, puis ouvre une nouvelle fenêtre PowerShell :

```powershell
winget install OpenJS.NodeJS.LTS
```

**2. Installe Codex.**

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
```

Ferme PowerShell et rouvre-le. `codex --version` doit afficher un numéro de version.

**3. Connecte-toi à ChatGPT.**

```powershell
codex login
```

Ton navigateur s'ouvre. Choisis **Sign in with ChatGPT** et prends ton propre compte. Si PowerShell dit que l'exécution de scripts est désactivée, tape `codex.cmd login`.

**4. Télécharge ce projet.** Sur cette page GitHub, clique sur **Code**, puis **Download ZIP**.

Tu dois voir `wassistant-mcp-main.zip` dans tes Téléchargements.

**5. Mets-le dans ton dossier utilisateur.**

```powershell
Expand-Archive "$HOME\Downloads\wassistant-mcp-main.zip" "$HOME" -Force
```

Tu dois voir un dossier `wassistant-mcp-main` dans ton dossier utilisateur.

**6. Lance le contrôle gratuit.** Il ne demande rien à ChatGPT.

```powershell
node "$HOME\wassistant-mcp-main\mcp\serveur.mjs" --controle
```

Tu dois voir `[OK]` sur chaque ligne, puis `Everything is ready`. Si une ligne dit `[MISSING]`, la solution est écrite dessous.

**7. Ajoute-le à Claude Code.**

```powershell
claude mcp add -s user chatgpt -- node "$HOME\wassistant-mcp-main\mcp\serveur.mjs"
```

Tu dois voir `Added stdio MCP server chatgpt`.

**8. Vérifie dans Claude Code.** Ferme-le, rouvre-le, et tape :

```text
/mcp
```

`chatgpt` doit être indiqué comme connecté.

**9. Crée une image.** Écris à Claude :

```text
Demande à ChatGPT de créer une image : un phare rouge et blanc la nuit.
```

Claude peut demander la permission d'utiliser l'outil : accepte. Cela prend souvent plus d'une minute. Claude te donne ensuite le chemin de l'image.

</details>

Pour l'enlever, lance `claude mcp remove -s user chatgpt`, puis supprime le dossier.

## B. En ligne ou au téléphone

Claude Code tourne sur une machine en ligne temporaire. Les images vont dans `images/`, dans ton dépôt.

<details>
<summary><b>En ligne, pas à pas</b></summary>

<br>

**1. Autorise la connexion par code dans ChatGPT.** Dans ChatGPT, ouvre **Paramètres**, puis **Sécurité**, et active la connexion par code d'appareil (« device code »).

L'interrupteur doit être activé. Sur un compte professionnel, un administrateur doit l'autoriser.

**2. Fais ta propre copie.** Sur cette page GitHub, touche **Use this template**, puis **Create a new repository**, et choisis **Private**.

Tu dois voir un nouveau dépôt à ton nom. Pour utiliser un dépôt que tu as déjà, suis plutôt [cette partie](#lajouter-à-un-dépôt-existant).

**3. Ouvre Claude Code en ligne.** Dans ton navigateur, ouvre [claude.ai/code](https://claude.ai/code) et choisis ce dépôt, seul.

Tu dois voir son nom près de la zone de message. S'il n'est pas dans la liste, touche **Gérer l'accès à GitHub** dans ce menu et autorise-le.

**4. Autorise les deux adresses.** Sous la zone de message, ouvre le sélecteur d'environnement, puis ajoute ou modifie un environnement. Dans **Accès réseau** (Network access), choisis **Limité**, laisse **Autoriser les gestionnaires de paquets** coché, et colle ceci dans les domaines autorisés :

```text
auth.openai.com
chatgpt.com
```

Enregistre. Cet environnement doit maintenant être celui qui est choisi.

**5. Ouvre une session.** Écris :

```text
Connecte ChatGPT, puis demande-lui une image : un phare rouge et blanc la nuit.
```

Claude doit répondre avec un lien et un code.

**6. Valide le code en moins de 2 minutes.** Copie le code, ouvre le lien, connecte-toi à ton propre compte ChatGPT et colle le code.

La page d'OpenAI doit confirmer la connexion. Ne saisis jamais un code que ta propre session ne vient pas de t'afficher.

**7. Reviens dans Claude et écris :**

```text
c'est fait
```

Claude crée l'image et te donne son chemin dans `images/`. Cela prend souvent plus d'une minute.

**8. Regarde-la sur GitHub.** Écris :

```text
Enregistre l'image dans un commit et envoie-la sur GitHub.
```

Tu peux ensuite l'ouvrir dans GitHub depuis ton téléphone.

</details>

## L'ajouter à un dépôt existant

1. Télécharge le zip de ce projet : **Code**, puis **Download ZIP**.
2. Ouvre une session Claude Code sur ton dépôt, joins le zip et colle ceci :

   ```text
   Décompresse le fichier joint et copie son contenu à la racine de ce dépôt, fichiers cachés compris (.claude, .githooks, .gitignore, .mcp.json). Garde les droits d'exécution.
   N'écrase jamais un fichier existant. Si CLAUDE.md, .mcp.json, .gitignore ou .claude/settings.json existent déjà, fusionne le nouveau contenu dedans et garde tout ce qui y était.
   Laisse de côté README.md, LISEZMOI.md, assets/ et test/. Enregistre LICENSE sous mcp/LICENSE.
   Si un autre fichier existe déjà, ou si ce dépôt utilise déjà des hooks git, arrête-toi et demande-moi.
   Montre-moi les changements, puis fais le commit et envoie-le.
   ```

3. Fusionne le changement dans ta branche principale si Claude a travaillé sur une autre.
4. Suis les étapes 1, 3 et 4 de [En ligne, pas à pas](#b-en-ligne-ou-au-téléphone), puis ouvre une **nouvelle** session. Les outils se chargent au démarrage d'une session.

## Si ça ne marche pas

| Ce que tu vois | Quoi faire |
| - | - |
| Codex introuvable (« Codex not found ») | Réinstalle Codex, puis ferme et rouvre le terminal **et** Claude Code |
| Pas connecté, ou clé d'API | Sur ordinateur : `codex logout`, puis `codex login`. En ligne : demande un nouveau code à Claude |
| ChatGPT injoignable | En ligne : vérifie les deux domaines, puis ouvre une nouvelle session |
| Code refusé ou expiré | Vérifie que la connexion par code est activée, puis demande un nouveau code à Claude |
| Codex pas installé (en ligne) | Laisse les gestionnaires de paquets autorisés, puis demande à Claude de lancer `bash scripts/install-codex.sh` |
| Pas d'outils `chatgpt` (en ligne) | Ouvre une nouvelle session avec ce dépôt seul |
| Aucune image | Vérifie que ton abonnement ChatGPT est payant et que sa limite n'est pas atteinte |

## Limites

**Essayé pour de vrai, en décembre 2026 :**

- Dans une session Claude Code en ligne : Codex installé, connexion par code, une image créée.
- Sur un Mac : une question et une image.
- Un deuxième utilisateur a ajouté les fichiers à son propre dépôt à partir d'un zip et a confirmé que cela marche.

**Pas encore essayé :**

- Le bouton **Use this template**.
- Un vrai ordinateur Windows.
- Cette version exacte avec le vrai ChatGPT. Les messages et les noms d'outils ont été traduits en anglais après les essais ci-dessus. Depuis, elle a été contrôlée par des essais automatiques avec un faux Codex.

**Bon à savoir :**

- **Le code se valide vite.** Les machines en ligne se mettent en pause après quelques minutes sans message. Un code en attente n'y survit pas, même si OpenAI l'a accepté.
- **En ligne, il faudra te reconnecter.** La connexion reste sur la machine temporaire. Quand elle est recyclée, tu valides un nouveau code.
- **Les images consomment plus.** Selon OpenAI, une image prend en moyenne 3 à 5 fois plus de ton abonnement qu'un échange semblable sans image. L'outil crée une image par demande.
- **Ça peut casser.** Le projet dépend des options de Codex, de la connexion par code de ChatGPT (bêta) et de l'environnement en ligne de Claude. Chacun peut changer.

## Sécurité et confidentialité

- Codex garde sa connexion dans `~/.codex/auth.json`, hors du dépôt. Traite ce fichier comme un mot de passe.
- Les réglages du projet empêchent les outils de fichiers de Claude de le lire ou de le modifier, et `CLAUDE.md` interdit d'y toucher. C'est un garde-fou, pas une barrière totale : les commandes de la session tournent sur la même machine.
- `.gitignore` et un contrôle avant chaque commit bloquent les fichiers de connexion et les formats de jetons courants. Garde quand même ta copie privée.
- Tes questions et tes images de référence sont envoyées à OpenAI, avec ton compte et ses conditions.
- Chacun son compte : ne partage ni connexion, ni code, ni compte, et ne t'en sers pas pour contourner les limites. Pour les scripts, OpenAI [recommande une clé d'API](https://learn.chatgpt.com/docs/auth).

Essais automatiques, projets semblables et licence : voir la [version anglaise](README.md#run-the-tests).
