# Lab_Math : site + espace administrateur (Vercel)

## Déploiement
1. Poussez ce dossier sur GitHub, puis Vercel > Add New > Project et importez le dépôt (aucun réglage de build).
2. Settings > Environment Variables : ajoutez `ADMIN_PASSWORD` (obligatoire), `SESSION_SECRET` et, si vous voulez, `ADMIN_USERNAME` (défaut : `admin`).
3. Storage :
   - Marketplace > Upstash Redis : base où sont enregistrés projets, activités, messages et adhésions.
   - Blob : stockage des images et PDF téléversés.
   Connectez les deux au projet, puis Redeploy.
4. Ouvrez `/login.html`, connectez-vous : ce que vous publiez apparaît aussitôt sur le site.

## Ce qui change
- L'admin publie depuis `admin.html` : activités, projets, annonces, offres, formations, partenaires (image, texte détaillé, liens, galerie, brouillon ou publié). Plus de `data.json` à téléverser sur GitHub, plus de jeton GitHub.
- Les compteurs de l'accueil sont calculés automatiquement : un nouveau projet publié fait passer le total de 2 à 3.
- Chaque carte ouvre `detail.html` avec tous les détails ; les liens redirigent vers leur destination.
- Messages du formulaire de contact : onglet Messages (non lus, répondre, supprimer). Notification e-mail facultative via Resend.
- Adhésions : `membership.html` enregistre, `admin-memberships.html` traite les demandes.
- Les anciennes démos (2 projets, 2 formations, 2 partenaires) sont devenues des données initiales modifiables ou supprimables depuis l'admin.

## Sécurité
Le mot de passe n'est plus dans le code. Session par cookie HttpOnly signé, limite de tentatives, contrôle d'origine, contenus échappés côté public. Si un jeton GitHub a déjà été saisi dans l'ancien admin, révoquez-le sur GitHub.

## Test local
`npm i -g vercel`, puis `vercel dev` (sans base connectée, les données sont temporaires).
