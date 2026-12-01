# Guide de Déploiement vers Firebase Hosting

Ce site internet est configuré et prêt pour être déployé sur **Firebase Hosting** en quelques commandes.

## 1. Prérequis
Installez l'outil en ligne de commande Firebase si ce n'est pas déjà fait :
```bash
npm install -g firebase-tools
```

## 2. Connexion à votre compte Google / Firebase
```bash
firebase login
```

## 3. Lier votre projet Firebase
Si vous avez déjà créé votre projet sur la console Firebase (https://console.firebase.google.com) :
```bash
firebase use mon-projet-firebase
```
*(Remplacez `mon-projet-firebase` par l'ID réel de votre projet dans `.firebaserc`)*

Si vous préférez initialiser interactivement :
```bash
firebase init hosting
```
- Répertoire public : `dist`
- Configurer comme application monopage (SPA) : `Yes` (oui)
- Écraser index.html : `No` (non)

## 4. Compiler le site pour la production
```bash
npm run build
```
Cette commande génère le dossier `dist/` optimisé contenant tous les fichiers statiques (HTML, CSS, JavaScript bundlé, images).

## 5. Déployer sur Firebase Hosting
```bash
firebase deploy --only hosting
```

Une fois le déploiement terminé, Firebase vous fournira l'URL en direct de votre site :
`https://<votre-projet-id>.web.app` ou `https://<votre-projet-id>.firebaseapp.com` ainsi que la gestion de vos noms de domaine personnalisés avec SSL gratuit.
