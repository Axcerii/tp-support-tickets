# Rapport de TP — DevSecOps

Ce document contient les réponses aux questions du TP sur la conteneurisation, les tests, la sécurité et le déploiement Azure.

---

## ÉTAPE 1 — Conteneurisation Docker

### 1.1 Lire le Dockerfile fourni

#### 1. Pourquoi utilise-t-on un multi-stage build plutôt qu'un seul "FROM" ?
Nous l'utilisons pour séparer les étapes de construction (build) et de production. L'étape de construction a besoin de beaucoup d'outils et de dépendances de développement. L'image finale (le runner) ne prend que les fichiers compilés et utiles pour faire tourner l'application. Cela réduit la taille de l'image de production et améliore la sécurité en retirant les outils de build du conteneur final.

#### 2. Que fait la ligne output: 'standalone' dans 'next.config.js' et comment Docker l'exploite-t-elle ?
Cette option demande à Next.js de générer un dossier autonome dans 'next/standalone'. Ce dossier contient juste le code et les dépendances nécessaires pour la production, sans tout le reste. Docker en profite pour copier juste ce dossier léger dans le runner. Cela permet d'obtenir une image finale plus petite.

#### 3. Pourquoi crée-t-on un utilisateur "nextjs" non-root ?
Par défaut, Docker fait tourner le conteneur avec les droits root (administrateur). Si une personne malveillante trouve une faille dans l'application, elle peut obtenir tous les droits sur le conteneur et même sur la machine hôte. Créer un utilisateur avec moins de droits ("nextjs") permet de limiter les dégâts en cas d'attaque.

#### 4. À quoi sert "HEALTHCHECK" dans le Dockerfile ?
Il sert à tester la santé du conteneur en cours d'exécution. Docker lance une commande de test (ici un appel sur "/api/health") à intervalles réguliers. Si le test échoue plusieurs fois, Docker sait que le conteneur est en panne. Les outils de déploiement peuvent alors le redémarrer sans intervention humaine.

---

## ÉTAPE 2 — Tests unitaires

### 2.2 Ajouter vos propres tests

#### 1. Quelle est votre couverture finale (% statements / branches / functions) ? Pourquoi est-elle < 100% sur certains fichiers ?

**Pourquoi la couverture est < 100% sur certains fichiers ?**
- Les fichiers de logique sous "src/lib/" ("auth.ts", "validators.ts", "permissions.ts") sont couverts à 100% grâce à nos tests.
- Le fichier "src/lib/prisma.ts" est à 0% car il sert juste à lancer la connexion à la base de données. Il n'y a pas de logique à tester ici.
- Pour le projet global, la couverture est basse (environ 4.5%). C'est normal car les fichiers de configuration, les scripts de test de charge (k6), et surtout les pages et les routes d'API de Next.js ("src/app/") ne sont pas couverts par les tests unitaires. Ces composants ont besoin d'une vraie base de données ou de requêtes réseau pour fonctionner.

---

## ÉTAPE 3 — Tests de montée en charge avec k6

Nous avons exécuté les tests de montée en charge sur notre application conteneurisée.

### 3.1 Smoke test
Le test de validation rapide (smoke test) avec 1 utilisateur virtuel (VU) pendant 10 secondes s'est déroulé sans aucune erreur :
- **Taux de réussite des requêtes** : 100% (0.00% d'erreur)
- **Nombre total de requêtes** : 1963
- **Temps de réponse p(95)** : 9.08 ms (très inférieur au seuil de 200 ms)

### 3.2 Test de charge (load test)
Le test de charge a simulé une montée progressive jusqu'à 50 utilisateurs virtuels sur une durée totale de 4 minutes. Voici les résultats obtenus :
- **Nombre total de requêtes** : 6013
- **Taux de réussite des requêtes** : 100% (0.00% d'erreur)
- **RPS (Requêtes par seconde)** : environ 25 req/s
- **Temps de réponse moyen** : 1128 ms
- **Temps de réponse p(95)** : 3162 ms (ce qui dépasse notre seuil cible de 500 ms)

**Analyse du comportement** :
L'application a bien supporté la charge sans planter ni renvoyer d'erreurs (0% de taux d'échec). Cependant, les temps de réponse ont augmenté de façon sensible avec 50 utilisateurs simultanés. La latence p(95) a atteint 3.16 secondes. Cela peut s'expliquer par l'utilisation de SQLite qui est une base de données très peu performante en cas de forte charge, ainsi que par la puissance limitée du processeur allouée au conteneur (J'ai un PC de type patate).

### 3.3 Pousser plus loin (bonus) — Point de rupture
Nous avons poussé le test en montant à **200 utilisateurs virtuels** (VUs) sur une durée de 5 minutes. Voici les résultats observés :
- **Nombre total de requêtes** : 2825
- **Taux de réussite des requêtes** : 100% (0.00% d'erreur)
- **Temps de réponse moyen** : 11483 ms (11.4 secondes)
- **Temps de réponse p(95)** : 25446 ms (25.4 secondes)
- **Requêtes interrompues (interrupted iterations)** : 83

**Analyse du point de rupture** :
Sous une charge de 200 utilisateurs virtuels, l'application a atteint son point de rupture. Bien que le taux de requêtes échouées soit resté à 0.00% (le serveur n'a pas renvoyé d'erreurs 500 ou 503), la latence est devenue inacceptable avec un temps de réponse moyen de 11.4 secondes et une latence p(95) de 25.4 secondes. 
De plus, 83 itérations de test ont été interrompues car elles ont dépassé le temps limite de k6.

Ce point de rupture s'explique par la file d'attente d'écriture sur SQLite et la saturation du processeur (CPU) de la machine sous un tel volume de requêtes.

---


## ÉTAPE 4 — Sécurité

### 4.3 Pentester l'app

#### 4.3.1 JWT secret faible
**Ça marche ? Pourquoi ? Quelles seraient les 3 mitigations ?**

**Oui, cela marche.** 
Si le secret JWT dans le fichier `.env` est simple, tout le monde peut le deviner. Un utilisateur peut prendre son token dans son navigateur, modifier son rôle pour devenir `"ADMIN"` sur un site comme `jwt.io`, puis signer à nouveau le token avec le secret faible. Le serveur va accepter le token car la signature correspond au secret configuré.

**Les 3 solutions pour corriger cela :**
1. **Utiliser une clé forte** : Générer une clé secrète longue et robuste au hasard (par exemple avec `openssl rand -base64 32`) et la stocker de façon sécurisée (pas dans le code ou le dépôt Git).
2. **Faire une rotation des clés** : Changer la clé de temps en temps pour rendre les anciens tokens inutilisables.
3. **Limiter la durée de vie** : Donner une durée de vie très courte aux tokens d'accès et utiliser des tokens de rafraîchissement.

#### 4.3.3 Headers de sécurité manquants
**Quels headers de sécurité manquent ? Proposez un middleware Next.js qui les ajoute.**

Les headers de sécurité qui manquent par défaut sont :
- **Content-Security-Policy (CSP)** : protège contre l'injection de scripts malveillants (XSS).
- **X-Frame-Options** : bloque l'intégration du site dans une iframe (protection contre le vol de clics).
- **Strict-Transport-Security (HSTS)** : force la connexion en HTTPS.
- **X-Content-Type-Options** : force le navigateur à suivre le bon type de fichier (évite le MIME-sniffing).
- **Referrer-Policy** : limite les informations de provenance envoyées aux autres sites.

**Code proposé pour le middleware Next.js (`src/middleware.ts`) :**

```typescript
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  
  // Ajout des headers de sécurité
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;"
  );
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  return response;
}

export const config = {
  matcher: '/:path*',
};
```

---

## 🏁 Synthèse finale

### 1. Architecture finale
Voici le flux de notre pipeline DevSecOps :

```
[ Code (Local) ]
       │
       ▼  (push)
  [ GitHub ]
       │
       ▼  (déclenche)
 [ GitHub Actions ]  ──► [ Tests & Security Scan ] ──► [ Build Docker Standalone ]
       │                                                      │
       │                                                      ▼  (push)
       │                                            [ Azure Container Registry ]
       │                                                      │
       ▼  (déploiement automatique)                           │
 [ Azure App Service ] ◄──────────────────────────────────────┘
```

### 2. 3 améliorations DevSecOps à mettre en place
- **Stocker les secrets en lieu sûr** : Utiliser Azure Key Vault au lieu de mettre les mots de passe en clair dans la configuration de la Web App.
- **Ajouter des scans automatiques** : Lancer des scans de failles de sécurité dans le code et les dépendances (comme SonarQube ou Snyk) à chaque push sur GitHub.
- **Activer la surveillance en direct** : Configurer Azure Application Insights pour suivre l'état de l'application, voir les erreurs en direct et recevoir des alertes en cas de panne.

### 3. Coût Azure estimé
Avec l'offre Azure for Students, le coût est couvert par le crédit gratuit de 100 $. 
- Le plan de base (B1) de la Web App coûte environ 10 à 13 € par mois.
- Le registre d'images (ACR Basic) coûte environ 4 € par mois.
Le crédit étudiant de 100 $ suffit donc pour faire tourner ces services pendant plusieurs mois sans rien payer.

### 4. Problèmes rencontrés et solutions
La gestion de la base de données SQLite dans le conteneur a posé problème. Comme le conteneur est temporaire, les données se perdent lors d'un redémarrage. La solution consiste à placer le fichier de base de données dans le dossier `/home` de la Web App Azure, qui est persistant, et à exécuter les migrations Prisma à chaque lancement.
