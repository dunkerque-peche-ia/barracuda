# Application BAR'RACUDA — Bar-PMU (59111 BOUCHAIN)

**Adresse :** 678, rue Hubert Gallez - 59111 BOUCHAIN

Application simple et rapide pour :
- Enregistrer les **coordonnées des clients** (ou les laisser s'inscrire via un QR Code au comptoir).
- Créer et envoyer des **invitations aux événements** (soirées, retransmissions, tournois PMU...).
- Créer et envoyer des **sondages d'intéressement** aux futures activités.
- Sauvegarder toutes les données directement dans votre base **Baserow**.

## 1. Démarrer l'application
Double-cliquez simplement sur **`Lancer_BARRACUDA.bat`** (ou lancez `node server.js` dans ce dossier).
L'application s'ouvre automatiquement dans votre navigateur à l'adresse `http://localhost:3456`.

## 2. Connecter votre base Baserow (en 2 minutes)
1. Dans Baserow, créez 3 tables dans votre base de données :
   - **Clients** : `Nom`, `Prénom`, `Email`, `Téléphone`, `Opt-in` (Case à cocher / Boolean), `Notes`, `Date inscription`
   - **Événements** : `Titre`, `Type`, `Description`, `Date événement`, `Lieu`, `Options sondage`, `Statut`, `Date création`
   - **Réponses** : `Événement ID`, `Titre événement`, `Nom client`, `Email`, `Téléphone`, `Réponse`, `Commentaire`, `Date réponse`
2. Récupérez votre **Database Token** dans Baserow (Paramètres du compte -> *Database tokens*) ainsi que les **IDs des 3 tables** (visibles dans l'URL ou le menu de chaque table).
3. Dans l'application, ouvrez l'onglet **⚙️ Baserow & Emails**, collez votre token et les 3 IDs, cochez **Activer la sauvegarde dans Baserow**, cliquez sur **🔌 Tester la connexion** puis **💾 Enregistrer**.

## 3. Envoyer vos invitations et sondages
- **Par Email automatique** : configurez votre compte SMTP (Gmail, Brevo, OVH...) dans **⚙️ Baserow & Emails**, puis cliquez sur **✉️ Envoyer par Email** sur n'importe quel événement.
- **Par WhatsApp / SMS / Facebook** : cliquez sur **💬 Partager WhatsApp** ou **🔗 Copier le lien** pour envoyer le lien de réponse en 1 clic.
- **Au comptoir du bar** : cliquez sur **📱 QR Code** pour afficher et imprimer le QR Code d'inscription ou d'événement.
